import { test, expect } from 'bun:test';
import { mkdtemp, rm, mkdir, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { ProjectStore } from '../src/lib/server/projects/store';
import { OpenAIAuth } from '../src/lib/server/auth/openai';
import { Runs } from '../src/lib/server/ai/runs';
import { buildContext } from '../src/lib/server/ai/context';
import { parseChapter } from '../src/lib/codec/chapter';
import { id, json } from '../src/lib/server/documents/files';
async function fixture(
  fn: (store: ProjectStore, p: Awaited<ReturnType<ProjectStore['create']>>) => Promise<void>,
) {
  const base = await mkdtemp(join(tmpdir(), 'novel-independent-review-'));
  const store = new ProjectStore(join(base, 'app'), join(base, 'books'));
  try {
    await store.init();
    await fn(store, await store.create('Disposable review', 'story'));
  } finally {
    await store.close();
    if (
      !resolve(base).startsWith(resolve(tmpdir()) + sep) ||
      !base.includes('novel-independent-review-')
    )
      throw new Error('Unsafe cleanup');
    await rm(base, { recursive: true, force: true });
  }
}
for (const mutation of ['updateChapter', 'importCommit', 'trash'] as const) {
  test(`${mutation} rejects stale manifest rather than discarding another committed chapter`, async () => {
    await fixture(async (store, p) => {
      const projectId = p.manifest.projectId,
        documentId = p.manifest.chapters[0].chapterId;
      const doc = await store.read(projectId, documentId);
      const preview =
        mutation === 'importCommit'
          ? await store.importPreview(projectId, 'Imported A', '# Title\n\nText')
          : null;
      const original = store.project.bind(store);
      let release!: () => void, observed!: () => void;
      const snapshotRead = new Promise<void>((r) => (observed = r)),
        hold = new Promise<void>((r) => (release = r));
      let first = true;
      store.project = async (pid) => {
        const result = await original(pid);
        if (first) {
          first = false;
          observed();
          await hold;
        }
        return result;
      };
      const action =
        mutation === 'updateChapter'
          ? store.updateChapter(projectId, documentId, { status: 'done' })
          : mutation === 'importCommit'
            ? store.importCommit(projectId, preview!.id)
            : store.trash(projectId, documentId, doc.hash);
      await snapshotRead;
      await store.addChapter(projectId, 'B', 'add-B');
      release();
      await expect(action).rejects.toThrow('CONFLICT');
      const project = await original(projectId);
      expect(project.manifest.chapters.map((c) => c.title)).toContain('B');
      expect(project.manifest.chapters.find((c) => c.chapterId === documentId)?.status).toBe(
        'draft',
      );
      expect((await store.read(projectId, documentId)).raw).toBe(doc.raw);
    });
  });
}
async function proposal(store: ProjectStore, p: Awaited<ReturnType<ProjectStore['create']>>) {
  const projectId = p.manifest.projectId,
    documentId = p.manifest.chapters[0].chapterId;
  const doc = await store.read(projectId, documentId),
    beatId = parseChapter(doc.raw).beats[0].id;
  const context = await buildContext(store, {
    projectId,
    documentId,
    beatId,
    extraDocs: [],
    includePrevious: false,
  });
  const runId = id('run');
  await mkdir(join(p.path, '.novel/proposals'), { recursive: true });
  await writeFile(
    join(p.path, '.novel/proposals', runId + '.json'),
    json({
      id: runId,
      projectId,
      documentId,
      beatId,
      baseHash: doc.hash,
      baseBody: context.baseBody,
      instruction: 'review',
      provider: 'openai',
      model: 'fake',
      context: context.items,
      text: 'Proposed review prose',
      status: 'completed',
      accepted: false,
      created: new Date().toISOString(),
      kind: 'draft',
    }),
  );
  return { projectId, documentId, doc, runId, runs: new Runs(store, {} as OpenAIAuth) };
}
test('AI acceptance rechecks context inside serialized commit after preflight', async () => {
  await fixture(async (store, p) => {
    const { projectId, documentId, doc, runId, runs } = await proposal(store, p);
    const original = store.save.bind(store);
    let intercepted = false;
    store.save = async (...args) => {
      if (!intercepted && args[1] === documentId) {
        intercepted = true;
        const plot = await store.read(projectId, 'plots');
        await original(projectId, 'plots', plot.raw + '\nChanged after preflight', plot.hash);
      }
      return original(...args);
    };
    await expect(runs.apply(projectId, runId)).rejects.toThrow('CONFLICT: Context');
    expect((await store.read(projectId, documentId)).raw).toBe(doc.raw);
    expect((await runs.get(projectId, runId)).stalePaths).toContain('plots.md');
  });
});
test('AI accepted receipt recovers a failed proposal persist without replaying manuscript changes', async () => {
  await fixture(async (store, p) => {
    const { projectId, documentId, runId, runs } = await proposal(store, p);
    const persist = (runs as any).persist.bind(runs);
    (runs as any).persist = async () => {
      throw new Error('Simulated failed proposal save');
    };
    await expect(runs.apply(projectId, runId)).rejects.toThrow('Simulated failed proposal save');
    const accepted = await store.read(projectId, documentId);
    expect(accepted.raw).toContain('Proposed review prose');
    const changed = await store.save(
      projectId,
      documentId,
      accepted.raw + '\nHuman edit after acceptance',
      accepted.hash,
    );
    const count = (await store.history(projectId)).length;
    (runs as any).persist = persist;
    expect((await runs.apply(projectId, runId)).accepted).toBe(true);
    expect((await store.read(projectId, documentId)).raw).toBe(changed.raw);
    expect((await store.history(projectId)).length).toBe(count);
  });
});
test('chapter trash and restore retain exact chapter, outline and a new history entry', async () => {
  await fixture(async (store, p) => {
    const projectId = p.manifest.projectId,
      documentId = p.manifest.chapters[0].chapterId;
    const doc = await store.read(projectId, documentId),
      outline = await store.read(projectId, 'outline_' + documentId);
    const rev = await store.trash(projectId, documentId, doc.hash);
    await expect(readFile(join(p.path, doc.path))).rejects.toThrow();
    await expect(readFile(join(p.path, outline.path))).rejects.toThrow();
    expect((await store.project(projectId)).manifest.chapters).toHaveLength(0);
    await store.restore(projectId, rev.id);
    expect((await store.read(projectId, documentId)).raw).toBe(doc.raw);
    expect((await store.read(projectId, 'outline_' + documentId)).raw).toBe(outline.raw);
    expect(await store.history(projectId)).toHaveLength(2);
  });
});

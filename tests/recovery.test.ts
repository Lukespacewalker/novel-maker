import { test, expect } from 'bun:test';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RevisionStore } from '../src/lib/server/documents/revisions';
import { hash, json } from '../src/lib/server/documents/files';
test('recovery rolls an interrupted multi-file transaction forward and is idempotent', async () => {
  const base = await mkdtemp(join(tmpdir(), 'novel-recover-'));
  try {
    await mkdir(join(base, 'chapters'));
    const store = new RevisionStore(base);
    await store.prepare();
    const before = 'ต้นฉบับ',
      after = 'แก้หลัง crash';
    await store.object(before);
    await store.object(after);
    await writeFile(join(base, 'chapters/a.md'), after);
    await writeFile(join(base, 'chapters/b.md'), before);
    const revision = {
      id: 'revision_crash',
      state: 'pending',
      created: new Date().toISOString(),
      label: 'interrupted',
      files: ['a', 'b'].map((name) => ({
        path: `chapters/${name}.md`,
        before: hash(before),
        after: hash(after),
      })),
    };
    await writeFile(join(base, '.novel/transactions/revision_crash.json'), json(revision));
    await store.recover();
    await store.recover();
    expect(await readFile(join(base, 'chapters/b.md'), 'utf8')).toBe(after);
    expect(await store.list()).toHaveLength(1);
    const receipt = await store.commit(
      [{ path: 'chapters/a.md', expected: hash(after), content: 'ใหม่' }],
      'save',
      'retry-key',
    );
    const repeated = await store.commit(
      [{ path: 'chapters/a.md', expected: hash(after), content: 'ใหม่' }],
      'save',
      'retry-key',
    );
    expect(receipt.id).toBe(repeated.id);
  } finally {
    await rm(base, { recursive: true, force: true });
  }
});
test('recovery conflict blocks later writes without changing either source', async () => {
  const base = await mkdtemp(join(tmpdir(), 'novel-recover-conflict-'));
  try {
    const store = new RevisionStore(base);
    await store.prepare();
    await store.object('before');
    await store.object('after');
    await writeFile(join(base, 'plots.md'), 'external');
    await writeFile(
      join(base, '.novel/transactions/revision_conflict.json'),
      json({
        id: 'revision_conflict',
        state: 'pending',
        created: new Date().toISOString(),
        label: 'pending',
        files: [{ path: 'plots.md', before: hash('before'), after: hash('after') }],
      }),
    );
    await expect(
      store.commit([{ path: 'AGENTS.md', expected: null, content: 'new' }], 'later'),
    ).rejects.toThrow('RECOVERY_CONFLICT');
    expect(await readFile(join(base, 'plots.md'), 'utf8')).toBe('external');
    await expect(readFile(join(base, 'AGENTS.md'), 'utf8')).rejects.toThrow();
  } finally {
    await rm(base, { recursive: true, force: true });
  }
});

import { mkdir, readdir } from 'node:fs/promises';
import type { ProjectStore } from '../projects/store';
import type { Proposal } from '../../domain/types';
import { atomicWrite, id, json, safePath, textOrNull, hash } from '../documents/files';
import { buildContext, promptFor, verifyReview, type ContextOptions } from './context';
import { parseChapter, replaceBeat } from '../../codec/chapter';
import type { OpenAIAuth } from '../auth/openai';
import { generate, models } from './openai';
export class Runs {
  private active = new Map<
    string,
    { controller: AbortController; run: Proposal; done: Promise<void> }
  >();
  constructor(
    private store: ProjectStore,
    private auth: OpenAIAuth,
  ) {}
  private async path(projectId: string, runId: string) {
    if (!/^run_[\w-]+$/.test(runId)) throw new Error('Invalid run ID');
    const h = await this.store.handle(projectId);
    await mkdir(await safePath(h.root, '.novel/proposals'), { recursive: true });
    return safePath(h.root, '.novel/proposals/' + runId + '.json');
  }
  private async persist(run: Proposal) {
    await atomicWrite(await this.path(run.projectId, run.id), json(run));
  }
  private async withStaleness(run: Proposal) {
    const h = await this.store.handle(run.projectId),
      stalePaths: string[] = [];
    for (const path of new Set(run.context.map((c) => c.path))) {
      const raw = await textOrNull(await safePath(h.root, path)),
        source = run.context.find((c) => c.path === path)!;
      if (raw === null || hash(raw) !== source.hash) stalePaths.push(path);
    }
    return { ...run, stalePaths };
  }
  async list(projectId: string, documentId?: string) {
    const h = await this.store.handle(projectId),
      folder = await safePath(h.root, '.novel/proposals');
    await mkdir(folder, { recursive: true });
    const runs: Proposal[] = [];
    for (const name of await readdir(folder)) {
      if (/^run_[\w-]+\.json$/.test(name)) {
        const run = await this.get(projectId, name.slice(0, -5));
        if (!documentId || run.documentId === documentId) runs.push(run);
      }
    }
    return runs.sort((a, b) => b.created.localeCompare(a.created));
  }
  async get(projectId: string, runId: string) {
    const active = this.active.get(runId);
    if (active && active.run.projectId === projectId) return this.withStaleness(active.run);
    const content = await textOrNull(await this.path(projectId, runId));
    if (!content) throw new Error('ไม่พบงาน AI');
    const run = JSON.parse(content) as Proposal;
    if (run.projectId !== projectId || run.id !== runId) throw new Error('Run identity mismatch');
    if (run.status === 'running' || run.status === 'queued') {
      run.status = 'interrupted';
      run.error = 'แอปปิดระหว่างทำงาน เก็บคำตอบที่ได้รับไว้แล้ว';
      await this.persist(run);
    }
    return this.withStaleness(run);
  }
  async start(
    options: ContextOptions & {
      provider: 'openai' | 'grok';
      model: string;
      instruction: string;
      kind: 'draft' | 'review';
      contextHash: string;
    },
  ) {
    if (options.provider !== 'openai') throw new Error('Grok ยังไม่ผ่านการตรวจ containment');
    if (this.active.size >= 2) throw new Error('มีงาน AI กำลังทำอยู่ 2 งาน กรุณารอหรือหยุดงานเดิม');
    const context = await buildContext(this.store, options);
    if (context.hash !== options.contextHash)
      throw new Error('CONFLICT: Context เปลี่ยน กรุณาตรวจ Context ใหม่');
    if (context.diagnostics.length) throw new Error(context.diagnostics.join('\n'));
    if (!(await models(this.auth)).some((m) => m.id === options.model))
      throw new Error('โมเดลนี้ไม่อยู่ในบัญชีที่เชื่อมต่อ');
    const run: Proposal = {
      id: id('run'),
      projectId: options.projectId,
      documentId: options.documentId,
      beatId: options.beatId,
      baseHash: context.baseHash,
      baseBody: context.baseBody,
      instruction: options.instruction,
      provider: options.provider,
      model: options.model,
      context: context.items,
      text: '',
      status: 'queued',
      accepted: false,
      created: new Date().toISOString(),
      kind: options.kind,
    };
    await this.persist(run);
    const controller = new AbortController();
    const entry = { controller, run, done: Promise.resolve() };
    this.active.set(run.id, entry);
    entry.done = (async () => {
      try {
        run.status = 'running';
        await this.persist(run);
        let lastSave = 0;
        await generate(
          this.auth,
          run.model,
          promptFor(run.kind, run.instruction, run.context),
          controller.signal,
          async (delta) => {
            run.text += delta;
            if (run.text.length > 2_000_000) throw new Error('คำตอบใหญ่เกินไป');
            if (Date.now() - lastSave > 300) {
              lastSave = Date.now();
              await this.persist(run);
            }
          },
        );
        if (controller.signal.aborted) {
          run.status = 'cancelled';
          return;
        }
        if (run.kind === 'review') run.text = verifyReview(run.text, run.context);
        run.status = 'completed';
      } catch (e) {
        run.status = controller.signal.aborted
          ? 'cancelled'
          : (e as Error).message.startsWith('INTERRUPTED')
            ? 'interrupted'
            : 'failed';
        run.error = (e as Error).message;
      } finally {
        await this.persist(run);
        this.active.delete(run.id);
      }
    })();
    entry.done.catch(() => {
      this.active.delete(run.id);
    });
    return { ...run };
  }
  async cancel(projectId: string, runId: string) {
    const entry = this.active.get(runId);
    if (entry?.run.projectId === projectId) {
      entry.controller.abort();
      await entry.done;
    }
    return this.get(projectId, runId);
  }
  async cancelAll() {
    const entries = [...this.active.values()];
    entries.forEach((e) => e.controller.abort());
    await Promise.allSettled(entries.map((e) => e.done));
  }
  async apply(projectId: string, runId: string) {
    const run = await this.get(projectId, runId);
    if (run.accepted) return run;
    if ((await this.store.history(projectId)).some((r) => r.requestId === run.id)) {
      run.accepted = true;
      await this.persist(run);
      return run;
    }
    if (run.kind !== 'draft' || run.status !== 'completed' || !run.text.trim())
      throw new Error('คำตอบนี้ยังนำไปแทนที่ไม่ได้');
    const doc = await this.store.read(projectId, run.documentId);
    const project = await this.store.project(projectId);
    for (const source of run.context) {
      const info = project.documents.find((d) => d.path === source.path);
      if (!info || (await this.store.read(projectId, info.id)).hash !== source.hash)
        throw new Error('CONFLICT: Context เปลี่ยนหลังเริ่ม AI กรุณาตรวจแหล่งข้อมูลและเริ่มใหม่');
    }
    if (doc.hash !== run.baseHash)
      throw new Error(
        'CONFLICT: ต้นฉบับเปลี่ยนหลังเริ่ม AI กรุณาคัดลอกเฉพาะส่วนที่ต้องการหรือเริ่มใหม่',
      );
    const next = replaceBeat(doc.raw, run.beatId, run.text);
    if (parseChapter(next).beats.length !== parseChapter(doc.raw).beats.length)
      throw new Error('AI เปลี่ยนโครงสร้าง Beat');
    await this.store.save(
      projectId,
      run.documentId,
      next,
      run.baseHash,
      'รับข้อเสนอ AI',
      run.id,
      run.context.map((c) => ({ path: c.path, expected: c.hash })),
    );
    run.accepted = true;
    await this.persist(run);
    return run;
  }
}

import { mkdir, readdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import type { Revision } from '../../domain/types';
import { atomicWrite, hash, id, json, safePath, textOrNull } from './files';
export type Change = { path: string; expected: string | null; content: string | null };
type Journal = Revision & { state: 'pending' | 'committed'; requestId?: string };
export class RevisionStore {
  private queue = Promise.resolve();
  constructor(readonly root: string) {}
  serial<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(fn);
    this.queue = run.then(
      () => {},
      () => {},
    );
    return run;
  }
  async prepare() {
    for (const dir of ['.novel/history/objects', '.novel/history/revisions', '.novel/transactions'])
      await mkdir(await safePath(this.root, dir), { recursive: true });
  }
  async object(value: string) {
    const key = hash(value);
    const p = await safePath(this.root, '.novel/history/objects/' + key);
    if ((await textOrNull(p)) === null) await atomicWrite(p, value);
    return key;
  }
  async content(key: string | null) {
    if (key === null) return null;
    if (!/^[a-f0-9]{64}$/.test(key)) throw new Error('Invalid revision hash');
    const v = await textOrNull(await safePath(this.root, '.novel/history/objects/' + key));
    if (v === null || hash(v) !== key) throw new Error('History object missing/corrupted');
    return v;
  }
  async list(): Promise<Revision[]> {
    await this.prepare();
    const files = await readdir(await safePath(this.root, '.novel/history/revisions'));
    const result: Revision[] = [];
    for (const file of files.filter((n) => n.endsWith('.json')))
      result.push(
        JSON.parse(
          (await textOrNull(await safePath(this.root, '.novel/history/revisions/' + file)))!,
        ),
      );
    return result.sort((a, b) => b.created.localeCompare(a.created));
  }
  async commit(
    changes: Change[],
    label: string,
    requestId?: string,
    checks: { path: string; expected: string }[] = [],
  ): Promise<Revision> {
    return this.serial(async () => {
      await this.recover();
      if (requestId) {
        const found = ((await this.list()) as Journal[]).find((r) => r.requestId === requestId);
        if (found) return found;
      }
      if (new Set(changes.map((c) => c.path)).size !== changes.length)
        throw new Error('Duplicate transaction target');
      for (const check of checks) {
        const raw = await textOrNull(await safePath(this.root, check.path));
        if (raw === null || hash(raw) !== check.expected)
          throw new Error('CONFLICT: Context เปลี่ยนก่อนรับข้อความ AI');
      }
      const files: Revision['files'] = [];
      for (const c of changes) {
        const before = await textOrNull(await safePath(this.root, c.path));
        if ((before === null ? null : hash(before)) !== c.expected)
          throw new Error('CONFLICT: ไฟล์เปลี่ยน กรุณาเปรียบเทียบก่อนบันทึก');
        files.push({
          path: c.path,
          before: before === null ? null : await this.object(before),
          after: c.content === null ? null : await this.object(c.content),
        });
      }
      const rev: Journal = {
        id: id('revision'),
        created: new Date().toISOString(),
        label,
        files,
        state: 'pending',
        requestId,
      };
      const path = await safePath(this.root, '.novel/transactions/' + rev.id + '.json');
      await atomicWrite(path, json(rev));
      for (const file of files) {
        const target = await safePath(this.root, file.path);
        const now = await textOrNull(target);
        if ((now === null ? null : hash(now)) !== file.before)
          throw new Error('CONFLICT: transaction ถูกขัดจังหวะ');
        const after = await this.content(file.after);
        if (after === null) {
          if (now !== null) await unlink(target);
        } else await atomicWrite(target, after);
      }
      rev.state = 'committed';
      await atomicWrite(path, json(rev));
      await atomicWrite(
        await safePath(this.root, '.novel/history/revisions/' + rev.id + '.json'),
        json(rev),
      );
      return rev;
    });
  }
  async recover() {
    await this.prepare();
    for (const name of await readdir(await safePath(this.root, '.novel/transactions'))) {
      if (!/^revision_[\w-]+\.json$/.test(name)) continue;
      const p = await safePath(this.root, '.novel/transactions/' + name);
      const rev: Journal = JSON.parse((await textOrNull(p))!);
      if (rev.state === 'committed') {
        const dest = await safePath(this.root, '.novel/history/revisions/' + rev.id + '.json');
        if ((await textOrNull(dest)) === null) await atomicWrite(dest, json(rev));
        continue;
      }
      // Check every target before rolling forward any interrupted operation.
      for (const f of rev.files) {
        const current = await textOrNull(await safePath(this.root, f.path));
        const h = current === null ? null : hash(current);
        if (h !== f.before && h !== f.after)
          throw new Error('RECOVERY_CONFLICT: เก็บทั้งสองเวอร์ชันไว้ กรุณาตรวจ Project');
      }
      for (const f of rev.files) {
        const target = await safePath(this.root, f.path),
          after = await this.content(f.after);
        if (after === null) {
          if ((await textOrNull(target)) !== null) await unlink(target);
        } else await atomicWrite(target, after);
      }
      rev.state = 'committed';
      await atomicWrite(p, json(rev));
      await atomicWrite(
        await safePath(this.root, '.novel/history/revisions/' + rev.id + '.json'),
        json(rev),
      );
    }
  }
  async restore(revisionId: string) {
    const rev = (await this.list()).find((r) => r.id === revisionId);
    if (!rev) throw new Error('ไม่พบเวอร์ชัน');
    const changes: Change[] = [];
    for (const f of rev.files) {
      const now = await textOrNull(await safePath(this.root, f.path));
      if ((now === null ? null : hash(now)) !== f.after)
        throw new Error('CONFLICT: มีการแก้ไขหลังเวอร์ชันนี้ ใช้เปรียบเทียบและคัดลอกข้อความแทน');
      changes.push({ path: f.path, expected: f.after, content: await this.content(f.before) });
    }
    return this.commit(changes, 'ย้อนคืน: ' + rev.label);
  }
  async preview(revisionId: string) {
    const rev = (await this.list()).find((r) => r.id === revisionId);
    if (!rev) throw new Error('ไม่พบเวอร์ชัน');
    return {
      ...rev,
      files: await Promise.all(
        rev.files.map(async (f) => ({
          ...f,
          beforeText: await this.content(f.before),
          afterText: await this.content(f.after),
        })),
      ),
    };
  }
}

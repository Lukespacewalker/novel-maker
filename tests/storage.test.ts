import { afterAll, beforeAll, expect, test } from 'bun:test';
import { mkdtemp, mkdir, readFile, writeFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ProjectStore } from '../src/lib/server/projects/store';
import { acquireLock } from '../src/lib/server/documents/lock';
let base: string, store: ProjectStore;
beforeAll(async () => {
  base = await mkdtemp(join(tmpdir(), 'novel-test-'));
  store = new ProjectStore(join(base, 'app'), join(base, 'books'));
  await store.init();
});
afterAll(async () => {
  await store?.close();
  if (base) await rm(base, { recursive: true, force: true });
});
test('creates real portable files and refuses folder collisions', async () => {
  const p = await store.create('เรื่องแรก', 'story');
  expect(await readFile(join(p.path, 'AGENTS.md'), 'utf8')).toContain('Outline');
  expect(p.manifest.chapters).toHaveLength(1);
  await expect(store.create('เรื่องใหม่', 'story')).rejects.toThrow();
});
test('stale writes fail; history restores without discarding newer history', async () => {
  const p = await store.create('สอง', 'two');
  const id = p.manifest.chapters[0].chapterId;
  const d = await store.read(p.manifest.projectId, id);
  const next = await store.save(
    p.manifest.projectId,
    id,
    d.raw + '\nข้อความของคน\n',
    d.hash,
    'แก้ข้อความ',
  );
  await expect(store.save(p.manifest.projectId, id, 'stale', d.hash)).rejects.toThrow('CONFLICT');
  expect((await store.read(p.manifest.projectId, id)).raw).toBe(next.raw);
  const h = await store.history(p.manifest.projectId);
  expect(h.length).toBeGreaterThan(0);
  await store.restore(p.manifest.projectId, h[0].id);
  expect((await store.read(p.manifest.projectId, id)).raw).toBe(d.raw);
  expect((await store.history(p.manifest.projectId)).length).toBeGreaterThan(h.length);
});
test('rejects traversal and linked project files', async () => {
  await expect(store.create('x', '../escape')).rejects.toThrow();
  const p = await store.create('สาม', 'three');
  const outside = join(base, 'outside');
  await mkdir(outside);
  await writeFile(join(outside, 'bad.md'), 'secret');
  await symlink(outside, join(p.path, 'characters', 'linked'), 'junction');
  await expect(store.project(p.manifest.projectId)).rejects.toThrow();
});
test('OS lock prevents a second holder and releases on close', async () => {
  const file = join(base, 'lock-file');
  const a = await acquireLock(file);
  await expect(acquireLock(file)).rejects.toThrow('LOCKED');
  await a();
  const b = await acquireLock(file);
  await b();
}, 15000);

import { test, expect } from 'bun:test';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, readFile, writeFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { acquireLock } from '../src/lib/server/documents/lock';
import { RevisionStore } from '../src/lib/server/documents/revisions';
import { hash } from '../src/lib/server/documents/files';
async function cleanup(base: string) {
  if (
    !resolve(base).startsWith(resolve(tmpdir()) + sep) ||
    !base.includes('novel-independent-review-')
  )
    throw new Error('Unsafe cleanup');
  await rm(base, { recursive: true, force: true });
}
test('Windows lock becomes available after abrupt Bun owner termination', async () => {
  const base = await mkdtemp(join(tmpdir(), 'novel-independent-review-'));
  const path = join(base, 'project.lock');
  const child = spawn(process.execPath, [resolve('tests/fixtures/lock-holder.ts'), path], {
    cwd: process.cwd(),
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  try {
    await new Promise<void>((yes, no) => {
      const timer = setTimeout(() => no(new Error('holder timeout')), 10000);
      child.stdout.on('data', (b) => {
        if (b.toString().includes('REVIEW_LOCK_READY')) {
          clearTimeout(timer);
          yes();
        }
      });
      child.on('error', no);
    });
    await expect(acquireLock(path)).rejects.toThrow('LOCKED');
    await new Promise<void>((yes) => {
      child.once('exit', () => yes());
      child.kill();
    });
    let release: undefined | (() => Promise<void>);
    for (let i = 0; i < 10 && !release; i++) {
      try {
        release = await acquireLock(path);
      } catch {
        await Bun.sleep(100);
      }
    }
    expect(release).toBeDefined();
    await release?.();
  } finally {
    child.kill();
    await cleanup(base);
  }
}, 20000);

test('failed Windows replace preserves preimage and temp and recovers after release', async () => {
  const base = await mkdtemp(join(tmpdir(), 'novel-independent-review-'));
  const file = join(base, 'plots.md');
  let release: undefined | (() => Promise<void>);
  try {
    const revisions = new RevisionStore(base);
    await revisions.prepare();
    await writeFile(file, 'original');
    const original = revisions.content.bind(revisions);
    revisions.content = async (key) => {
      const text = await original(key);
      release = await acquireLock(file);
      return text;
    };
    await expect(
      revisions.commit(
        [{ path: 'plots.md', expected: hash('original'), content: 'replacement' }],
        'review',
      ),
    ).rejects.toThrow();
    await release?.();
    release = undefined;
    revisions.content = original;
    expect(await readFile(file, 'utf8')).toBe('original');
    expect((await readdir(base)).some((n) => n.startsWith('plots.md.') && n.endsWith('.tmp'))).toBe(
      true,
    );
    expect(await original(hash('original'))).toBe('original');
    expect(await original(hash('replacement'))).toBe('replacement');
    await revisions.recover();
    expect(await readFile(file, 'utf8')).toBe('replacement');
    expect(await revisions.list()).toHaveLength(1);
  } finally {
    await release?.();
    await cleanup(base);
  }
}, 20000);

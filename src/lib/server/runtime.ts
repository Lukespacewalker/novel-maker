import { homedir } from 'node:os';
import { join } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { ProjectStore } from './projects/store';
import { acquireLock } from './documents/lock';
type Runtime = {
  store: Promise<ProjectStore>;
  session: string;
  ticket: { value: string; expires: number; used: boolean };
  leases: Map<string, { owner: string; expires: number }>;
};
const global = globalThis as typeof globalThis & { __novelRuntime?: Runtime };
export const dataDir =
  process.env.NOVEL_DATA_DIR ?? join(process.env.LOCALAPPDATA ?? homedir(), 'NovelMaker');
let ready: Promise<ProjectStore> | undefined;
export const runtime = (global.__novelRuntime ??= {
  session: randomBytes(32).toString('hex'),
  ticket: {
    value: process.env.NOVEL_BOOTSTRAP ?? randomBytes(32).toString('hex'),
    expires: Date.now() + 10 * 60 * 1000,
    used: false,
  },
  leases: new Map(),
  get store() {
    return (ready ??= (async () => {
      await mkdir(dataDir, { recursive: true });
      await acquireLock(join(dataDir, 'application.lock'));
      const store = new ProjectStore(
        dataDir,
        process.env.NOVEL_LIBRARY_DIR ?? join(homedir(), 'Documents', 'Novel Maker'),
      );
      await store.init();
      return store;
    })());
  },
});
export function claim(project: string, doc: string, owner: string, release = false) {
  const key = project + ':' + doc,
    current = runtime.leases.get(key);
  if (!owner || owner.length > 100) throw new Error('Invalid tab identity');
  if (current && current.owner !== owner && current.expires > Date.now())
    throw new Error('LOCKED: เอกสารกำลังแก้ในอีกแท็บ');
  if (release) runtime.leases.delete(key);
  else runtime.leases.set(key, { owner, expires: Date.now() + 30000 });
}

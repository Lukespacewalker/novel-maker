import { lstat, mkdir, open, readFile, rename, realpath } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
export const hash = (value: string) => createHash('sha256').update(value).digest('hex');
export const id = (prefix: string) => prefix + '_' + randomUUID();
export const json = (value: unknown) => JSON.stringify(value, null, 2) + '\n';
export function contained(root: string, target: string) {
  const r = relative(root, target);
  return r === '' || (!r.startsWith('..' + sep) && r !== '..' && !isAbsolute(r));
}
export function filename(value: string) {
  if (
    !value ||
    value.length > 100 ||
    /[<>:"/\\|?*\x00-\x1f]/.test(value) ||
    /[. ]$/.test(value) ||
    value === '.' ||
    value === '..' ||
    /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(value)
  )
    throw new Error('ชื่อ Folder หรือไฟล์ไม่ถูกต้อง');
  return value;
}
export async function safePath(root: string, name: string): Promise<string> {
  if (
    !name ||
    isAbsolute(name) ||
    name.includes('\\') ||
    name.split('/').some((s) => !s || s === '.' || s === '..' || s.includes(':'))
  )
    throw new Error('PATH: เส้นทางไม่ถูกต้อง');
  const full = resolve(root, name);
  if (!contained(root, full)) throw new Error('PATH: นอก Project');
  let current = root;
  for (const part of name.split('/')) {
    current = join(current, part);
    try {
      const st = await lstat(current);
      if (st.isSymbolicLink()) throw new Error('PATH: ไม่อนุญาต symlink/junction');
      const actual = await realpath(current);
      if (!contained(root, actual)) throw new Error('PATH: นอก Project');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
    }
  }
  return full;
}
export async function textOrNull(path: string) {
  try {
    return await readFile(path, 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw e;
  }
}
export async function atomicWrite(path: string, value: string) {
  await mkdir(dirname(path), { recursive: true });
  const temp = path + '.' + randomUUID() + '.tmp';
  const handle = await open(temp, 'wx', 0o600);
  try {
    await handle.writeFile(value, 'utf8');
    await handle.sync();
  } finally {
    await handle.close();
  }
  // A failed replace retains both the original and the completed temporary file.
  await rename(temp, path);
}

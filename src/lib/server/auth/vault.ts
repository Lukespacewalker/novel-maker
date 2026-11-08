import { spawn } from 'node:child_process';
import { resolve, join } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { atomicWrite, textOrNull } from '../documents/files';
export async function dpapi(mode: 'protect' | 'unprotect', input: Buffer): Promise<Buffer> {
  if (process.platform !== 'win32') throw new Error('Credential vault ต้องใช้ Windows ในรุ่นนี้');
  return new Promise((yes, no) => {
    const child = spawn(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        resolve('scripts/vault.ps1'),
        '-Mode',
        mode,
      ],
      { windowsHide: true, stdio: 'pipe' },
    );
    let out = '';
    const timer = setTimeout(() => {
      child.kill();
      no(new Error('Credential vault timeout'));
    }, 10000);
    child.stdout.on('data', (b) => {
      out += b.toString();
      if (out.length > 1_000_000) child.kill();
    });
    child.stderr.resume();
    child.on('error', () => {
      clearTimeout(timer);
      no(new Error('เปิด Credential vault ไม่ได้'));
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      if (code !== 0) no(new Error('เปิด Credential vault ไม่ได้'));
      else yes(Buffer.from(out.trim(), 'base64'));
    });
    child.stdin.end(input.toString('base64') + '\n');
  });
}
export class CredentialVault<T> {
  constructor(private directory: string) {}
  async read(): Promise<T | null> {
    const encrypted = await textOrNull(join(this.directory, 'credentials.dpapi'));
    return encrypted === null
      ? null
      : JSON.parse((await dpapi('unprotect', Buffer.from(encrypted, 'base64'))).toString('utf8'));
  }
  async write(value: T) {
    await mkdir(this.directory, { recursive: true });
    const encrypted = await dpapi('protect', Buffer.from(JSON.stringify(value)));
    await atomicWrite(join(this.directory, 'credentials.dpapi'), encrypted.toString('base64'));
  }
}

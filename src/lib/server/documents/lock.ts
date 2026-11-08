import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
export async function acquireLock(file: string): Promise<() => Promise<void>> {
  if (process.platform !== 'win32') throw new Error('OS lock รองรับ Windows ในรุ่นนี้');
  const child = spawn(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      resolve('scripts/project-lock.ps1'),
      '-LockPath',
      file,
    ],
    { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true },
  );
  await new Promise<void>((yes, no) => {
    let done = false,
      output = '';
    const finish = (error?: Error) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      error ? no(error) : yes();
    };
    const timer = setTimeout(() => {
      child.kill();
      finish(new Error('LOCKED: lock helper timeout'));
    }, 8000);
    child.on('error', () => finish(new Error('LOCKED: เริ่ม OS lock ไม่ได้')));
    child.on('exit', () => finish(new Error('LOCKED: Project เปิดอยู่ในอีก process')));
    child.stdout.on('data', (chunk) => {
      output += chunk.toString();
      if (output.includes('READY')) finish();
      else if (output.includes('LOCKED'))
        finish(new Error('LOCKED: Project เปิดอยู่ในอีก process'));
    });
  });
  let released = false;
  return async () => {
    if (released) return;
    released = true;
    await new Promise<void>((yes) => {
      if (child.exitCode !== null) return yes();
      child.once('exit', () => yes());
      child.stdin.end('\n');
    });
  };
}

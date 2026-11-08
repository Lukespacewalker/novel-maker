import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
const localBun = resolve('.local/tools/bun-windows-x64/bun.exe');
const executable =
  Bun.semver.order(Bun.version, '1.4.0') >= 0
    ? process.execPath
    : existsSync(localBun)
      ? localBun
      : null;
if (!executable)
  throw new Error(
    'ต้องใช้ Bun 1.4 ขึ้นไป เปิด Start-NovelMaker.ps1 เพื่อเตรียม runtime ใน Project นี้',
  );
const dev = process.argv.includes('--dev');
const port = dev ? 5173 : 4173;
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid port');
process.env.HOST = '127.0.0.1';
process.env.PORT = String(port);
process.env.NOVEL_BOOTSTRAP = randomBytes(32).toString('hex');
const address = `http://127.0.0.1:${port}`;
process.env.ORIGIN = address;
const child = spawn(
  executable,
  dev
    ? ['--bun', 'vite', 'dev', '--host', '127.0.0.1', '--port', String(port), '--strictPort']
    : ['build/index.js'],
  { stdio: ['inherit', 'pipe', 'inherit'], windowsHide: true, env: process.env },
);
let opened = false;
child.stdout.on('data', (data) => {
  const message = data.toString();
  process.stdout.write(message);
  if (!opened && /Listening on|Local:/.test(message)) {
    opened = true;
    if (process.env.NOVEL_NO_OPEN !== '1')
      spawn(
        'powershell.exe',
        [
          '-NoProfile',
          '-Command',
          'Start-Process',
          '-WindowStyle',
          'Hidden',
          `${address}/launch?ticket=${process.env.NOVEL_BOOTSTRAP}`,
        ],
        { windowsHide: true, stdio: 'ignore' },
      );
    console.log('Novel Maker พร้อมใช้งานที่ ' + address);
  }
});
process.on('SIGINT', () => child.kill());
process.on('SIGTERM', () => child.kill());
child.on('exit', (code) => process.exit(code ?? 0));

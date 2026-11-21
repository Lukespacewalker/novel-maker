// Runs the built application with disposable state; refuses to share an occupied port.
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const base = await mkdtemp(join(tmpdir(), 'novel-http-'));
const ticket = crypto.randomUUID();
const child = spawn(process.execPath, ['build/index.js'], {
  cwd: process.cwd(),
  windowsHide: true,
  stdio: 'pipe',
  env: {
    ...process.env,
    HOST: '127.0.0.1',
    PORT: '4173',
    NOVEL_DATA_DIR: join(base, 'app'),
    NOVEL_LIBRARY_DIR: join(base, 'books'),
    NOVEL_BOOTSTRAP: ticket,
    NOVEL_ACCESS_ORIGIN: 'https://novel.example.com',
    NOVEL_ACCESS_TEAM: 'novel-test',
    NOVEL_ACCESS_AUDIENCE: 'a'.repeat(64),
    NOVEL_ACCESS_EMAIL: 'owner@example.com',
  },
});
const origin = 'http://127.0.0.1:4173';
try {
  await new Promise<void>((yes, no) => {
    const timeout = setTimeout(() => no(new Error('Server readiness timeout')), 15000);
    child.stdout.on('data', (b) => {
      if (b.toString().includes('Listening on')) {
        clearTimeout(timeout);
        yes();
      }
    });
    child.on('error', no);
    child.on('exit', () => {
      clearTimeout(timeout);
      no(new Error('Disposable server did not start (port 4173 may be occupied)'));
    });
  });
  const launch = await fetch(origin + '/launch?ticket=' + ticket, { redirect: 'manual' });
  assert.equal(launch.status, 303);
  const header = launch.headers.get('set-cookie') ?? '';
  assert.match(header, /HttpOnly/i);
  assert.match(header, /SameSite=Strict/i);
  const cookie = header.split(';')[0];
  assert.match(cookie, /^novel_session=/);
  assert.equal(
    (await fetch(origin + '/launch?ticket=' + ticket, { redirect: 'manual' })).status,
    403,
  );
  const post = (body: unknown, headers: Record<string, string> = {}) =>
    fetch(origin + '/api/command', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
  assert.equal((await post({ action: 'init' }, { origin })).status, 401);
  assert.equal(
    (await post({ action: 'init' }, { cookie, origin: 'https://attacker.invalid' })).status,
    401,
  );
  assert.equal((await post({ action: 'init' }, { cookie })).status, 401);
  assert.equal(
    (await post({ action: 'init' }, { cookie, origin, host: 'attacker.invalid' })).status,
    403,
  );
  const remoteHeaders = { host: 'novel.example.com', origin: 'https://novel.example.com' };
  assert.equal((await fetch(origin, { headers: { host: remoteHeaders.host } })).status, 403);
  assert.equal((await post({ action: 'init' }, { ...remoteHeaders, cookie })).status, 403);
  assert.equal(
    (
      await post(
        { action: 'init' },
        { ...remoteHeaders, 'cf-access-jwt-assertion': 'forged.payload.value' },
      )
    ).status,
    403,
  );
  assert.equal(
    (await post({ action: 'init' }, { cookie, origin, 'cf-ray': 'test-proxy' })).status,
    403,
  );
  assert.equal(
    (await fetch(origin + '/launch?ticket=' + ticket, { headers: { host: remoteHeaders.host } }))
      .status,
    403,
  );
  const init = await post({ action: 'init' }, { cookie, origin });
  assert.equal(init.status, 200);
  const data = (await init.json()) as { result: { roots: string[] } };
  assert.deepEqual(data.result.roots, [join(base, 'books')]);
  const create = await post(
    { action: 'create', title: 'HTTP disposable story', folder: 'test', root: join(base, 'books') },
    { cookie, origin },
  );
  assert.equal(create.status, 200);
  const p = ((await create.json()) as any).result;
  const docId = p.manifest.chapters[0].chapterId;
  const claim = await post(
    { action: 'claim', projectId: p.manifest.projectId, documentId: docId, tabId: 'first' },
    { cookie, origin },
  );
  assert.equal(claim.status, 200);
  assert.equal(
    (
      await post(
        { action: 'claim', projectId: p.manifest.projectId, documentId: docId, tabId: 'second' },
        { cookie, origin },
      )
    ).status,
    423,
  );
  const exportResponse = await post(
    { action: 'export', projectId: p.manifest.projectId },
    { cookie, origin },
  );
  assert.equal(exportResponse.status, 200);
  const exported = ((await exportResponse.json()) as any).result;
  assert.ok(!exported.includes('novel:'));
  assert.ok(!exported.includes('novel_session'));
  const callback = await fetch(origin + '/auth/callback?state=wrong&code=not-real');
  assert.equal(callback.status, 400);
  const page = await fetch(origin);
  const csp = page.headers.get('content-security-policy') ?? '';
  assert.match(csp, /script-src/);
  assert.ok(!/script-src[^;]*'unsafe-inline'/.test(csp));
  console.log(
    'PASS: real HTTP bootstrap, session, host and Origin checks, project creation, tab lease, clean export, OAuth rejection, CSP, and denial of unauthorized remote requests',
  );
} finally {
  await new Promise<void>((yes) => {
    if (child.exitCode !== null) {
      yes();
      return;
    }
    child.once('exit', () => yes());
    child.kill();
  });
  // Bun on Windows can return EBUSY before the lock helper has observed pipe EOF.
  for (let attempt = 0; ; attempt++) {
    try {
      await rm(base, { recursive: true, force: true });
      break;
    } catch (error) {
      if (attempt >= 20) throw error;
      await Bun.sleep(100);
    }
  }
}

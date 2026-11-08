import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { atomicWrite } from '../documents/files';
import type { ProviderStatus } from '../../domain/types';
export function command(
  binary: string,
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
  stdin = '',
  timeout = 8000,
): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((yes, no) => {
    const child = spawn(binary, args, { cwd, env, windowsHide: true, stdio: 'pipe' });
    let stdout = '',
      stderr = '';
    const timer = setTimeout(() => child.kill(), timeout);
    child.stdout.on('data', (b) => {
      stdout += b.toString();
      if (stdout.length > 1_000_000) child.kill();
    });
    child.stderr.on('data', (b) => {
      stderr += b.toString();
      if (stderr.length > 1_000_000) child.kill();
    });
    child.on('error', (e) => {
      clearTimeout(timer);
      no(e);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      yes({ code, stdout, stderr });
    });
    child.stdin.on('error', () => {});
    child.stdin.end(stdin);
  });
}
export class GrokProvider {
  private status: ProviderStatus = {
    id: 'grok',
    label: 'Grok Build',
    ready: false,
    models: [],
    message: 'ยังไม่ได้ตรวจ Grok บนเครื่อง',
  };
  constructor(private directory: string) {}
  getStatus() {
    return this.status;
  }
  async probe() {
    // An empty, app-owned profile prevents discovery of the user's hooks/plugins.
    // No login tokens are copied, and no manuscript path is passed to the CLI.
    const staging = join(this.directory, 'grok-probe'),
      profile = join(staging, 'profile');
    await mkdir(profile, { recursive: true });
    const env: NodeJS.ProcessEnv = {};
    for (const name of [
      'SystemRoot',
      'WINDIR',
      'PATH',
      'PATHEXT',
      'TEMP',
      'TMP',
      'USERPROFILE',
      'LOCALAPPDATA',
      'APPDATA',
    ])
      if (process.env[name]) env[name] = process.env[name];
    Object.assign(env, {
      GROK_HOME: profile,
      GROK_DISABLE_AUTOUPDATER: '1',
      GROK_MEMORY: '0',
      GROK_SUBAGENTS: '0',
      GROK_GOAL: '0',
      GROK_WRITE_FILE: '0',
      GROK_WEB_FETCH: '0',
      GROK_LSP_TOOLS: '0',
    });
    for (const provider of ['CURSOR', 'CLAUDE'])
      for (const kind of ['SKILLS', 'RULES', 'AGENTS', 'MCPS', 'HOOKS'])
        env[`GROK_${provider}_${kind}_ENABLED`] = '0';
    await atomicWrite(
      join(profile, 'config.toml'),
      '[cli]\nauto_update = false\n[permission]\nrules = [{ action = "deny", tool = "any" }]\n[session]\nload_envrc = false\n',
    );
    try {
      const version = await command('grok', ['--version'], staging, env);
      if (version.code !== 0) throw new Error('version');
      const init =
        JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: {
            protocolVersion: 1,
            clientCapabilities: {
              fs: { readTextFile: false, writeTextFile: false },
              terminal: false,
            },
            clientInfo: { name: 'novel-maker', version: '0.1.0' },
          },
        }) + '\n';
      const result = await command(
        'grok',
        [
          '--tools',
          '',
          '--sandbox',
          'strict',
          '--no-subagents',
          '--disable-web-search',
          '--permission-mode',
          'dontAsk',
          'agent',
          '--no-leader',
          'stdio',
        ],
        staging,
        env,
        init,
      );
      // ACP 1 can deny requests to this client but cannot attest that the CLI's
      // native filesystem/tools/hooks are disabled. Never equate cwd with isolation.
      const initialize = result.stdout
        .split('\n')
        .map((line) => {
          try {
            return JSON.parse(line);
          } catch {
            return null;
          }
        })
        .find((v) => v?.id === 1);
      const evidence = {
        version: version.stdout.trim().slice(0, 80),
        exitCode: result.code,
        initialized: !!initialize?.result,
        protocolVersion: initialize?.result?.protocolVersion ?? null,
        verifiedContainment: false,
        checkedAt: new Date().toISOString(),
      };
      await atomicWrite(join(staging, 'evidence.json'), JSON.stringify(evidence, null, 2));
      this.status = {
        id: 'grok',
        label: 'Grok Build',
        ready: false,
        models: [],
        message: `พบ ${evidence.version} แต่ยังยืนยันการปิด native tools / hooks ผ่าน ACP ไม่ได้ จึงยังไม่เปิดส่งต้นฉบับให้ Grok ในรุ่นนี้`,
      };
    } catch {
      this.status = {
        id: 'grok',
        label: 'Grok Build',
        ready: false,
        models: [],
        message: 'ยังเรียก Grok Build ไม่ได้ กรุณาติดตั้ง CLI และให้คำสั่ง grok อยู่ใน PATH',
      };
    }
    return this.status;
  }
}

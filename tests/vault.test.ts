import { test, expect } from 'bun:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CredentialVault } from '../src/lib/server/auth/vault';
test('Windows DPAPI vault encrypts credentials and rejects corrupted ciphertext', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'novel-vault-'));
  try {
    const vault = new CredentialVault<{ token: string }>(dir);
    await vault.write({ token: 'disposable-test-secret' });
    expect((await vault.read())?.token).toBe('disposable-test-secret');
    const encrypted = await readFile(join(dir, 'credentials.dpapi'), 'utf8');
    expect(encrypted).not.toContain('disposable-test-secret');
    expect(Buffer.from(encrypted, 'base64').toString('utf8')).not.toContain(
      'disposable-test-secret',
    );
    const corrupt = Buffer.from(encrypted, 'base64');
    corrupt[corrupt.length - 8] ^= 0xff;
    await writeFile(join(dir, 'credentials.dpapi'), corrupt.toString('base64'));
    await expect(vault.read()).rejects.toThrow();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}, 15000);

import { describe, expect, test } from 'bun:test';
import { generateKeyPair, SignJWT } from 'jose';
import {
  accessConfig,
  createAccessVerifier,
  remoteOriginAllowed,
  remoteActionAllowed,
} from '../src/lib/server/auth/access';

const env = {
  NOVEL_ACCESS_ORIGIN: 'https://novel.example.com',
  NOVEL_ACCESS_TEAM: 'example-team',
  NOVEL_ACCESS_AUDIENCE: 'a'.repeat(64),
  NOVEL_ACCESS_EMAIL: 'owner@example.com',
};
const config = accessConfig(env)!;

describe('Cloudflare Access for the writing workspace', () => {
  test('requires all settings and pins the Cloudflare issuer', () => {
    expect(accessConfig({})).toBeNull();
    expect(() => accessConfig({ NOVEL_ACCESS_ORIGIN: env.NOVEL_ACCESS_ORIGIN })).toThrow();
    expect(() => accessConfig({ ...env, NOVEL_ACCESS_TEAM: 'evil.example/keys' })).toThrow();
    expect(() =>
      accessConfig({ ...env, NOVEL_ACCESS_ORIGIN: 'http://novel.example.com' }),
    ).toThrow();
    expect(config.issuer).toBe('https://example-team.cloudflareaccess.com');
  });

  test('only accepts a currently valid app token signed for this user, issuer and audience', async () => {
    const { publicKey, privateKey } = await generateKeyPair('RS256');
    const attacker = await generateKeyPair('RS256');
    const verify = createAccessVerifier(config, () => publicKey);
    const sign = (updates: Record<string, unknown> = {}, key = privateKey) =>
      new SignJWT({
        email: 'owner@example.com',
        type: 'app',
        iss: config.issuer,
        aud: [config.audience],
        sub: 'owner-subject',
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 900,
        ...updates,
      })
        .setProtectedHeader({ alg: 'RS256' })
        .sign(key);
    expect(await verify(await sign())).toBe(true);
    expect(await verify(null)).toBe(false);
    expect(await verify('fake.jwt.value')).toBe(false);
    expect(await verify(await sign({}, attacker.privateKey))).toBe(false);
    for (const updates of [
      { email: 'someone@example.com' },
      { iss: 'https://other-team.cloudflareaccess.com' },
      { aud: ['wrong'] },
      { exp: 1 },
      { nbf: Math.floor(Date.now() / 1000) + 600 },
      { exp: undefined },
      { type: 'org' },
      { sub: '' },
      { iat: undefined },
    ])
      expect(await verify(await sign(updates))).toBe(false);
  });

  test('requires an exact public Origin on commands and excludes local administration', () => {
    const req = (origin?: string, site?: string) =>
      new Request(config.origin + '/api/command', {
        method: 'POST',
        headers: {
          ...(origin ? { origin } : {}),
          ...(site ? { 'sec-fetch-site': site } : {}),
        },
      });
    expect(remoteOriginAllowed(req(config.origin, 'same-origin'), config.origin)).toBe(true);
    expect(remoteOriginAllowed(req(), config.origin)).toBe(false);
    expect(remoteOriginAllowed(req('http://127.0.0.1:4173'), config.origin)).toBe(false);
    expect(remoteOriginAllowed(req(config.origin, 'cross-site'), config.origin)).toBe(false);
    expect(remoteActionAllowed('save')).toBe(true);
    for (const action of ['addRoot', 'oauthStart', 'oauthSelect', 'oauthLogout', 'grokProbe']) {
      expect(remoteActionAllowed(action)).toBe(false);
    }
  });
});

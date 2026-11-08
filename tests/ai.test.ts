import { test, expect } from 'bun:test';
import { consumeResponses } from '../src/lib/server/ai/openai';
import { verifyReview } from '../src/lib/server/ai/context';
import { callbackClient, validateIdentity } from '../src/lib/server/auth/openai';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
function stream(chunks: string[]) {
  return new ReadableStream<Uint8Array>({
    start(c) {
      chunks.forEach((s) => c.enqueue(new TextEncoder().encode(s)));
      c.close();
    },
  });
}
test('Responses keeps partial text but requires explicit completed event', async () => {
  let text = '';
  await consumeResponses(
    stream([
      'data: {"type":"response.output_text.delta","delta":"สวัสดี"}\n',
      '\ndata: {"type":"response.completed"}\n\n',
    ]),
    async (s) => {
      text += s;
    },
  );
  expect(text).toBe('สวัสดี');
  await expect(
    consumeResponses(
      stream(['data: {"type":"response.output_text.delta","delta":"ครึ่งเดียว"}\n\n']),
      async () => {},
    ),
  ).rejects.toThrow('INTERRUPTED');
  await expect(
    consumeResponses(
      stream([
        'data: {"type":"response.failed","response":{"error":{"code":"subscription_sharing_usage_limit_exceeded"}}}\n\n',
      ]),
      async () => {},
    ),
  ).rejects.toThrow('subscription_sharing_usage_limit_exceeded');
});
test('OAuth rejects expired state, wrong state and client substitution', () => {
  const a = {
    state: 'expected',
    nonce: 'n',
    verifier: 'v',
    redirect: 'http://127.0.0.1:4173/auth/callback',
    expires: Date.now() + 10000,
  };
  expect(() => callbackClient(a, new URL(a.redirect + '?state=wrong&client_id=oaiapp_a'))).toThrow(
    'state',
  );
  expect(callbackClient(a, new URL(a.redirect + '?state=expected&client_id=oaiapp_a'))).toBe(
    'oaiapp_a',
  );
  expect(() =>
    callbackClient(
      { ...a, clientId: 'oaiapp_a' },
      new URL(a.redirect + '?state=expected&client_id=oaiapp_b'),
    ),
  ).toThrow('client');
  expect(() =>
    callbackClient(
      { ...a, expires: 0 },
      new URL(a.redirect + '?state=expected&client_id=oaiapp_a'),
    ),
  ).toThrow('state');
});
test('ID token validation binds signature issuer audience nonce and identity', async () => {
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  const key = createLocalJWKSet({ keys: [await exportJWK(publicKey)] });
  const token = await new SignJWT({ nonce: 'nonce', email: 'test@example.invalid' })
    .setProtectedHeader({ alg: 'RS256' })
    .setIssuer('https://auth.openai.com')
    .setAudience('oaiapp_test')
    .setSubject('subject')
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(privateKey);
  expect((await validateIdentity(token, 'oaiapp_test', 'nonce', undefined, key)).subject).toBe(
    'subject',
  );
  await expect(validateIdentity(token, 'oaiapp_wrong', 'nonce', undefined, key)).rejects.toThrow();
  await expect(validateIdentity(token, 'oaiapp_test', 'wrong', undefined, key)).rejects.toThrow();
  await expect(validateIdentity(token, 'oaiapp_test', 'nonce', 'another', key)).rejects.toThrow();
});
test('reviews reject invented citations and preserve exact evidence', () => {
  const context = [
    {
      documentId: 'char_a#identity',
      path: 'characters/a.md',
      hash: 'x',
      reason: 'test',
      text: 'ชื่อ มาลี มาจากเชียงใหม่',
    },
  ];
  const review = {
    summary: 'ตรวจแล้ว',
    findings: [
      {
        severity: 'medium',
        message: 'สถานที่',
        sourceId: 'char_a#identity',
        quote: 'มาจากเชียงใหม่',
        suggestion: 'ตรวจสถานที่',
      },
    ],
  };
  expect(verifyReview(JSON.stringify(review), context)).toContain('เชียงใหม่');
  review.findings[0].quote = 'มาจากกรุงเทพ';
  expect(() => verifyReview(JSON.stringify(review), context)).toThrow('หลักฐาน');
});

import { expect, test } from 'bun:test';
import { validateRequest, consumeTicket } from '../src/lib/server/auth/local';
test('rejects hostile host, origin and missing app session', () => {
  expect(
    validateRequest(
      new Request('http://127.0.0.1:4173/api', { headers: { host: 'evil.com' } }),
      's',
    ),
  ).toBe(false);
  expect(
    validateRequest(
      new Request('http://127.0.0.1:4173/api', {
        method: 'POST',
        headers: { host: '127.0.0.1:4173', origin: 'https://evil.com', cookie: 'novel_session=s' },
      }),
      's',
    ),
  ).toBe(false);
  expect(
    validateRequest(
      new Request('http://127.0.0.1:4173/api', { headers: { host: '127.0.0.1:4173' } }),
      's',
    ),
  ).toBe(false);
  expect(
    validateRequest(
      new Request('http://127.0.0.1:4173/api', {
        method: 'POST',
        headers: {
          host: '127.0.0.1:4173',
          origin: 'http://127.0.0.1:4173',
          cookie: 'novel_session=s',
        },
      }),
      's',
    ),
  ).toBe(true);
});
test('bootstrap tickets expire and can only be consumed once', () => {
  const ticket = { value: 'secret', expires: Date.now() + 10000, used: false };
  expect(consumeTicket(ticket, 'wrong')).toBe(false);
  expect(consumeTicket(ticket, 'secret')).toBe(true);
  expect(consumeTicket(ticket, 'secret')).toBe(false);
  expect(consumeTicket({ value: 'x', expires: Date.now() - 1, used: false }, 'x')).toBe(false);
});

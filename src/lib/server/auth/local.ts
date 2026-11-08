import { timingSafeEqual } from 'node:crypto';
export function equals(a: string, b: string) {
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export function localHost(request: Request) {
  const url = new URL(request.url);
  return (
    url.protocol === 'http:' &&
    url.hostname === '127.0.0.1' &&
    request.headers.get('host') === url.host
  );
}
export function validateRequest(request: Request, session: string) {
  if (!localHost(request)) return false;
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return false;
  if (!['GET', 'HEAD'].includes(request.method) && origin !== new URL(request.url).origin)
    return false;
  if (request.headers.get('sec-fetch-site') === 'cross-site') return false;
  const cookie =
    request.headers
      .get('cookie')
      ?.split(';')
      .map((s) => s.trim())
      .find((s) => s.startsWith('novel_session='))
      ?.slice(14) ?? '';
  return !!session && equals(cookie, session);
}
export function consumeTicket(
  ticket: { value: string; expires: number; used: boolean },
  value: string,
) {
  if (ticket.used || ticket.expires < Date.now() || !equals(ticket.value, value)) return false;
  ticket.used = true;
  return true;
}

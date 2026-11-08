import type { Handle } from '@sveltejs/kit/hooks';
import { runtime } from './lib/server/runtime';
import { consumeTicket, localHost, validateRequest } from './lib/server/auth/local';
export const handle: Handle = async ({ event, resolve }) => {
  if (!localHost(event.request)) return new Response('Local access only', { status: 403 });
  if (event.url.pathname === '/launch') {
    if (!consumeTicket(runtime.ticket, event.url.searchParams.get('ticket') ?? ''))
      return new Response('ลิงก์เปิดแอปหมดอายุ กรุณาเปิดผ่าน bun run start อีกครั้ง', {
        status: 403,
      });
    const cookie = event.cookies.serialize('novel_session', runtime.session, {
      httpOnly: true,
      sameSite: 'strict',
      secure: false,
      path: '/',
    });
    return new Response(null, {
      status: 303,
      headers: {
        location: '/',
        'set-cookie': cookie,
        'referrer-policy': 'no-referrer',
        'cache-control': 'no-store',
      },
    });
  }
  if (event.url.pathname.startsWith('/api/') && !validateRequest(event.request, runtime.session))
    return new Response(JSON.stringify({ error: 'SESSION: เปิดแอปจากตัวเปิด Novel Maker ก่อน' }), {
      status: 401,
      headers: { 'content-type': 'application/json' },
    });
  const response = await resolve(event);
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'no-referrer');
  response.headers.set('X-Frame-Options', 'DENY');
  if (event.url.pathname.startsWith('/api/')) response.headers.set('Cache-Control', 'no-store');
  return response;
};

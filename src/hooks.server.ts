import type { Handle } from '@sveltejs/kit/hooks';
import { runtime } from './lib/server/runtime';
import { consumeTicket, localHost, validateRequest } from './lib/server/auth/local';
import { accessConfig, createAccessVerifier, remoteOriginAllowed } from './lib/server/auth/access';

const access = accessConfig(process.env);
const verifyAccess = access && createAccessVerifier(access);

export const handle: Handle = async ({ event, resolve }) => {
  const { request, url } = event;
  if (access && verifyAccess && request.headers.get('host') === access.host) {
    const { pathname } = url;
    const workshopRoute =
      (request.method === 'GET' || request.method === 'HEAD') && pathname === '/';
    const commandRoute = request.method === 'POST' && pathname === '/api/command';
    if (
      (!workshopRoute && !commandRoute) ||
      !remoteOriginAllowed(request, access.origin) ||
      !(await verifyAccess(request.headers.get('cf-access-jwt-assertion')))
    ) {
      return new Response('Cloudflare Access authorization required', {
        status: 403,
        headers: { 'cache-control': 'private, no-store' },
      });
    }
    event.locals.remoteAccess = true;
  } else if (
    !localHost(request) ||
    request.headers.has('cf-ray') ||
    request.headers.has('cf-access-jwt-assertion')
  ) {
    return new Response('Local access only', { status: 403 });
  }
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
  if (
    event.url.pathname.startsWith('/api/') &&
    !event.locals.remoteAccess &&
    !validateRequest(event.request, runtime.session)
  )
    return new Response(JSON.stringify({ error: 'SESSION: เปิดแอปจากตัวเปิด Novel Maker ก่อน' }), {
      status: 401,
      headers: { 'content-type': 'application/json' },
    });
  const response = await resolve(event);
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'no-referrer');
  response.headers.set('X-Frame-Options', 'DENY');
  if (event.locals.remoteAccess) response.headers.set('Cache-Control', 'private, no-store');
  else if (event.url.pathname.startsWith('/api/'))
    response.headers.set('Cache-Control', 'no-store');
  return response;
};

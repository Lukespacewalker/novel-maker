import type { RequestHandler } from './$types';
import { services } from '../../../lib/server/services';
export const GET: RequestHandler = async ({ url }) => {
  try {
    const message = await (await services()).auth.callback(url);
    return new Response(message, {
      headers: {
        'content-type': 'text/plain; charset=utf-8',
        'cache-control': 'no-store',
        'referrer-policy': 'no-referrer',
      },
    });
  } catch (e) {
    return new Response(e instanceof Error ? e.message : 'เข้าสู่ระบบไม่สำเร็จ', {
      status: 400,
      headers: {
        'content-type': 'text/plain; charset=utf-8',
        'cache-control': 'no-store',
        'referrer-policy': 'no-referrer',
      },
    });
  }
};

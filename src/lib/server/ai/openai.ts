import type { OpenAIAuth } from '../auth/openai';
export async function models(auth: OpenAIAuth) {
  const token = await auth.accessToken();
  const r = await fetch('https://api.openai.com/v1/models', {
    headers: { authorization: 'Bearer ' + token },
    signal: AbortSignal.timeout(15000),
    redirect: 'error',
  });
  if (!r.ok) throw new Error('โหลดโมเดล OpenAI ไม่สำเร็จ (' + r.status + ')');
  const body = (await r.json()) as {
    models?: { slug: string; display_name: string; visibility: string }[];
  };
  if (!Array.isArray(body.models))
    throw new Error('OpenAI model catalog ไม่ตรงกับ ChatGPT subscription');
  return body.models
    .filter((m) => m.visibility === 'list')
    .map((m) => ({ id: m.slug, name: m.display_name }));
}
export async function consumeResponses(
  stream: ReadableStream<Uint8Array>,
  onText: (text: string) => Promise<void>,
) {
  const reader = stream.getReader(),
    decoder = new TextDecoder();
  let buffer = '',
    complete = false;
  const event = async (chunk: string) => {
    const data = chunk
      .split('\n')
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.slice(5).trimStart())
      .join('\n');
    if (!data || data === '[DONE]') return;
    const value = JSON.parse(data);
    if (value.type === 'response.output_text.delta' && typeof value.delta === 'string')
      await onText(value.delta);
    if (value.type === 'response.failed' || value.type === 'error')
      throw new Error(
        'OpenAI: ' +
          String(value.response?.error?.code ?? value.code ?? 'response_failed')
            .replace(/[^\w.-]/g, '')
            .slice(0, 120),
      );
    if (value.type === 'response.incomplete') throw new Error('INTERRUPTED: OpenAI ส่งคำตอบไม่ครบ');
    if (value.type === 'response.completed') complete = true;
  };
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
      if (buffer.length > 4_000_000) throw new Error('Stream event ใหญ่เกินไป');
      let end;
      while ((end = buffer.indexOf('\n\n')) >= 0) {
        const chunk = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        await event(chunk);
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) await event(buffer);
    if (!complete) throw new Error('INTERRUPTED: การเชื่อมต่อสิ้นสุดก่อนคำตอบครบ');
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
export async function generate(
  auth: OpenAIAuth,
  model: string,
  prompt: string,
  signal: AbortSignal,
  onText: (text: string) => Promise<void>,
) {
  const token = await auth.accessToken();
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: JSON.stringify({
      model,
      input: [{ role: 'user', content: prompt }],
      store: false,
      stream: true,
    }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(10 * 60 * 1000)]),
    redirect: 'error',
  });
  if (!response.ok)
    throw new Error('OpenAI ไม่รับคำขอ (' + response.status + ') กรุณาตรวจสิทธิ์และโควตา');
  if (!response.body) throw new Error('ไม่มี response stream');
  await consumeResponses(response.body, onText);
}

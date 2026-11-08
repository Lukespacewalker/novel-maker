export async function api<T = unknown>(
  action: string,
  values: Record<string, unknown> = {},
): Promise<T> {
  const response = await fetch('/api/command', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action, ...values }),
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error ?? 'ทำรายการไม่สำเร็จ');
  return body.result as T;
}
export const requestId = () => crypto.randomUUID();

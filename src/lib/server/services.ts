import { join } from 'node:path';
import { runtime, dataDir } from './runtime';
import { OpenAIAuth } from './auth/openai';
import { GrokProvider } from './ai/grok';
import { Runs } from './ai/runs';
import { models } from './ai/openai';
import type { ProviderStatus } from '../domain/types';
let singleton: Promise<{ auth: OpenAIAuth; grok: GrokProvider; runs: Runs }> | undefined;
export function services() {
  return (singleton ??= (async () => {
    const store = await runtime.store,
      auth = new OpenAIAuth(join(dataDir, 'auth')),
      grok = new GrokProvider(dataDir);
    return { auth, grok, runs: new Runs(store, auth) };
  })());
}
export async function providerStatuses() {
  const { auth, grok } = await services();
  let openai: ProviderStatus = {
    id: 'openai',
    label: 'OpenAI · ChatGPT',
    ready: false,
    message: 'เชื่อมต่อบัญชี ChatGPT เพื่อใช้สิทธิ์ subscription',
    models: [],
  };
  try {
    const catalog = await models(auth);
    openai = {
      ...openai,
      ready: catalog.length > 0,
      message: catalog.length
        ? 'เชื่อมต่อ ChatGPT แล้ว ใช้โควตาตามบัญชีของคุณ'
        : 'บัญชียังไม่มีโมเดลที่ใช้กับแอปนี้ได้',
      models: catalog,
    };
  } catch (e) {
    openai.message = (e as Error).message;
  }
  return [{ ...openai, ...(await auth.accounts()) }, grok.getStatus()];
}

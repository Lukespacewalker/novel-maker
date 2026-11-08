import { GrokProvider } from '../src/lib/server/ai/grok';
import { resolve } from 'node:path';
const result = await new GrokProvider(resolve('.local/probe')).probe();
console.log(JSON.stringify(result, null, 2));

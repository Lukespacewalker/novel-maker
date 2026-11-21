import { json } from '@sveltejs/kit';
import { claim, runtime } from '../../../lib/server/runtime';
import type { RequestHandler } from './$types';
import { services, providerStatuses } from '../../../lib/server/services';
import { buildContext } from '../../../lib/server/ai/context';
import { remoteActionAllowed } from '../../../lib/server/auth/access';
function text(body: Record<string, unknown>, name: string, max = 300) {
  const v = body[name];
  if (typeof v !== 'string' || v.length > max) throw new Error('ข้อมูลไม่ถูกต้อง: ' + name);
  return v;
}
export const POST: RequestHandler = async ({ request, url, locals }) => {
  try {
    if (!request.headers.get('content-type')?.startsWith('application/json'))
      return json({ error: 'JSON required' }, { status: 415 });
    const reader = request.body?.getReader();
    if (!reader) throw new Error('Missing body');
    let length = 0;
    const chunks: Uint8Array[] = [];
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > 18_000_000) {
        await reader.cancel();
        return json({ error: 'Request too large' }, { status: 413 });
      }
      chunks.push(value);
    }
    const bodyText = Buffer.concat(chunks).toString('utf8');
    const b = JSON.parse(bodyText) as Record<string, unknown>;
    const action = text(b, 'action');
    if (locals.remoteAccess && !remoteActionAllowed(action))
      return json(
        { error: 'การตั้งค่านี้ต้องเปิด Novel Maker จากเครื่อง Windows ที่เก็บต้นฉบับ' },
        { status: 403 },
      );
    const store = await runtime.store;
    const p = () => text(b, 'projectId'),
      d = () => text(b, 'documentId'),
      req = typeof b.requestId === 'string' ? text(b, 'requestId', 100) : undefined;
    const contextOptions = () => {
      const extra = b.extraDocs ?? [];
      if (
        !Array.isArray(extra) ||
        extra.length > 100 ||
        extra.some((v) => typeof v !== 'string' || v.length > 200)
      )
        throw new Error('Invalid context');
      return {
        projectId: p(),
        documentId: d(),
        beatId: text(b, 'beatId'),
        extraDocs: extra as string[],
        includePrevious: b.includePrevious === true,
      };
    };
    let result: unknown;
    switch (action) {
      case 'init':
        result = { roots: store.config.roots, projects: store.list() };
        break;
      case 'directories':
        result = await store.directories(typeof b.path === 'string' ? b.path : undefined);
        break;
      case 'addRoot':
        result = await store.addRoot(text(b, 'path', 2000));
        break;
      case 'create':
        result = await store.create(
          text(b, 'title'),
          text(b, 'folder'),
          text(b, 'root', 2000),
          typeof b.language === 'string' ? b.language : 'th',
        );
        break;
      case 'open':
        result = await store.open(text(b, 'path', 2000));
        break;
      case 'project':
        result = await store.project(p());
        break;
      case 'read':
        result = await store.read(p(), d());
        break;
      case 'claim':
        claim(p(), d(), text(b, 'tabId'), b.release === true);
        result = true;
        break;
      case 'save':
        claim(p(), d(), text(b, 'tabId'));
        result = await store.save(
          p(),
          d(),
          text(b, 'raw', 5_000_000),
          text(b, 'expectedHash'),
          typeof b.label === 'string' ? b.label : undefined,
          req,
        );
        break;
      case 'addChapter':
        result = await store.addChapter(p(), text(b, 'title'), req);
        break;
      case 'addEntity':
        if (b.kind !== 'character' && b.kind !== 'lore') throw new Error('Invalid entity kind');
        result = await store.addEntity(p(), b.kind, text(b, 'title'), req);
        break;
      case 'history':
        result = await store.history(p());
        break;
      case 'revision':
        result = await store.revision(p(), text(b, 'revisionId'));
        break;
      case 'references':
        result = await store.references(p(), [text(b, 'entityId')]);
        break;
      case 'setRefs':
        claim(p(), 'outline_' + d(), text(b, 'tabId'));
        result = await store.setRefs(p(), d(), text(b, 'beatId'), b.refs, text(b, 'expectedHash'));
        break;
      case 'structure': {
        claim(p(), d(), text(b, 'tabId'));
        claim(p(), 'outline_' + d(), text(b, 'tabId'));
        const kind = text(b, 'kind');
        if (!['split', 'merge', 'copy', 'up', 'down', 'addBeat', 'addScene'].includes(kind))
          throw new Error('คำสั่งไม่ถูกต้อง');
        result = await store.structure(
          p(),
          d(),
          text(b, 'expectedHash'),
          text(b, 'outlineHash'),
          {
            kind: kind as any,
            beatId: text(b, 'beatId'),
            newBeatId: '',
            newSceneId: '',
            offset: typeof b.offset === 'number' ? b.offset : undefined,
            title: typeof b.title === 'string' ? text(b, 'title') : undefined,
          },
          req,
        );
        break;
      }
      case 'updateChapter':
        claim(p(), d(), text(b, 'tabId'));
        result = await store.updateChapter(p(), d(), {
          title: typeof b.title === 'string' ? text(b, 'title') : undefined,
          status: b.status as any,
          direction: typeof b.direction === 'number' ? b.direction : undefined,
        });
        break;
      case 'importPreview':
        result = await store.importPreview(p(), text(b, 'title'), text(b, 'raw', 5_000_000));
        break;
      case 'importCommit':
        result = await store.importCommit(p(), text(b, 'previewId'));
        break;
      case 'restore': {
        const revision = await store.revision(p(), text(b, 'revisionId')),
          project = await store.project(p());
        for (const file of revision.files) {
          const doc = project.documents.find((d) => d.path === file.path);
          if (doc) claim(p(), doc.id, text(b, 'tabId'));
        }
        result = await store.restore(p(), text(b, 'revisionId'));
        break;
      }
      case 'state':
        result = await store.state(p(), b.value);
        break;
      case 'export':
        result = await store.export(
          p(),
          typeof b.documentId === 'string' ? b.documentId : undefined,
        );
        break;
      case 'trash':
        claim(p(), d(), text(b, 'tabId'));
        result = await store.trash(p(), d(), text(b, 'expectedHash'));
        break;
      case 'providers':
        result = await providerStatuses();
        break;
      case 'oauthStart':
        result = await (
          await services()
        ).auth.start(
          url.origin,
          typeof b.accountId === 'string' ? text(b, 'accountId') : undefined,
          b.newAccount === true,
        );
        break;
      case 'oauthSelect': {
        const s = await services();
        await s.runs.cancelAll();
        await s.auth.select(text(b, 'accountId'));
        result = true;
        break;
      }
      case 'oauthLogout': {
        const s = await services();
        await s.runs.cancelAll();
        result = await s.auth.logout();
        break;
      }
      case 'grokProbe':
        result = await (await services()).grok.probe();
        break;
      case 'previewContext':
        result = await buildContext(store, contextOptions());
        break;
      case 'runList':
        result = await (
          await services()
        ).runs.list(p(), typeof b.documentId === 'string' ? d() : undefined);
        break;
      case 'runGet':
        result = await (await services()).runs.get(p(), text(b, 'runId'));
        break;
      case 'runStart': {
        if (b.provider !== 'openai' && b.provider !== 'grok') throw new Error('Invalid provider');
        if (b.kind !== 'draft' && b.kind !== 'review') throw new Error('Invalid run type');
        result = await (
          await services()
        ).runs.start({
          ...contextOptions(),
          provider: b.provider,
          model: text(b, 'model'),
          kind: b.kind,
          instruction: text(b, 'instruction', 20000),
          contextHash: text(b, 'contextHash'),
        });
        break;
      }
      case 'runCancel':
        result = await (await services()).runs.cancel(p(), text(b, 'runId'));
        break;
      case 'runApply': {
        const runs = (await services()).runs,
          run = await runs.get(p(), text(b, 'runId'));
        claim(p(), run.documentId, text(b, 'tabId'));
        result = await runs.apply(p(), run.id);
        break;
      }
      default:
        return json({ error: 'Unknown command' }, { status: 400 });
    }
    return json({ result });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ทำรายการไม่สำเร็จ';
    return json(
      { error: message },
      { status: message.startsWith('CONFLICT') ? 409 : message.startsWith('LOCKED') ? 423 : 400 },
    );
  }
};

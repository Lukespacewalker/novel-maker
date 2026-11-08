import { test, expect } from 'bun:test';
import { mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { ProjectStore } from '../src/lib/server/projects/store';
import { OpenAIAuth } from '../src/lib/server/auth/openai';
import { Runs } from '../src/lib/server/ai/runs';
import { buildContext } from '../src/lib/server/ai/context';
import { parseChapter } from '../src/lib/codec/chapter';
import { id, json } from '../src/lib/server/documents/files';

async function fixture(
  fn: (store: ProjectStore, p: Awaited<ReturnType<ProjectStore['create']>>) => Promise<void>,
) {
  const base = await mkdtemp(join(tmpdir(), 'novel-independent-review-'));
  const store = new ProjectStore(join(base, 'app'), join(base, 'books'));
  try {
    await store.init();
    await fn(store, await store.create('Disposable review', 'story'));
  } finally {
    await store.close();
    if (
      !resolve(base).startsWith(resolve(tmpdir()) + sep) ||
      !base.includes('novel-independent-review-')
    )
      throw new Error('Unsafe cleanup');
    await rm(base, { recursive: true, force: true });
  }
}

test('logout clears locally retained access token even when refresh token is absent', async () => {
  const auth = new OpenAIAuth('unused');
  (auth as any).state = {
    hostId: 'review',
    active: 'client',
    accounts: [
      {
        clientId: 'client',
        subject: 'review',
        email: '',
        credentials: {
          access: 'fake-access',
          refresh: '',
          idToken: 'fake-id',
          expires: Date.now() + 3600000,
          scopes: ['chatgpt.tokens.use.direct'],
        },
      },
    ],
  };
  (auth as any).vault = { write: async () => {} };
  await auth.logout();
  expect((await auth.accounts()).accounts[0].signedIn).toBe(false);
  await expect(auth.accessToken()).rejects.toThrow();
});

test('refresh is single-flight and revoked refresh removes local credentials', async () => {
  const auth = new OpenAIAuth('unused');
  const account = {
    clientId: 'client',
    subject: 'review',
    email: '',
    credentials: {
      access: 'expired-fake',
      refresh: 'fake-refresh',
      idToken: 'fake-id',
      expires: 0,
      scopes: ['chatgpt.tokens.use.direct'],
    },
  };
  (auth as any).state = { hostId: 'review', active: 'client', accounts: [account] };
  (auth as any).vault = { write: async () => {} };
  let refreshes = 0;
  (auth as any).exchange = async () => {
    refreshes++;
    await Bun.sleep(25);
    return { access_token: 'renewed-fake', token_type: 'Bearer', expires_in: 3600 };
  };
  expect(await Promise.all(Array.from({ length: 5 }, () => auth.accessToken()))).toEqual(
    Array(5).fill('renewed-fake'),
  );
  expect(refreshes).toBe(1);
  account.credentials.expires = 0;
  (auth as any).exchange = async () => {
    throw new Error('SIGN_IN_REQUIRED: simulated revoked');
  };
  await expect(auth.accessToken()).rejects.toThrow('SIGN_IN_REQUIRED');
  expect((await auth.accounts()).accounts[0].signedIn).toBe(false);
});

test('ungranted plan scope fails closed before inference', async () => {
  const auth = new OpenAIAuth('unused');
  (auth as any).state = {
    hostId: 'review',
    active: 'client',
    accounts: [
      {
        clientId: 'client',
        subject: 'review',
        email: '',
        credentials: {
          access: 'fake-access',
          refresh: '',
          idToken: 'fake-id',
          expires: Date.now() + 3600000,
          scopes: ['openid'],
        },
      },
    ],
  };
  await expect(auth.accessToken()).rejects.toThrow('ChatGPT');
});

test('concurrent manifest updates never discard another successfully added chapter', async () => {
  await fixture(async (store, p) => {
    const projectId = p.manifest.projectId;
    const original = store.project.bind(store);
    let release!: () => void, observed!: () => void;
    const snapshotRead = new Promise<void>((r) => (observed = r));
    const hold = new Promise<void>((r) => (release = r));
    let first = true;
    store.project = async (pid) => {
      const result = await original(pid);
      if (first) {
        first = false;
        observed();
        await hold;
      }
      return result;
    };
    const a = store.addChapter(projectId, 'A', 'add-A');
    await snapshotRead;
    await store.addChapter(projectId, 'B', 'add-B');
    release();
    await expect(a).rejects.toThrow('CONFLICT');
    const titles = (await original(projectId)).manifest.chapters.map((c) => c.title);
    expect(titles).not.toContain('A');
    expect(titles).toContain('B');
  });
});

test('changed source context prevents silent AI acceptance without reconfirmation', async () => {
  await fixture(async (store, p) => {
    const projectId = p.manifest.projectId,
      documentId = p.manifest.chapters[0].chapterId;
    const doc = await store.read(projectId, documentId),
      beatId = parseChapter(doc.raw).beats[0].id;
    const context = await buildContext(store, {
      projectId,
      documentId,
      beatId,
      extraDocs: [],
      includePrevious: false,
    });
    const runId = id('run');
    await mkdir(join(p.path, '.novel/proposals'), { recursive: true });
    await writeFile(
      join(p.path, '.novel/proposals', runId + '.json'),
      json({
        id: runId,
        projectId,
        documentId,
        beatId,
        baseHash: doc.hash,
        baseBody: context.baseBody,
        instruction: 'review',
        provider: 'openai',
        model: 'fake',
        context: context.items,
        text: 'old facts generated prose',
        status: 'completed',
        accepted: false,
        created: new Date().toISOString(),
        kind: 'draft',
      }),
    );
    const plot = await store.read(projectId, 'plots');
    await store.save(
      projectId,
      'plots',
      plot.raw + '\nThe foundational plot fact changed.\n',
      plot.hash,
    );
    const runs = new Runs(store, {} as OpenAIAuth);
    await expect(runs.apply(projectId, runId)).rejects.toThrow();
  });
});

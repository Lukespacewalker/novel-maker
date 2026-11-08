import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { CredentialVault } from './vault';
import { equals } from './local';
const issuer = 'https://auth.openai.com',
  resource = 'https://api.openai.com/v1',
  tokenEndpoint = issuer + '/api/accounts/oauth/token';
const scopes = 'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct';
type Credentials = {
  access: string;
  refresh: string;
  idToken: string;
  expires: number;
  scopes: string[];
};
type Account = { clientId: string; subject: string; email: string; credentials?: Credentials };
type State = { hostId: string; active?: string; accounts: Account[]; incompleteClientId?: string };
type Attempt = {
  state: string;
  nonce: string;
  verifier: string;
  redirect: string;
  clientId?: string;
  subject?: string;
  expires: number;
};
type TokenResponse = {
  access_token: string;
  refresh_token?: string;
  id_token?: string;
  token_type: string;
  expires_in: number;
  scope?: string;
};
export async function validateIdentity(
  token: string,
  clientId: string,
  nonce: string | undefined,
  expectedSubject: string | undefined,
  key: JWTVerifyGetKey,
) {
  const { payload } = await jwtVerify(token, key, {
    issuer,
    audience: clientId,
    algorithms: ['RS256'],
    requiredClaims: ['exp', 'iat', 'sub'],
  });
  if (
    !payload.sub ||
    (nonce !== undefined && (typeof payload.nonce !== 'string' || !equals(payload.nonce, nonce))) ||
    (expectedSubject && payload.sub !== expectedSubject)
  )
    throw new Error('OAuth identity validation failed');
  return { subject: payload.sub, email: typeof payload.email === 'string' ? payload.email : '' };
}
export function callbackClient(attempt: Attempt, url: URL) {
  if (attempt.expires < Date.now() || !equals(attempt.state, url.searchParams.get('state') ?? ''))
    throw new Error('OAuth state ไม่ถูกต้องหรือหมดอายุ');
  if (url.searchParams.has('error')) throw new Error('ไม่ได้อนุญาตการเชื่อมต่อ กรุณาเริ่มใหม่');
  const supplied = url.searchParams.get('client_id');
  if (attempt.clientId && supplied && supplied !== attempt.clientId)
    throw new Error('OAuth client ID เปลี่ยน');
  const clientId = attempt.clientId ?? supplied;
  if (!clientId || clientId === 'dynamic_agent_client' || !/^[\w-]{1,200}$/.test(clientId))
    throw new Error('OAuth registration ยังไม่สมบูรณ์');
  return clientId;
}
export class OpenAIAuth {
  private vault: CredentialVault<State>;
  private state: State | undefined;
  private pending: Attempt | undefined;
  private queue = Promise.resolve();
  private keys: JWTVerifyGetKey | undefined;
  constructor(directory: string) {
    this.vault = new CredentialVault(directory);
  }
  private serial<T>(fn: () => Promise<T>) {
    const work = this.queue.then(fn);
    this.queue = work.then(
      () => {},
      () => {},
    );
    return work;
  }
  private async load() {
    if (!this.state) {
      this.state = (await this.vault.read()) ?? {
        hostId: 'urn:uuid:' + randomUUID(),
        accounts: [],
      };
      await this.vault.write(this.state);
    }
    return this.state;
  }
  private async metadata() {
    const response = await fetch(issuer + '/.well-known/openid-configuration', {
      signal: AbortSignal.timeout(15000),
      redirect: 'error',
    });
    if (!response.ok) throw new Error('โหลดข้อมูล OpenAI OAuth ไม่สำเร็จ');
    const m = (await response.json()) as {
      issuer: string;
      jwks_uri: string;
      revocation_endpoint: string;
    };
    if (
      m.issuer !== issuer ||
      new URL(m.jwks_uri).origin !== issuer ||
      new URL(m.revocation_endpoint).origin !== issuer
    )
      throw new Error('OpenAI metadata origin ไม่ถูกต้อง');
    return m;
  }
  private async key() {
    return (this.keys ??= createRemoteJWKSet(new URL((await this.metadata()).jwks_uri)));
  }
  private async exchange(form: URLSearchParams) {
    const r = await fetch(tokenEndpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: form,
      signal: AbortSignal.timeout(20000),
      redirect: 'error',
    });
    if (!r.ok) {
      const body = (await r.json().catch(() => ({}))) as { error?: string };
      throw new Error(
        body.error === 'invalid_grant'
          ? 'SIGN_IN_REQUIRED: กรุณาเชื่อมต่อ OpenAI ใหม่'
          : 'OpenAI token request ไม่สำเร็จ (' + r.status + ')',
      );
    }
    const token = (await r.json()) as TokenResponse;
    if (
      typeof token.access_token !== 'string' ||
      !token.access_token ||
      token.token_type.toLowerCase() !== 'bearer' ||
      !Number.isFinite(token.expires_in) ||
      token.expires_in <= 0
    )
      throw new Error('Token response ไม่ถูกต้อง');
    return token;
  }
  private credentials(token: TokenResponse, previous?: Credentials): Credentials {
    return {
      access: token.access_token,
      refresh: token.refresh_token ?? previous?.refresh ?? '',
      idToken: token.id_token ?? previous?.idToken ?? '',
      expires: Date.now() + token.expires_in * 1000,
      scopes: (token.scope ?? previous?.scopes.join(' ') ?? '').split(' ').filter(Boolean),
    };
  }
  start(origin: string, accountId?: string, newAccount = false) {
    return this.serial(async () => {
      if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin))
        throw new Error('Loopback redirect required');
      const state = await this.load(),
        account = newAccount
          ? undefined
          : state.accounts.find((a) => a.clientId === (accountId ?? state.active));
      const attempt: Attempt = {
        state: randomBytes(32).toString('base64url'),
        nonce: randomBytes(32).toString('base64url'),
        verifier: randomBytes(48).toString('base64url'),
        redirect: origin + '/auth/callback',
        clientId: account?.clientId ?? (newAccount ? undefined : state.incompleteClientId),
        subject: account?.subject,
        expires: Date.now() + 10 * 60 * 1000,
      };
      this.pending = attempt;
      const url = new URL(issuer + '/api/accounts/authorize');
      const params = {
        client_id: attempt.clientId ?? 'dynamic_agent_client',
        ext_agent_host_id: state.hostId,
        response_type: 'code',
        redirect_uri: attempt.redirect,
        scope: scopes,
        resource,
        state: attempt.state,
        nonce: attempt.nonce,
        code_challenge_method: 'S256',
        code_challenge: createHash('sha256').update(attempt.verifier).digest('base64url'),
      };
      for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
      if (!attempt.clientId) url.searchParams.set('agent_name_hint', 'Novel Maker');
      if (account?.email) url.searchParams.set('login_hint', account.email);
      return { url: url.href };
    });
  }
  callback(url: URL) {
    return this.serial(async () => {
      const attempt = this.pending;
      if (!attempt) throw new Error('ไม่มีการเข้าสู่ระบบที่รออยู่');
      if (!equals(attempt.state, url.searchParams.get('state') ?? ''))
        throw new Error('OAuth state ไม่ถูกต้อง');
      this.pending = undefined;
      const clientId = callbackClient(attempt, url),
        code = url.searchParams.get('code');
      if (!code || code.length > 20000) throw new Error('ไม่มี authorization code');
      const state = await this.load();
      if (!attempt.clientId) {
        state.incompleteClientId = clientId;
        await this.vault.write(state);
      }
      const token = await this.exchange(
        new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: clientId,
          code,
          code_verifier: attempt.verifier,
          redirect_uri: attempt.redirect,
          resource,
        }),
      );
      if (!token.id_token) throw new Error('ไม่มี ID token');
      const identity = await validateIdentity(
        token.id_token,
        clientId,
        attempt.nonce,
        attempt.subject,
        await this.key(),
      );
      const account: Account = { clientId, ...identity, credentials: this.credentials(token) };
      state.accounts = state.accounts.filter((a) => a.clientId !== clientId);
      state.accounts.push(account);
      state.active = clientId;
      delete state.incompleteClientId;
      await this.vault.write(state);
      return account.credentials!.scopes.includes('chatgpt.tokens.use.direct')
        ? 'เชื่อมต่อแล้ว กลับไปที่ Novel Maker และตรวจสถานะได้เลย'
        : 'เข้าสู่ระบบแล้ว แต่ยังไม่ได้อนุญาตใช้ ChatGPT plan กรุณาเชื่อมต่อใหม่';
    });
  }
  accessToken() {
    return this.serial(async () => {
      const state = await this.load(),
        account = state.accounts.find((a) => a.clientId === state.active);
      if (!account?.credentials) throw new Error('ยังไม่เชื่อมต่อ OpenAI');
      let c = account.credentials;
      if (c.expires < Date.now() + 60000) {
        if (!c.refresh) throw new Error('SIGN_IN_REQUIRED: กรุณาเชื่อมต่อ OpenAI ใหม่');
        try {
          const token = await this.exchange(
            new URLSearchParams({
              grant_type: 'refresh_token',
              client_id: account.clientId,
              refresh_token: c.refresh,
              resource,
            }),
          );
          if (token.id_token)
            await validateIdentity(
              token.id_token,
              account.clientId,
              undefined,
              account.subject,
              await this.key(),
            );
          account.credentials = this.credentials(token, c);
          await this.vault.write(state);
          c = account.credentials;
        } catch (e) {
          if ((e as Error).message.startsWith('SIGN_IN_REQUIRED')) {
            delete account.credentials;
            await this.vault.write(state);
          }
          throw e;
        }
      }
      if (!c.scopes.includes('chatgpt.tokens.use.direct'))
        throw new Error('ยังไม่ได้อนุญาตใช้ ChatGPT plan');
      return c.access;
    });
  }
  async accounts() {
    const state = await this.load();
    return {
      activeAccount: state.active,
      accounts: state.accounts.map((a) => ({
        id: a.clientId,
        label: (a.email || 'ChatGPT') + ' · ' + a.clientId.slice(-6),
        signedIn: !!a.credentials,
      })),
    };
  }
  select(clientId: string) {
    return this.serial(async () => {
      const state = await this.load();
      if (!state.accounts.some((a) => a.clientId === clientId)) throw new Error('ไม่พบบัญชี');
      state.active = clientId;
      await this.vault.write(state);
    });
  }
  logout() {
    return this.serial(async () => {
      const state = await this.load(),
        account = state.accounts.find((a) => a.clientId === state.active);
      this.pending = undefined;
      let revoked = !account?.credentials?.refresh;
      if (account?.credentials?.refresh) {
        try {
          const endpoint = (await this.metadata()).revocation_endpoint;
          for (let i = 0; i < 2; i++) {
            const response = await fetch(endpoint, {
              method: 'POST',
              headers: { 'content-type': 'application/x-www-form-urlencoded' },
              body: new URLSearchParams({
                token: account.credentials.refresh,
                token_type_hint: 'refresh_token',
                client_id: account.clientId,
              }),
              signal: AbortSignal.timeout(10000),
              redirect: 'error',
            });
            if (response.ok) {
              revoked = true;
              break;
            }
            if (response.status < 500) break;
            await new Promise((r) => setTimeout(r, 500));
          }
        } catch {
          /* Clear locally even when remote revocation cannot be confirmed. */
        }
      }
      if (account) {
        delete account.credentials;
        await this.vault.write(state);
      }
      return {
        message: revoked
          ? 'ออกจากระบบแล้ว'
          : 'ออกจากระบบบนเครื่องแล้ว แต่ยืนยันการเพิกถอนจาก OpenAI ไม่ได้ จัดการได้ใน ChatGPT Settings → Apps',
      };
    });
  }
}

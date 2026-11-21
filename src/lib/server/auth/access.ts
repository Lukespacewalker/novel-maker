import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';

export function accessConfig(env: Record<string, string | undefined>) {
  const {
    NOVEL_ACCESS_ORIGIN: origin,
    NOVEL_ACCESS_TEAM: team,
    NOVEL_ACCESS_AUDIENCE: audience,
    NOVEL_ACCESS_EMAIL: email,
  } = env;
  if (![origin, team, audience, email].some((value) => value !== undefined)) return null;

  const url = URL.canParse(origin ?? '') ? new URL(origin!) : null;
  const dnsName = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;
  if (
    url?.protocol !== 'https:' ||
    url.origin !== origin ||
    !dnsName.test(url.hostname) ||
    url.port ||
    !team ||
    !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(team) ||
    !audience ||
    !/^[a-f0-9]{64}$/.test(audience) ||
    !email ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    throw new Error('Set all four NOVEL_ACCESS_* settings to enable Cloudflare Access');
  }
  return {
    origin,
    host: url.host,
    issuer: `https://${team}.cloudflareaccess.com`,
    audience,
    email: email.toLowerCase(),
  };
}

type AccessConfig = NonNullable<ReturnType<typeof accessConfig>>;

export function createAccessVerifier(config: AccessConfig, key?: JWTVerifyGetKey) {
  const getKey =
    key ??
    createRemoteJWKSet(new URL('/cdn-cgi/access/certs', config.issuer), { timeoutDuration: 4000 });
  return async (token: string | null) => {
    if (!token || token.length > 8192) return false;
    try {
      const { payload } = await jwtVerify(token, getKey, {
        issuer: config.issuer,
        audience: config.audience,
        algorithms: ['RS256'],
        requiredClaims: ['exp', 'iat', 'sub', 'email', 'type'],
      });
      return (
        payload.type === 'app' &&
        !!payload.sub &&
        typeof payload.email === 'string' &&
        payload.email.toLowerCase() === config.email
      );
    } catch {
      return false;
    }
  };
}

export function remoteOriginAllowed(request: Request, origin: string) {
  const header = request.headers.get('origin');
  if (request.method === 'GET' || request.method === 'HEAD')
    return header === null || header === origin;
  return header === origin && request.headers.get('sec-fetch-site') !== 'cross-site';
}

const workspaceActions = new Set([
  'init',
  'directories',
  'create',
  'open',
  'project',
  'read',
  'claim',
  'save',
  'addChapter',
  'addEntity',
  'history',
  'revision',
  'references',
  'setRefs',
  'structure',
  'updateChapter',
  'importPreview',
  'importCommit',
  'restore',
  'state',
  'export',
  'trash',
  'providers',
  'previewContext',
  'runList',
  'runGet',
  'runStart',
  'runCancel',
  'runApply',
]);

export function remoteActionAllowed(action: string) {
  return workspaceActions.has(action);
}

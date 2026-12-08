import { createRemoteJWKSet, customFetch, jwtVerify, type JWTVerifyGetKey } from 'jose';
import type { AccessVars } from './env';

export interface AccessIdentity {
  sub: string;
  email: string | null;
}

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/;

export const LOCAL_DEV_SUBJECT = 'layerhouse:local-dev';

export function isLocalRequest(request: Request): boolean {
  return LOCAL_HOST.test(new URL(request.url).hostname);
}

const jwksCache = new WeakMap<typeof fetch, Map<string, JWTVerifyGetKey>>();

export function accessIssuer(teamDomain: string): string {
  return `https://${teamDomain.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
}

function jwksFor(issuer: string, fetchFn: typeof fetch): JWTVerifyGetKey {
  let byIssuer = jwksCache.get(fetchFn);
  if (!byIssuer) {
    byIssuer = new Map();
    jwksCache.set(fetchFn, byIssuer);
  }
  let jwks = byIssuer.get(issuer);
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`), {
      [customFetch]: (url, init) => fetchFn(url, init),
    });
    byIssuer.set(issuer, jwks);
  }
  return jwks;
}

export async function verifyAccessJwt(
  token: string,
  options: { teamDomain: string; audience: string; fetchFn: typeof fetch }
): Promise<AccessIdentity> {
  const issuer = accessIssuer(options.teamDomain);
  const { payload } = await jwtVerify(token, jwksFor(issuer, options.fetchFn), {
    issuer,
    audience: options.audience,
    algorithms: ['RS256'],
    requiredClaims: ['exp', 'sub'],
  });
  if (typeof payload.sub !== 'string' || !payload.sub) {
    throw new Error('Access token has no user subject');
  }
  return { sub: payload.sub, email: typeof payload.email === 'string' ? payload.email : null };
}

export async function resolveIdentity(
  request: Request,
  env: AccessVars,
  fetchFn: typeof fetch
): Promise<AccessIdentity | null> {
  const token = request.headers.get('cf-access-jwt-assertion');
  const teamDomain = env.ACCESS_TEAM_DOMAIN?.trim();
  const audience = env.ACCESS_AUD?.trim();
  if (token && teamDomain && audience) {
    try {
      const identity = await verifyAccessJwt(token, { teamDomain, audience, fetchFn });
      return env.ACCESS_ALLOWED_EMAIL && identity.email?.toLowerCase() !== env.ACCESS_ALLOWED_EMAIL.toLowerCase()
        ? null
        : identity;
    } catch {
      return null;
    }
  }
  const devUser = env.ACCESS_DEV_USER?.trim();
  if (!token && devUser && isLocalRequest(request)) {
    return { sub: LOCAL_DEV_SUBJECT, email: devUser };
  }
  return null;
}

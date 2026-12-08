import type { Hono } from 'hono';
import type { AccountStatus } from '../shared/types';
import type { WorkerEnv } from './env';
import { isLocalRequest, LOCAL_DEV_SUBJECT, resolveIdentity } from './identity';

export const ACCOUNT_PATH = '/api/me';
export const SIGN_IN_PATH = '/api/me/sign-in';

export function registerAccountRoutes(app: Hono<{ Bindings: WorkerEnv }>, fetchFn: typeof fetch) {
  app.get(ACCOUNT_PATH, async (c) => {
    const identity = await resolveIdentity(c.req.raw, c.env, fetchFn);
    const status: AccountStatus = {
      signedIn: Boolean(identity),
      email: identity?.email ?? null,
      via: identity ? (identity.sub === LOCAL_DEV_SUBJECT ? 'local-dev' : 'access') : null,
      localHost: isLocalRequest(c.req.raw),
      signInAvailable: Boolean(c.env.ACCESS_TEAM_DOMAIN?.trim() && c.env.ACCESS_AUD?.trim()),
    };
    c.header('Cache-Control', 'no-store');
    return c.json(status);
  });

  app.get(SIGN_IN_PATH, (c) => {
    c.header('Cache-Control', 'no-store');
    return c.redirect('/', 302);
  });
}

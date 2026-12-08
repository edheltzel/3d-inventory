import type { Context, Hono } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { z } from 'zod';
import type { VisionCredentialProvider, VisionSettings } from '../shared/types';
import {
  VisionCredentialStore,
  credentialAad,
  importCredentialKek,
  openSecret,
  summarizeCredential,
  type StoredVisionCredential,
} from './credentials';
import type { WorkerEnv } from './env';
import { resolveIdentity, type AccessIdentity } from './identity';
import { encodeBytesToBase64 } from './photos';
import {
  DEFAULT_ANTHROPIC_VISION_MODEL,
  DEFAULT_OPENAI_VISION_MODEL,
  getVisionConfigStatus,
  serverVisionCredential,
  type VisionCredential,
} from './vision';

type WorkerApp = Hono<{ Bindings: WorkerEnv }>;
type WorkerContext = Context<{ Bindings: WorkerEnv }>;

export const OPENROUTER_START_PATH = '/api/me/vision-credential/openrouter/start';
export const OPENROUTER_CALLBACK_PATH = '/api/me/vision-credential/openrouter/callback';
const OPENROUTER_AUTH_URL = 'https://openrouter.ai/auth';
const OPENROUTER_KEYS_URL = 'https://openrouter.ai/api/v1/auth/keys';
const OPENROUTER_KEY_INFO_URL = 'https://openrouter.ai/api/v1/key';
const XAI_KEY_INFO_URL = 'https://api.x.ai/v1/api-key';
const VALIDATION_PROMPT = [{ role: 'user', content: 'Reply with OK.' }];
const OAUTH_STATE_TTL_SECONDS = 600;
const OAUTH_COOKIE = 'layerhouse_vision_oauth';
const OAUTH_COOKIE_OPTIONS = { httpOnly: true, sameSite: 'Lax', path: OPENROUTER_CALLBACK_PATH } as const;
const OAUTH_STATE_PATTERN = /^[a-zA-Z0-9_-]{43}$/;

function oauthCookieName(state: string): string {
  return `${OAUTH_COOKIE}_${state}`;
}

const byokSchema = z.object({
  provider: z.enum(['openai', 'anthropic', 'openrouter', 'xai']),
  apiKey: z.string().trim().min(8, 'Paste the whole API key.').max(400),
});

const providerSchema = z.enum(['openai', 'anthropic', 'openrouter', 'xai']);

const PROVIDER_NAMES: Record<VisionCredentialProvider, string> = {
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  openrouter: 'OpenRouter',
  xai: 'xAI',
};

export interface UserVisionContext {
  identity: AccessIdentity | null;
  kek: CryptoKey | null;
  store: VisionCredentialStore;
  active: StoredVisionCredential | null;
  serverVisionAllowed: boolean;
}

const ANONYMOUS_VISION_REQUESTER = 'layerhouse:anonymous';

async function loadKek(env: WorkerEnv): Promise<CryptoKey | null> {
  if (!env.CREDENTIALS_KEK?.trim()) return null;
  try {
    return await importCredentialKek(env.CREDENTIALS_KEK);
  } catch {
    return null;
  }
}

async function loadVisionStorage(c: WorkerContext, fetchFn: typeof fetch): Promise<Omit<UserVisionContext, 'active'>> {
  const identity = await resolveIdentity(c.req.raw, c.env, fetchFn);
  const kek = await loadKek(c.env);
  const store = new VisionCredentialStore(c.env.DB);
  const serverVisionAllowed = Boolean(identity) || c.env.SERVER_VISION_WITHOUT_ACCESS?.trim().toLowerCase() === 'true';
  return { identity, kek, store, serverVisionAllowed };
}

export function visionRequester(context: UserVisionContext): string | null {
  if (context.identity) return context.identity.sub;
  return context.serverVisionAllowed ? ANONYMOUS_VISION_REQUESTER : null;
}

export async function loadUserVisionContext(c: WorkerContext, fetchFn: typeof fetch): Promise<UserVisionContext> {
  const context = await loadVisionStorage(c, fetchFn);
  const active = context.identity ? await context.store.active(context.identity.sub) : null;
  return { ...context, active };
}

export async function configStatusFor(env: WorkerEnv, context: UserVisionContext) {
  if (!context.active) return getVisionConfigStatus(context.serverVisionAllowed ? env : {});
  const credential = await unlockUserCredential(context);
  return credential
    ? getVisionConfigStatus(env, credential.provider)
    : { ...getVisionConfigStatus(), savedVisionKeyUnreadable: true };
}

export async function recordCredentialUse(context: UserVisionContext, notice: string | null): Promise<void> {
  const { identity, active, store } = context;
  if (!identity || !active) return;
  try {
    await store.recordUse(identity.sub, active, notice);
  } catch {
    console.warn('Could not record vision credential usage');
  }
}

export async function unlockUserCredential(context: UserVisionContext): Promise<VisionCredential | null> {
  const { identity, kek, active } = context;
  if (!identity || !kek || !active) return null;
  try {
    const apiKey = await openSecret(kek, active.sealed, credentialAad(identity.sub, active.provider));
    return { provider: active.provider, apiKey, model: active.model, source: 'user' };
  } catch {
    return null;
  }
}

function base64Url(bytes: Uint8Array): string {
  return encodeBytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomToken(): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(32)));
}

async function pkceChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64Url(new Uint8Array(digest));
}

type PastedKeyProvider = z.infer<typeof byokSchema>['provider'];

const VALIDATION_TIMEOUT_MS = 10_000;

function validationRequest(provider: PastedKeyProvider, apiKey: string, fetchFn: typeof fetch): Promise<Response> {
  const base = { redirect: 'manual', signal: AbortSignal.timeout(VALIDATION_TIMEOUT_MS) } as const;
  switch (provider) {
    case 'openai':
      return fetchFn('https://api.openai.com/v1/chat/completions', {
        ...base,
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model: DEFAULT_OPENAI_VISION_MODEL, max_tokens: 1, messages: VALIDATION_PROMPT }),
      });
    case 'anthropic':
      return fetchFn('https://api.anthropic.com/v1/messages', {
        ...base,
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: DEFAULT_ANTHROPIC_VISION_MODEL, max_tokens: 1, messages: VALIDATION_PROMPT }),
      });
    case 'openrouter':
      return fetchFn(OPENROUTER_KEY_INFO_URL, { ...base, method: 'GET', headers: { Authorization: `Bearer ${apiKey}` } });
    case 'xai':
      return fetchFn(XAI_KEY_INFO_URL, { ...base, method: 'GET', headers: { Authorization: `Bearer ${apiKey}` } });
  }
}

async function keyBlocked(provider: PastedKeyProvider, response: Response): Promise<boolean> {
  if (provider !== 'xai') return false;
  const info = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  return !info || info.api_key_blocked === true || info.api_key_disabled === true || info.team_blocked === true;
}

async function validateProviderKey(
  provider: PastedKeyProvider,
  apiKey: string,
  fetchFn: typeof fetch
): Promise<{ ok: true } | { ok: false; status: 400 | 502; error: string }> {
  const name = PROVIDER_NAMES[provider];
  let response: Response;
  try {
    response = await validationRequest(provider, apiKey, fetchFn);
  } catch {
    return { ok: false, status: 502, error: `Could not reach ${name} to check the key. Try again.` };
  }
  const refused = response.status === 401 || response.status === 403 || (provider === 'xai' && response.status === 400);
  if (refused) {
    return { ok: false, status: 400, error: `${name} did not accept that key.` };
  }
  if (!response.ok) {
    return { ok: false, status: 502, error: `${name} could not check the key right now (status ${response.status}).` };
  }
  if (await keyBlocked(provider, response)) {
    return { ok: false, status: 400, error: `${name} says that key is blocked or disabled.` };
  }
  return { ok: true };
}

function settingsRedirect(c: WorkerContext, outcome: 'connected' | 'expired' | 'denied' | 'failed') {
  return c.redirect(`/?vision=${outcome}`, 302);
}

export function registerVisionCredentialRoutes(app: WorkerApp, fetchFn: typeof fetch) {
  app.use('/api/me/*', async (c, next) => {
    await next();
    c.header('Cache-Control', 'no-store');
    c.header('Referrer-Policy', 'no-referrer');
  });

  app.get('/api/me/vision-credential', async (c) => {
    const context = await loadVisionStorage(c, fetchFn);
    const credentials = context.identity ? await context.store.list(context.identity.sub) : [];
    const active = credentials.find((credential) => credential.enabled) ?? null;
    const { visionSource } = await configStatusFor(c.env, { ...context, active });
    const settings: VisionSettings = {
      signedIn: Boolean(context.identity),
      email: context.identity?.email ?? null,
      storageReady: Boolean(context.kek),
      serverConfigured: context.serverVisionAllowed && Boolean(serverVisionCredential(c.env)),
      visionSource,
      credentials: credentials.map((credential) =>
        summarizeCredential(credential, visionSource === 'user' && credential.provider === active?.provider)
      ),
    };
    return c.json(settings);
  });

  app.put('/api/me/vision-credential', async (c) => {
    const context = await loadUserVisionContext(c, fetchFn);
    if (!context.identity) return c.json({ error: 'Sign in through Cloudflare Access first.' }, 401);
    if (!context.kek) return c.json({ error: 'Key storage is not set up on this server.' }, 503);

    const parsed = byokSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: 'Choose a provider and enter a valid API key.' }, 400);
    }
    const { provider, apiKey } = parsed.data;
    const check = await validateProviderKey(provider, apiKey, fetchFn);
    if (!check.ok) return c.json({ error: check.error }, check.status);

    const saved = await context.store.save({
      userSub: context.identity.sub,
      userEmail: context.identity.email,
      provider,
      source: 'byok',
      model: null,
      apiKey,
      kek: context.kek,
    });
    return c.json({ provider: saved.provider, keyHint: saved.keyHint });
  });

  app.delete('/api/me/vision-credential/:provider', async (c) => {
    const identity = await resolveIdentity(c.req.raw, c.env, fetchFn);
    if (!identity) return c.json({ error: 'Sign in through Cloudflare Access first.' }, 401);
    const provider = providerSchema.safeParse(c.req.param('provider'));
    if (!provider.success) return c.json({ error: 'Unknown provider' }, 400);
    const removed = await new VisionCredentialStore(c.env.DB).remove(identity.sub, provider.data);
    if (!removed) return c.json({ error: 'No saved key for that provider' }, 404);
    return c.json({ deleted: provider.data });
  });

  app.get(OPENROUTER_START_PATH, async (c) => {
    let context: UserVisionContext;
    try {
      context = await loadUserVisionContext(c, fetchFn);
    } catch {
      return settingsRedirect(c, 'failed');
    }
    if (!context.identity || !context.kek) return settingsRedirect(c, 'failed');

    const state = randomToken();
    const verifier = randomToken();
    try {
      await context.store.beginOAuth(state, context.identity.sub, verifier, OAUTH_STATE_TTL_SECONDS, context.kek);
    } catch {
      return settingsRedirect(c, 'failed');
    }

    const authUrl = new URL(OPENROUTER_AUTH_URL);
    authUrl.searchParams.set('callback_url', new URL(OPENROUTER_CALLBACK_PATH, c.req.url).toString());
    authUrl.searchParams.set('code_challenge', await pkceChallenge(verifier));
    authUrl.searchParams.set('code_challenge_method', 'S256');
    authUrl.searchParams.set('state', state);
    authUrl.searchParams.set('key_label', 'Layerhouse photo AI');
    authUrl.searchParams.set('limit', '5');
    setCookie(c, oauthCookieName(state), state, {
      ...OAUTH_COOKIE_OPTIONS,
      secure: new URL(c.req.url).protocol === 'https:',
      maxAge: OAUTH_STATE_TTL_SECONDS,
    });
    return c.redirect(authUrl.toString(), 302);
  });

  app.get(OPENROUTER_CALLBACK_PATH, async (c) => {
    const state = c.req.query('state');
    const code = c.req.query('code');
    if (!state || !code) return settingsRedirect(c, 'denied');
    if (!OAUTH_STATE_PATTERN.test(state) || getCookie(c, oauthCookieName(state)) !== state) {
      return settingsRedirect(c, 'expired');
    }

    let context: UserVisionContext;
    let verifier: string | null;
    try {
      const owner = await new VisionCredentialStore(c.env.DB).oauthOwner(state);
      if (!owner) return settingsRedirect(c, 'expired');
      context = await loadUserVisionContext(c, fetchFn);
      if (!context.identity || context.identity.sub !== owner || !context.kek) {
        return settingsRedirect(c, 'failed');
      }
      verifier = await context.store.claimOAuth(state, owner, context.kek);
    } catch {
      return settingsRedirect(c, 'failed');
    }
    if (!verifier) return settingsRedirect(c, 'expired');
    deleteCookie(c, oauthCookieName(state), OAUTH_COOKIE_OPTIONS);

    let apiKey: unknown;
    try {
      const response = await fetchFn(OPENROUTER_KEYS_URL, {
        method: 'POST',
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: 'S256' }),
      });
      if (!response.ok) return settingsRedirect(c, 'failed');
      apiKey = ((await response.json()) as { key?: unknown }).key;
    } catch {
      return settingsRedirect(c, 'failed');
    }
    if (typeof apiKey !== 'string' || !apiKey.trim()) return settingsRedirect(c, 'failed');

    try {
      await context.store.save({
        userSub: context.identity.sub,
        userEmail: context.identity.email,
        provider: 'openrouter',
        source: 'openrouter_oauth',
        model: null,
        apiKey: apiKey.trim(),
        kek: context.kek,
      });
    } catch {
      return settingsRedirect(c, 'failed');
    }
    return settingsRedirect(c, 'connected');
  });
}

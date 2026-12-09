import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { createWorkerApp } from '../worker/app';
import { credentialAad, importCredentialKek, openSecret, sealSecret } from '../worker/credentials';
import { OPENROUTER_CALLBACK_PATH, OPENROUTER_START_PATH } from '../worker/visionRoutes';
import { createTestWorkerEnv } from './helpers/cfBindings';

const AUD = 'layerhouse-app-test-audience';
const TEAM = 'layerhouse-test.cloudflareaccess.com';
const HOST = 'https://layerhouse.test';
const EMAIL = 'ed@rainyday.media';
const KEK = btoa('a'.repeat(32));
const PATH = '/api/me/vision-credential';
const USER_KEY = 'sk-test-user-1234';
const ROUTER_KEY = 'sk-or-test-4567';
const PHOTO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';

let signingKeys: Awaited<ReturnType<typeof generateKeyPair>>;
let jwks: { keys: Awaited<ReturnType<typeof exportJWK>>[] };
let alice: string;
let bob: string;
const closeEnvs: Array<() => void> = [];

function token(sub: string, claims?: { aud?: string; email?: string; exp?: string | number }, privateKey = signingKeys.privateKey) {
  return new SignJWT({ email: claims?.email ?? EMAIL }).setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
    .setIssuer(`https://${TEAM}`).setAudience(claims?.aud ?? AUD).setSubject(sub)
    .setExpirationTime(claims?.exp ?? '5m').sign(privateKey);
}

beforeAll(async () => {
  signingKeys = await generateKeyPair('RS256');
  jwks = { keys: [{ ...await exportJWK(signingKeys.publicKey), kid: 'test-key', alg: 'RS256', use: 'sig' }] };
  [alice, bob] = await Promise.all([token('alice'), token('bob')]);
});

afterAll(() => { for (const close of closeEnvs) close(); });

function fixture({ redirectValidation = false } = {}) {
  const { env, close } = createTestWorkerEnv({
    ACCESS_AUD: AUD,
    ACCESS_TEAM_DOMAIN: TEAM,
    ACCESS_ALLOWED_EMAIL: EMAIL,
    CREDENTIALS_KEK: KEK,
    OPENAI_API_KEY: 'server-token',
    OPENAI_BASE_URL: 'https://server-gateway.test/v1',
  });
  closeEnvs.push(close);
  const providerRequests: Array<{ url: string; key: string | null }> = [];

  let rejectVision = false;
  const exchange = vi.fn(async (_init: RequestInit | undefined) => Response.json({ key: ROUTER_KEY }));
  const validationRedirectModes: Array<RequestInit['redirect']> = [];
  const analysisRedirectModes: Array<RequestInit['redirect']> = [];
  const fetchFn: typeof fetch = async (input, init) => {
    const url = String(input);
    if (url === `https://${TEAM}/cdn-cgi/access/certs`) return Response.json(jwks);
    if (url === 'https://openrouter.ai/api/v1/auth/keys') return exchange(init);
    const headers = new Headers(init?.headers);
    const key = headers.get('authorization') ?? headers.get('x-api-key');
    providerRequests.push({ url, key });
    if (url.includes('/models')) return new Response(null, { status: key?.includes('chat-only') ? 403 : 200 });
    const body = JSON.parse(String(init?.body ?? '{}')) as { max_tokens?: number };
    if (url === 'https://openrouter.ai/api/v1/key' || url === 'https://api.x.ai/v1/api-key') {
      validationRedirectModes.push(init?.redirect);
      if (redirectValidation) return Response.redirect('https://redirected-provider.test/v1', 307);
      if (key?.includes('rejected')) return new Response(USER_KEY, { status: url.includes('x.ai') ? 400 : 401 });
      return Response.json(url.includes('x.ai') ? { api_key_blocked: false, api_key_disabled: key?.includes('disabled') ?? false, team_blocked: false } : { data: {} });
    }
    if (body.max_tokens === 1) {
      validationRedirectModes.push(init?.redirect);
      if (redirectValidation) return Response.redirect('https://redirected-provider.test/v1', 307);
      if (key?.includes('rejected') || key?.includes('models-only')) return new Response(USER_KEY, { status: 401 });
    } else {
      analysisRedirectModes.push(init?.redirect);
    }
    if (rejectVision) throw Error(`Untrusted provider error for ${USER_KEY}`);
    const content = JSON.stringify({ brand: 'Polymaker', material: 'PLA' });
    if (url === 'https://api.x.ai/v1/responses') {
      return Response.json({ output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text: content }] }] });
    }
    return url.includes('anthropic.com')
      ? Response.json({ content: [{ type: 'text', text: content }] })
      : Response.json({ choices: [{ message: { content } }] });
  };
  const app = createWorkerApp({ fetchFn });
  function request(path: string, assertion: string | null = alice, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    if (assertion) headers.set('Cf-Access-Jwt-Assertion', assertion);
    return app.request(HOST + path, { ...init, headers }, env);
  }
  function save(assertion: string | null = alice, { provider = 'openai', apiKey = USER_KEY } = {}) {
    return request(PATH, assertion, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider, apiKey }) });
  }
  function photo(assertion: string | null = alice) {
    return request('/api/vision/analyze-filament', assertion, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ imageDataUrl: PHOTO }) });
  }
  return { env, app, request, save, photo, providerRequests, validationRedirectModes, analysisRedirectModes, exchange, breakVision: () => { rejectVision = true; } };
}

describe('vision credentials', () => {
  it('opens a sealed key only with the original user and provider AAD', async () => {
    const kek = await importCredentialKek(KEK);
    const aad = credentialAad('alice', 'openai');
    const sealed = await sealSecret(kek, USER_KEY, aad);
    expect(sealed.ciphertext).not.toContain(USER_KEY);
    expect((await sealSecret(kek, USER_KEY, aad)).iv).not.toBe(sealed.iv);
    await expect(openSecret(kek, sealed, aad)).resolves.toBe(USER_KEY);
    await expect(openSecret(kek, sealed, credentialAad('bob', 'openai'))).rejects.toThrow();
    await expect(openSecret(kek, sealed, credentialAad('alice', 'anthropic'))).rejects.toThrow();
  });

  it('requires a verified Access subject and rejects forged, expired, wrong AUD and wrong email assertions', async () => {
    const f = fixture();
    const otherSigner = await generateKeyPair('RS256');
    for (const bad of [
      await token('alice', { aud: 'different-app' }),
      await token('alice', { email: 'other@example.test' }),
      await token('alice', { exp: 1 }),
      await token('alice', {}, otherSigner.privateKey),
    ]) {
      expect((await f.save(bad)).status).toBe(401);
    }
    const headerOnly = await f.request(PATH, null, {
      method: 'PUT', headers: { 'Cf-Access-Authenticated-User-Email': EMAIL },
    });
    expect(headerOnly.status).toBe(401);
    expect(await (await f.photo(null)).json()).toMatchObject({ visionSource: 'fallback', provider: 'local_color' });
    expect((await f.save()).status).toBe(200);
  });

  it('validates BYOK, scopes reads and deletes to the JWT subject, and never exposes a stored key', async () => {
    const f = fixture();
    const refused = await f.save(alice, { apiKey: 'sk-rejected-0000' });
    expect(refused.status).toBe(400);
    expect(await refused.text()).not.toContain(USER_KEY);
    expect(await (await f.request(PATH)).json()).toMatchObject({ credentials: [] });
    const saved = await f.save();
    expect(saved.status).toBe(200);
    expect(await saved.json()).toEqual({ provider: 'openai', keyHint: '••••1234' });
    const settings = await f.request(PATH);
    expect(settings.headers.get('cache-control')).toBe('no-store');
    const responseText = await settings.text();
    expect(responseText).not.toContain(USER_KEY);
    expect(responseText).not.toContain('ciphertext');
    expect(await (await f.request(PATH, bob)).json()).toMatchObject({ credentials: [], visionSource: 'server' });
    expect((await f.request(`${PATH}/openai`, bob, { method: 'DELETE' })).status).toBe(404);
    expect(await (await f.request('/api/config')).json()).toMatchObject({ visionSource: 'user', visionProvider: 'openai' });
    expect((await f.request(`${PATH}/openai`, alice, { method: 'DELETE' })).status).toBe(200);
    expect(await (await f.request(PATH)).json()).toMatchObject({ credentials: [], visionSource: 'server' });
  });

  it.each([
    ['openai', 'https://api.openai.com/v1/chat/completions'],
    ['anthropic', 'https://api.anthropic.com/v1/messages'],
    ['openrouter', 'https://openrouter.ai/api/v1/key'],
    ['xai', 'https://api.x.ai/v1/api-key'],
  ])('rejects a redirect during %s key validation without saving the key', async (provider, validationUrl) => {
    const f = fixture({ redirectValidation: true });
    const refused = await f.save(alice, { provider });
    expect(refused.status).toBe(502);
    expect(await (await f.request(PATH)).json()).toMatchObject({ credentials: [] });
    expect(f.validationRedirectModes).toEqual(['manual']);
    expect(f.providerRequests.map(({ url }) => url)).toEqual([validationUrl]);
  });

  it('accepts a key scoped to inference only and refuses a key that cannot run inference', async () => {
    const f = fixture();
    expect((await f.save(alice, { apiKey: 'sk-chat-only-1234' })).status).toBe(200);
    expect((await f.save(alice, { provider: 'anthropic', apiKey: 'sk-ant-models-only-1234' })).status).toBe(400);
    expect(f.providerRequests.map(({ url }) => url)).toEqual([
      'https://api.openai.com/v1/chat/completions',
      'https://api.anthropic.com/v1/messages',
    ]);
    expect(await (await f.request(PATH)).json()).toMatchObject({ credentials: [{ provider: 'openai', active: true }] });
  });

  it('makes the most recently saved key active even when saves share a timestamp', async () => {
    const f = fixture();
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      expect((await f.save()).status).toBe(200);
      expect((await f.save(alice, { provider: 'anthropic' })).status).toBe(200);
      expect((await f.save()).status).toBe(200);
      expect(await (await f.request('/api/config')).json()).toMatchObject({ visionSource: 'user', visionProvider: 'openai' });
      expect(await (await f.request(PATH)).json()).toMatchObject({
        credentials: [{ provider: 'openai', active: true }, { provider: 'anthropic', active: false }],
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('uses a personal key only at its provider, otherwise the server key, then local color', async () => {
    const f = fixture();
    expect((await f.save()).status).toBe(200);
    expect(await (await f.photo()).json()).toMatchObject({ visionSource: 'user', provider: 'openai' });
    expect(f.providerRequests.at(-1)).toEqual({ url: 'https://api.openai.com/v1/chat/completions', key: `Bearer ${USER_KEY}` });
    expect(await (await f.photo(bob)).json()).toMatchObject({ visionSource: 'server' });
    expect(f.providerRequests.at(-1)).toEqual({ url: 'https://server-gateway.test/v1/chat/completions', key: 'Bearer server-token' });
    f.env.OPENAI_API_KEY = undefined;
    expect(await (await f.photo(bob)).json()).toMatchObject({ visionSource: 'fallback', provider: 'local_color' });
  });

  it('does not bill the server key after personal key failure or KEK loss', async () => {
    const f = fixture();
    expect((await f.save()).status).toBe(200);
    f.breakVision();
    const failed = await f.photo();
    const failedText = await failed.text();
    expect(JSON.parse(failedText)).toMatchObject({ visionSource: 'fallback', provider: 'local_color' });
    expect(failedText).not.toContain(USER_KEY);
    f.env.CREDENTIALS_KEK = btoa('b'.repeat(32));
    expect(await (await f.photo()).json()).toMatchObject({ visionSource: 'fallback', provider: 'local_color' });
    expect(f.providerRequests).toHaveLength(2);
  });

  it('reports and uses server vision without Access only when the deployment opts in', async () => {
    const f = fixture();
    const config = async () => (await f.request('/api/config', null)).json();
    expect(await config()).toMatchObject({ visionConfigured: false, visionSource: 'fallback' });
    const unsigned = await f.photo(null);
    expect(unsigned.status).toBe(200);
    expect(await unsigned.json()).toMatchObject({ visionSource: 'fallback', provider: 'local_color', notice: expect.stringContaining('Sign in') });
    f.env.OPENAI_API_KEY = undefined;
    expect(await (await f.photo(null)).json()).toMatchObject({ visionSource: 'fallback', notice: expect.stringContaining('not set up') });
    f.env.OPENAI_API_KEY = 'server-token';
    expect(f.providerRequests).toHaveLength(0);

    f.env.SERVER_VISION_WITHOUT_ACCESS = 'true';
    expect(await config()).toMatchObject({ visionConfigured: true, visionSource: 'server', visionProvider: 'openai' });
    const analyzed = await f.photo(null);
    expect(analyzed.status).toBe(200);
    expect(await analyzed.json()).toMatchObject({ visionSource: 'server', provider: 'openai' });
    expect(f.providerRequests.at(-1)).toEqual({ url: 'https://server-gateway.test/v1/chat/completions', key: 'Bearer server-token' });

    expect((await f.save(null)).status).toBe(401);
    const unsignedStart = await f.request(OPENROUTER_START_PATH, null);
    expect(unsignedStart.headers.get('Location')).toBe('/?vision=failed');
    expect(unsignedStart.headers.get('Set-Cookie')).toBeNull();
    expect((await f.request(`${PATH}/openai`, null, { method: 'DELETE' })).status).toBe(401);
    expect(await (await f.request(PATH, null)).json()).toMatchObject({ signedIn: false, credentials: [] });
    expect((await f.save()).status).toBe(200);
    expect(await (await f.photo()).json()).toMatchObject({ visionSource: 'user' });
    expect(f.providerRequests.at(-1)?.key).toBe(`Bearer ${USER_KEY}`);
    expect(await (await f.photo(null)).json()).toMatchObject({ visionSource: 'server' });
    expect(f.providerRequests.at(-1)?.key).toBe('Bearer server-token');
  });

  it('reports the same vision status on /api/health as on /api/config', async () => {
    const f = fixture();
    const vision = async (path: string, assertion: string | null) => {
      const { visionConfigured, visionProvider, visionSource } = await (await f.request(path, assertion)).json() as Record<string, unknown>;
      return { visionConfigured, visionProvider, visionSource };
    };
    expect(await vision('/api/health', null)).toEqual({ visionConfigured: false, visionProvider: 'fallback', visionSource: 'fallback' });
    expect(await vision('/api/health', alice)).toEqual(await vision('/api/config', alice));
    expect((await f.save()).status).toBe(200);
    expect(await vision('/api/health', alice)).toEqual({ visionConfigured: true, visionProvider: 'openai', visionSource: 'user' });
    f.env.SERVER_VISION_WITHOUT_ACCESS = 'true';
    expect(await vision('/api/health', null)).toEqual({ visionConfigured: true, visionProvider: 'openai', visionSource: 'server' });
    const health = await f.request('/api/health', null);
    expect(health.headers.get('cache-control')).toBe('no-store');
    expect(await health.json()).toMatchObject({ ok: true, isEmpty: true });
  });

  it('limits unauthenticated server vision requests in one shared bucket', async () => {
    const f = fixture();
    f.env.SERVER_VISION_WITHOUT_ACCESS = 'true';
    const original = Date.now;
    const now = vi.spyOn(Date, 'now').mockReturnValue(original());
    try {
      for (let i = 0; i < 12; i++) expect((await f.photo(null)).status).toBe(200);
      expect((await f.photo(null)).status).toBe(429);
      expect(f.providerRequests).toHaveLength(12);
    } finally {
      now.mockRestore();
    }
  });

  it('reports a saved key as inactive after rotation without removing it', async () => {
    const f = fixture();
    expect((await f.save()).status).toBe(200);
    f.env.CREDENTIALS_KEK = btoa('b'.repeat(32));
    expect(await (await f.request('/api/config')).json()).toMatchObject({ visionSource: 'fallback', visionConfigured: false, savedVisionKeyUnreadable: true });
    expect(await (await f.request(PATH)).json()).toMatchObject({
      visionSource: 'fallback',
      serverConfigured: true,
      credentials: [{ provider: 'openai', active: false }],
    });
    expect((await f.request(`${PATH}/openai`, alice, { method: 'DELETE' })).status).toBe(200);
    expect(await (await f.request('/api/config')).json()).toMatchObject({ visionSource: 'server' });
  });

  it('limits signed-in photo requests before they reach a billable provider', async () => {
    const f = fixture();
    const original = Date.now;
    const now = vi.spyOn(Date, 'now').mockReturnValue(original());
    try {
      for (let i = 0; i < 12; i++) expect((await f.photo()).status).toBe(200);
      const limited = await f.photo();
      expect(limited.status).toBe(429);
      expect(limited.headers.get('Retry-After')).toBe('60');
      expect(f.providerRequests).toHaveLength(12);
    } finally {
      now.mockRestore();
    }
  });

  it('counts a request from the previous minute in the current bucket instead of resetting it', async () => {
    const f = fixture();
    const minute = (Math.floor(Date.now() / 60_000) + 1) * 60_000;
    const now = vi.spyOn(Date, 'now').mockReturnValue(minute);
    try {
      for (let i = 0; i < 11; i++) expect((await f.photo()).status).toBe(200);
      now.mockReturnValue(minute - 1);
      expect((await f.photo()).status).toBe(200);
      now.mockReturnValue(minute);
      expect((await f.photo()).status).toBe(429);
    } finally {
      now.mockRestore();
    }
  });

  it('completes OpenRouter PKCE only for the original Access subject and browser, once', async () => {
    const f = fixture();
    const started = await f.request(OPENROUTER_START_PATH);
    expect(started.status).toBe(302);
    const redirect = new URL(started.headers.get('Location')!);
    expect(redirect.origin).toBe('https://openrouter.ai');
    expect(redirect.searchParams.get('callback_url')).toBe(HOST + OPENROUTER_CALLBACK_PATH);
    expect(redirect.searchParams.get('code_challenge_method')).toBe('S256');
    const state = redirect.searchParams.get('state')!;
    const cookie = started.headers.get('Set-Cookie')!.split(';')[0]!;
    const callback = `${OPENROUTER_CALLBACK_PATH}?state=${state}&code=mock-code`;
    expect((await f.request(callback)).headers.get('Location')).toBe('/?vision=expired');
    expect((await f.request(callback, bob, { headers: { cookie } })).headers.get('Location')).toBe('/?vision=failed');
    expect(f.exchange).not.toHaveBeenCalled();
    const complete = await f.request(callback, alice, { headers: { cookie } });
    expect(complete.headers.get('Location')).toBe('/?vision=connected');
    const exchangeBody = JSON.parse(String(f.exchange.mock.calls[0]?.[0]?.body));
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(exchangeBody.code_verifier));
    expect(redirect.searchParams.get('code_challenge')).toBe(Buffer.from(hash).toString('base64url'));
    expect(exchangeBody).toMatchObject({ code: 'mock-code', code_challenge_method: 'S256' });
    expect((await f.request(callback, alice, { headers: { cookie } })).headers.get('Location')).toBe('/?vision=expired');
    expect(f.exchange).toHaveBeenCalledOnce();
    expect(await (await f.photo()).json()).toMatchObject({ visionSource: 'user', provider: 'openrouter' });
    expect(f.providerRequests.at(-1)).toEqual({ url: 'https://openrouter.ai/api/v1/chat/completions', key: `Bearer ${ROUTER_KEY}` });
  });
});

describe('usage metadata failures', () => {
  it('keeps completed analysis and color fallback responses when credential metadata writes fail', async () => {
    const f = fixture();
    expect((await f.save()).status).toBe(200);
    const prepare = f.env.DB.prepare.bind(f.env.DB);
    let metadataWrites = 0;
    f.env.DB.prepare = ((sql: string) => {
      const statement = prepare(sql);
      if (!sql.startsWith('UPDATE user_vision_credentials')) return statement;
      return {
        ...statement,
        bind(...values: unknown[]) {
          const bound = statement.bind(...values);
          return {
            ...bound,
            async run() {
              metadataWrites++;
              throw new Error('usage metadata unavailable');
            },
          };
        },
      };
    }) as D1Database['prepare'];
    const completed = await f.photo();
    expect(completed.status).toBe(200);
    expect(await completed.json()).toMatchObject({ visionSource: 'user', provider: 'openai' });
    expect(metadataWrites).toBe(1);
    f.env.CREDENTIALS_KEK = btoa('b'.repeat(32));
    const fallback = await f.photo();
    expect(fallback.status).toBe(200);
    expect(await fallback.json()).toMatchObject({ visionSource: 'fallback', provider: 'local_color' });
    expect(metadataWrites).toBe(2);
  });
});

describe('OpenRouter callback claim', () => {
  it('lets only one of two concurrent callbacks with the same state exchange the code', async () => {
    const f = fixture();
    const started = await f.request(OPENROUTER_START_PATH);
    const state = new URL(started.headers.get('Location')!).searchParams.get('state')!;
    const cookie = started.headers.get('Set-Cookie')!.split(';')[0]!;
    const callback = `${OPENROUTER_CALLBACK_PATH}?state=${state}&code=mock-code`;
    const outcomes = await Promise.all([
      f.request(callback, alice, { headers: { cookie } }),
      f.request(callback, alice, { headers: { cookie } }),
    ]);
    expect(f.exchange).toHaveBeenCalledOnce();
    expect(outcomes.map((response) => response.headers.get('Location')).sort()).toEqual([
      '/?vision=connected',
      '/?vision=expired',
    ]);
    expect(await (await f.photo()).json()).toMatchObject({ visionSource: 'user', provider: 'openrouter' });
  });
});

describe('OpenRouter callback expiry', () => {
  it('refuses a callback after the ten minute attempt window without exchanging the code', async () => {
    const f = fixture();
    const started = await f.request(OPENROUTER_START_PATH);
    const state = new URL(started.headers.get('Location')!).searchParams.get('state')!;
    const cookie = started.headers.get('Set-Cookie')!.split(';')[0]!;
    const now = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 600_001);
    try {
      const late = await f.request(`${OPENROUTER_CALLBACK_PATH}?state=${state}&code=mock-code`, alice, { headers: { cookie } });
      expect(late.headers.get('Location')).toBe('/?vision=expired');
      expect(f.exchange).not.toHaveBeenCalled();
    } finally {
      now.mockRestore();
    }
  });
});

describe('OpenRouter attempt storage', () => {
  it('keeps no readable verifier at rest and sweeps abandoned attempts when a callback is claimed', async () => {
    const f = fixture();
    const assertion = await token('alice', { exp: '1h' });
    const attempts = async () => (await f.env.DB.prepare('SELECT * FROM vision_oauth_attempts').all()).results;
    const start = Date.now();
    const now = vi.spyOn(Date, 'now').mockReturnValue(start);
    try {
      await f.request(OPENROUTER_START_PATH, assertion);
      now.mockReturnValue(start + 300_000);
      const started = await f.request(OPENROUTER_START_PATH, assertion);
      const state = new URL(started.headers.get('Location')!).searchParams.get('state')!;
      const cookie = started.headers.get('Set-Cookie')!.split(';')[0]!;
      const atRest = JSON.stringify(await attempts());
      now.mockReturnValue(start + 600_001);
      const complete = await f.request(`${OPENROUTER_CALLBACK_PATH}?state=${state}&code=mock-code`, assertion, { headers: { cookie } });
      expect(complete.headers.get('Location')).toBe('/?vision=connected');
      const { code_verifier: verifier } = JSON.parse(String(f.exchange.mock.calls[0]?.[0]?.body)) as { code_verifier: string };
      expect(verifier).toMatch(/^[a-zA-Z0-9_-]{43}$/);
      expect(atRest).not.toContain(verifier);
      expect(await attempts()).toEqual([]);
    } finally {
      now.mockRestore();
    }
  });
});

describe('OpenRouter overlapping attempts', () => {
  it('keeps a newer attempt valid when an older callback finishes', async () => {
    const f = fixture();
    const start = async () => {
      const started = await f.request(OPENROUTER_START_PATH);
      return {
        state: new URL(started.headers.get('Location')!).searchParams.get('state')!,
        cookie: started.headers.get('Set-Cookie')!.split(';')[0]!,
      };
    };
    const first = await start();
    const second = await start();
    const firstDone = await f.request(`${OPENROUTER_CALLBACK_PATH}?state=${first.state}&code=mock-code`, alice, { headers: { cookie: first.cookie } });
    expect(firstDone.headers.get('Location')).toBe('/?vision=connected');
    const cleared = firstDone.headers.get('Set-Cookie')!.split('=')[0];
    expect(cleared).toBe(first.cookie.split('=')[0]);
    expect(cleared).not.toBe(second.cookie.split('=')[0]);
    const secondDone = await f.request(`${OPENROUTER_CALLBACK_PATH}?state=${second.state}&code=mock-code`, alice, { headers: { cookie: second.cookie } });
    expect(secondDone.headers.get('Location')).toBe('/?vision=connected');
  });
});

describe('OpenRouter key storage failure', () => {
  it('redirects with a failure outcome when the minted key cannot be stored', async () => {
    const f = fixture();
    const started = await f.request(OPENROUTER_START_PATH);
    const state = new URL(started.headers.get('Location')!).searchParams.get('state')!;
    const cookie = started.headers.get('Set-Cookie')!.split(';')[0]!;
    f.env.DB.batch = (async () => { throw new Error('D1 unavailable'); }) as D1Database['batch'];
    const callback = await f.request(`${OPENROUTER_CALLBACK_PATH}?state=${state}&code=mock-code`, alice, { headers: { cookie } });
    expect(callback.status).toBe(302);
    expect(callback.headers.get('Location')).toBe('/?vision=failed');
    expect(f.exchange).toHaveBeenCalledOnce();
  });
});

describe('BYOK model choice', () => {
  it('ignores a model override so a saved key always uses an image-capable default model', async () => {
    const f = fixture();
    const saved = await f.request(PATH, alice, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'openai', apiKey: USER_KEY, model: 'gpt-audio-1.5' }),
    });
    expect(saved.status).toBe(200);
    expect(await f.env.DB.prepare('SELECT model FROM user_vision_credentials').first('model')).toBeNull();
  });
});

describe('OpenRouter attempt cleanup failure', () => {
  it('still completes a claimed attempt when sweeping expired attempts fails', async () => {
    const f = fixture();
    const started = await f.request(OPENROUTER_START_PATH);
    const state = new URL(started.headers.get('Location')!).searchParams.get('state')!;
    const cookie = started.headers.get('Set-Cookie')!.split(';')[0]!;
    const prepare = f.env.DB.prepare.bind(f.env.DB);
    f.env.DB.prepare = ((sql: string) => {
      const statement = prepare(sql);
      if (!sql.startsWith('DELETE FROM vision_oauth_attempts WHERE expires_at')) return statement;
      return { ...statement, bind: () => ({ async run() { throw new Error('sweep unavailable'); } }) };
    }) as D1Database['prepare'];
    const callback = await f.request(`${OPENROUTER_CALLBACK_PATH}?state=${state}&code=mock-code`, alice, { headers: { cookie } });
    expect(callback.headers.get('Location')).toBe('/?vision=connected');
    expect(f.exchange).toHaveBeenCalledOnce();
  });
});

describe('photo analysis without a provider call', () => {
  it('follows redirects only for the operator-configured server gateway', async () => {
    const f = fixture();
    expect((await f.photo()).status).toBe(200);
    expect((await f.save()).status).toBe(200);
    expect((await f.photo()).status).toBe(200);
    expect(f.analysisRedirectModes).toEqual(['follow', 'manual']);
  });

  it('never rate limits color-only analysis when no key is available', async () => {
    const f = fixture();
    f.env.OPENAI_API_KEY = undefined;
    for (let i = 0; i < 14; i++) {
      const analyzed = await f.photo();
      expect(analyzed.status).toBe(200);
      expect(await analyzed.json()).toMatchObject({ visionSource: 'fallback' });
    }
    expect(f.providerRequests).toHaveLength(0);
  });

  it('keeps config and bootstrap working when the credential table cannot be read', async () => {
    const f = fixture();
    await f.env.DB.prepare('DROP TABLE user_vision_credentials').run();
    const config = await f.request('/api/config');
    expect(config.status).toBe(200);
    expect(await config.json()).toMatchObject({ visionConfigured: false, visionSource: 'fallback' });
    expect((await f.request('/api/health')).status).toBe(200);
  });
});

describe('photo analysis storage failure', () => {
  it('returns a color-only result without calling a provider when vision storage fails', async () => {
    const f = fixture();
    await f.env.DB.prepare('DROP TABLE user_vision_credentials').run();
    const analyzed = await f.photo();
    expect(analyzed.status).toBe(200);
    expect(await analyzed.json()).toMatchObject({ visionSource: 'fallback', notice: expect.stringContaining('Could not load') });
    const g = fixture();
    await g.env.DB.prepare('DROP TABLE vision_rate_limits').run();
    const metered = await g.photo();
    expect(metered.status).toBe(200);
    expect(await metered.json()).toMatchObject({ visionSource: 'fallback' });
    expect([...f.providerRequests, ...g.providerRequests]).toHaveLength(0);
  });
});

describe('OpenRouter callback storage failure', () => {
  it('redirects with a failure outcome when storage fails before the code exchange', async () => {
    const f = fixture();
    const started = await f.request(OPENROUTER_START_PATH);
    const state = new URL(started.headers.get('Location')!).searchParams.get('state')!;
    const cookie = started.headers.get('Set-Cookie')!.split(';')[0]!;
    await f.env.DB.prepare('DROP TABLE vision_oauth_attempts').run();
    const callback = await f.request(`${OPENROUTER_CALLBACK_PATH}?state=${state}&code=mock-code`, alice, { headers: { cookie } });
    expect(callback.status).toBe(302);
    expect(callback.headers.get('Location')).toBe('/?vision=failed');
    expect(f.exchange).not.toHaveBeenCalled();
  });
});

describe('OpenRouter start storage failure', () => {
  it('redirects with a failure outcome and sets no cookie when the attempt cannot be stored', async () => {
    const f = fixture();
    await f.env.DB.prepare('DROP TABLE vision_oauth_attempts').run();
    const started = await f.request(OPENROUTER_START_PATH);
    expect(started.status).toBe(302);
    expect(started.headers.get('Location')).toBe('/?vision=failed');
    expect(started.headers.get('Set-Cookie')).toBeNull();
  });
});

describe('OpenRouter start without key storage', () => {
  it('redirects with a failure outcome when the server cannot seal keys', async () => {
    const f = fixture();
    f.env.CREDENTIALS_KEK = undefined;
    const started = await f.request(OPENROUTER_START_PATH);
    expect(started.status).toBe(302);
    expect(started.headers.get('Location')).toBe('/?vision=failed');
    expect(started.headers.get('Set-Cookie')).toBeNull();
  });
});

describe('pasted OpenRouter and xAI keys', () => {
  it.each([
    ['openrouter', 'sk-or-v1-pasted-1234', 'https://openrouter.ai/api/v1/key', 'https://openrouter.ai/api/v1/chat/completions'],
    ['xai', 'xai-pasted-key-1234', 'https://api.x.ai/v1/api-key', 'https://api.x.ai/v1/responses'],
  ])('validates a %s key, saves it as BYOK, and runs vision through that provider', async (provider, apiKey, validationUrl, visionUrl) => {
    const f = fixture();
    const saved = await f.save(alice, { provider, apiKey });
    expect(saved.status).toBe(200);
    expect(await saved.json()).toEqual({ provider, keyHint: '••••1234' });
    expect(f.providerRequests.at(-1)).toEqual({ url: validationUrl, key: `Bearer ${apiKey}` });
    expect(f.validationRedirectModes).toEqual(['manual']);
    expect(await (await f.request(PATH)).json()).toMatchObject({ credentials: [{ provider, source: 'byok', active: true }] });
    expect(await (await f.request('/api/config')).json()).toMatchObject({ visionSource: 'user', visionProvider: provider });
    expect(await (await f.photo()).json()).toMatchObject({ visionSource: 'user', provider, mode: 'ai', detected: { brand: 'Polymaker', material: 'PLA' } });
    expect(f.providerRequests.at(-1)).toEqual({ url: visionUrl, key: `Bearer ${apiKey}` });
    expect(f.analysisRedirectModes).toEqual(['manual']);
  });

  it.each([
    ['openrouter', 'sk-or-v1-rejected-0000'],
    ['xai', 'xai-rejected-key-0000'],
    ['xai', 'xai-disabled-key-0000'],
  ])('refuses a %s key the provider will not accept (%s)', async (provider, apiKey) => {
    const f = fixture();
    const refused = await f.save(alice, { provider, apiKey });
    expect(refused.status).toBe(400);
    expect(await refused.text()).not.toContain(apiKey);
    expect(await (await f.request(PATH)).json()).toMatchObject({ credentials: [] });
  });

  it('sends the xAI photo as a Responses API image with the JSON instructions', async () => {
    const f = fixture();
    let sent: Record<string, unknown> | null = null;
    const app = createWorkerApp({
      fetchFn: async (input, init) => {
        const url = String(input);
        if (url === `https://${TEAM}/cdn-cgi/access/certs`) return Response.json(jwks);
        if (url === 'https://api.x.ai/v1/api-key') return Response.json({ api_key_blocked: false, api_key_disabled: false, team_blocked: false });
        sent = JSON.parse(String(init?.body));
        return Response.json({ output: [{ type: 'message', content: [{ type: 'output_text', text: '{"brand":"Elegoo","material":"PETG"}' }] }] });
      },
    });
    const call = (path: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      headers.set('Cf-Access-Jwt-Assertion', alice);
      return app.request(HOST + path, { ...init, headers }, f.env);
    };
    const json = { 'Content-Type': 'application/json' };
    expect((await call(PATH, { method: 'PUT', headers: json, body: JSON.stringify({ provider: 'xai', apiKey: 'xai-shape-key-1234' }) })).status).toBe(200);
    const result = await (await call('/api/vision/analyze-filament', { method: 'POST', headers: json, body: JSON.stringify({ imageDataUrl: PHOTO }) })).json();
    expect(result).toMatchObject({ provider: 'xai', detected: { brand: 'Elegoo', material: 'PETG' } });
    expect(sent).toMatchObject({
      model: 'grok-4.7',
      store: false,
      instructions: expect.stringContaining('Return ONLY a JSON object'),
      input: [{ role: 'user', content: [{ type: 'input_image', image_url: PHOTO }, { type: 'input_text' }] }],
    });
  });

  it('keeps an OpenRouter sign-in and a pasted OpenRouter key as one replaceable credential', async () => {
    const f = fixture();
    const started = await f.request(OPENROUTER_START_PATH);
    const redirect = new URL(started.headers.get('location') ?? '');
    const state = redirect.searchParams.get('state') ?? '';
    const cookie = (started.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    await f.request(`${OPENROUTER_CALLBACK_PATH}?state=${state}&code=mock-code`, alice, { headers: { cookie } });
    expect(await (await f.request(PATH)).json()).toMatchObject({ credentials: [{ provider: 'openrouter', source: 'openrouter_oauth' }] });
    expect((await f.save(alice, { provider: 'openrouter', apiKey: 'sk-or-v1-pasted-9999' })).status).toBe(200);
    const { credentials } = await (await f.request(PATH)).json() as { credentials: unknown[] };
    expect(credentials).toEqual([expect.objectContaining({ provider: 'openrouter', source: 'byok', keyHint: '••••9999' })]);
  });
});

describe('account', () => {
  it('reports the Access email, then nobody without an assertion', async () => {
    const f = fixture();
    const signedIn = await f.request('/api/me');
    expect(signedIn.headers.get('cache-control')).toBe('no-store');
    expect(await signedIn.json()).toEqual({ signedIn: true, email: EMAIL, via: 'access', localHost: false, signInAvailable: true });
    expect(await (await f.request('/api/me', null)).json()).toEqual({ signedIn: false, email: null, via: null, localHost: false, signInAvailable: true });
    f.env.ACCESS_AUD = undefined;
    expect(await (await f.request('/api/me', null)).json()).toMatchObject({ signedIn: false, signInAvailable: false });
  });

  it('marks the local dev user and local hosts', async () => {
    const f = fixture();
    f.env.ACCESS_DEV_USER = 'dev@layerhouse.test';
    const local = await f.app.request('http://127.0.0.1:5180/api/me', {}, f.env);
    expect(await local.json()).toMatchObject({ signedIn: true, email: 'dev@layerhouse.test', via: 'local-dev', localHost: true });
    for (const lanHost of ['192.168.1.20', '10.0.0.5', '172.16.4.2']) {
      expect(await (await f.app.request(`http://${lanHost}:5173/api/me`, {}, f.env)).json()).toMatchObject({ signedIn: false, via: null, localHost: false });
    }
    f.env.ACCESS_DEV_USER = undefined;
    expect(await (await f.app.request('http://127.0.0.1:5180/api/me', {}, f.env)).json()).toMatchObject({ signedIn: false, email: null, via: null, localHost: true });
  });

  it('sends sign-in back to the app so Cloudflare Access can prompt on the way', async () => {
    const f = fixture();
    const response = await f.request('/api/me/sign-in', null);
    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe('/');
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
});

describe('cross-site writes', () => {
  it.each([
    ['a cross-site fetch', { 'Sec-Fetch-Site': 'cross-site', Origin: 'https://evil.test' }],
    ['a same-site sibling', { 'Sec-Fetch-Site': 'same-site', Origin: 'https://other.layerhouse.test' }],
    ['a foreign Origin without fetch metadata', { Origin: 'https://evil.test' }],
  ])('refuses %s before it can spend a saved key', async (_name, headers) => {
    const f = fixture();
    expect((await f.save(alice, { provider: 'openai', apiKey: 'sk-user-key-1234' })).status).toBe(200);
    const calls = f.providerRequests.length;
    const response = await f.request('/api/vision/analyze-filament', alice, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'text/plain' },
      body: JSON.stringify({ imageDataUrl: PHOTO }),
    });
    expect(response.status).toBe(403);
    expect(f.providerRequests.length).toBe(calls);
    const removal = await f.request(`${PATH}/openai`, alice, { method: 'DELETE', headers });
    expect(removal.status).toBe(403);
    expect(await (await f.request(PATH)).json()).toMatchObject({ credentials: [{ provider: 'openai' }] });
  });

  it('allows same-origin writes', async () => {
    const f = fixture();
    expect((await f.save(alice, { provider: 'openai', apiKey: 'sk-user-key-1234' })).status).toBe(200);
    const response = await f.request('/api/vision/analyze-filament', alice, {
      method: 'POST',
      headers: { 'Sec-Fetch-Site': 'same-origin', Origin: HOST, 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageDataUrl: PHOTO }),
    });
    expect(response.status).toBe(200);
  });
});

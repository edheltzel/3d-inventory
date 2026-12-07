# Subscription login for vision: research

Research for Layerhouse (edheltzel/layerhouse), 2026-12-07. Scope: can a user run the Worker's spool-label vision calls on their own Claude or ChatGPT subscription instead of a server API key? Research only, no app code changed.

## Summary for Ed

- **Claude subscription: no.** Anthropic forbids third-party apps from offering Claude.ai login or routing requests through Free, Pro, Max or Ultra credentials, and has enforced it with server-side blocks since January 2026. There is no public "Sign in with Claude". Do not build it.
- **ChatGPT subscription: yes in principle, not for Layerhouse today.** OpenAI's "Sign in with ChatGPT" (SIWC) lets apps spend a user's plan, but the self-serve flow is for open-source apps running locally, needs a `127.0.0.1` callback, and requires tokens stored locally under the user's control. A Cloudflare Worker plus an iPhone PWA fails all three. Hosted apps must apply through an interest form.
- **What works now:** keep the server keys, and add per-user bring-your-own-key (OpenAI or Anthropic API key, encrypted in D1) plus OpenRouter OAuth PKCE, which gives the user a key billed to their own OpenRouter credits in one click.
- **Next step outside code:** submit OpenAI's SIWC interest form. If approved, ChatGPT plan login slots into the same per-user credential table.

## TL;DR table

| Option | Allowed? | Works on Workers | Works on iPhone PWA | Effort | Risk |
| --- | --- | --- | --- | --- | --- |
| Server API keys (today) | Yes | Yes | Yes | Done | Low. Ed pays all usage |
| Claude Pro/Max/Ultra OAuth (reuse Claude Code tokens) | **No**, Consumer Terms violation | Technically, until blocked | No | Medium | **High**: tokens blocked, accounts banned |
| "Sign in with Claude" | **Does not exist** for third parties | n/a | n/a | n/a | n/a |
| Codex CLI OAuth (reuse Codex `client_id`) | **No**, impersonation, outside supported flow | Technically | No | Medium | **High**: SIWC access suspended |
| SIWC plan usage, open-source loopback flow | Yes, for OSS apps that run locally | **No**: callback must be `127.0.0.1`, tokens must stay local | **No** | High | Medium: terms mismatch for a hosted Worker |
| SIWC plan usage, hosted app (partner) | Yes, **only after OpenAI approval** | Yes, once approved | Yes, once approved | Medium | Low once approved; gated today |
| BYOK: user pastes OpenAI or Anthropic API key | Yes | Yes | Yes | Low | Low to medium: Ed now stores user secrets |
| OpenRouter OAuth PKCE (user-paid key) | Yes | Yes | Yes | Low | Low: user-capped key, revocable |
| Provider OAuth that mints API console keys | **No such flow found** (Anthropic or OpenAI) | n/a | n/a | n/a | n/a |

## 1. Anthropic

### What the terms say

- Claude Code's legal page, section "Authentication and credential use": OAuth is "intended exclusively for purchasers of Claude Free, Pro, Max, Ultra, Team, and Enterprise subscription plans and is designed to support ordinary use of Claude Code and other native Anthropic applications." Developers building products, "including those using the Agent SDK, should use API key authentication." Anthropic "does not permit third-party developers to offer Claude.ai login into their own applications, or to route requests through Free, Pro, Max, or Ultra plan credentials on behalf of their users," and "developers may not collect, store, or intermediate Claude.ai credentials or session tokens." Enforcement "without prior notice." Source: https://code.claude.com/docs/en/legal-and-compliance (accessed 2026-12-07).
- The same page allows only one subscription path in someone else's product: an end user signing in to the **unmodified Claude Code binary** that a platform preinstalls under the Commercial Terms. That is a coding agent, not a vision API, and does not fit a Worker. Same source.
- Consumer Terms, section 3: no access "through automated or non-human means, whether through a bot, script, or otherwise" except via an Anthropic API key or where explicitly permitted; no sharing of account credentials. Source: https://www.anthropic.com/legal/consumer-terms (accessed 2026-12-07). The Register reports this clause has been in place since at least February 2024: https://www.theregister.com/software/2026/02/20/anthropic-clarifies-ban-on-third-party-tool-access-to-claude/5014546 (2026-02-20).
- Agent SDK with a plan: Anthropic paused a planned change on 2026-06-15; signed-in SDK and `claude -p` still draw from the subscriber's own limits, and from 2026-10-07 Max, Ultra and Team include monthly API credits usable with a Console API key. This covers a subscriber's own use of Anthropic tools, not a third-party web app holding their token. Source: https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan (updated 2026-10-30).

### Enforcement

- From about 2026-01-09 Anthropic rejected subscription OAuth tokens from clients that spoofed the Claude Code harness. Some accounts were auto-banned; Anthropic said those bans were unintended and reversed them, but the blocking was intentional. Sources: The Register (above, 2026-02-20); VentureBeat, https://venturebeat.com/technology/anthropic-cracks-down-on-unauthorized-claude-usage-by-third-party-harnesses (January 2026).
- OpenCode removed Claude Pro/Max login, with the commit citing "anthropic legal requests." Source: The Register (2026-02-20).

### Developer program

- No public "Sign in with Claude" or partner program exists. The legal page says to contact sales for questions about permitted authentication methods. Source: https://code.claude.com/docs/en/legal-and-compliance (accessed 2026-12-07).

### Allowed options for Layerhouse

1. **Server key** (today): `ANTHROPIC_API_KEY`, Commercial Terms, Ed pays.
2. **BYOK**: the user pastes their own Console API key. The legal page explicitly allows usage "billed to the key owner under their agreement with Anthropic." Source: same page. Max, Ultra and Team subscribers can use their monthly API credits on that key (support article above).
3. **OpenRouter PKCE** with an Anthropic model (see section 3).

## 2. OpenAI

### Sign in with ChatGPT (SIWC)

- Two capabilities: identity (OIDC) and optional plan usage, where eligible Responses API requests count against the user's ChatGPT Work and Codex allowance or credits. Source: https://developers.openai.com/siwc/quickstart (accessed 2026-12-07).
- Availability: "Sign in with ChatGPT is currently available to selected commercial partners through a limited trial. ChatGPT plan usage is available to all open-source partners and selected private clients." Same source.
- Plans: Go, Plus, Pro and Business can use their plan in participating commercial apps; users set per-app weekly caps in Settings > Usage and disconnect under Login connections. Source: https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites (updated about 2026-12-01).
- Self-serve open-source flow: first authorize with `client_id=dynamic_agent_client`, `agent_name_hint`, `ext_agent_host_id`, scopes `openid profile email offline_access resource.invoke chatgpt.tokens.use.direct`, `resource=https://api.openai.com/v1`, PKCE S256. The `redirect_uri` must be an HTTP loopback on `127.0.0.1`; "Do not substitute with localhost." Source: https://developers.openai.com/siwc/token-sharing-open-source/sign-in (accessed 2026-12-07).
- "These docs explain ChatGPT plan usage for open-source and locally hosted apps. If you're interested in offering it in a paid or remotely hosted app, complete the interest form." Source: https://developers.openai.com/siwc/token-sharing-open-source (accessed 2026-12-07). The cookbook repeats this: https://developers.openai.com/cookbook/articles/sign-in-with-chatgpt.
- Self-hosted VMs: sign in locally, then copy the credential file to the VM over SSH. Source: https://developers.openai.com/siwc/token-sharing-open-source/self-hosted-vms.
- Image input is supported "when the selected model accepts them"; requests must set `store: false` and `stream: true` and omit `temperature`, `max_output_tokens`, `metadata` and others. Source: https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations. Layerhouse's current request shape would need changes.

### SIWC Terms that decide it for Layerhouse

Source: https://openai.com/policies/sign-in-with-chatgpt-terms/ (accessed 2026-12-07).

- "Any persistent storage of Authentication Tokens must be local and under the user's control, not in a remote or managed environment." A D1 row on Cloudflare is a managed environment.
- "Requests must originate from the user's local runtime or a remote runtime only that user controls." A single-owner self-hosted Worker is arguably "a remote runtime only that user controls", but this conflicts with the storage rule above and with the loopback-only callback.
- "Do not impersonate OpenAI, another application ... or another open-source project", and obtain tokens "only through OpenAI's supported sign-in flow." This rules out reusing the Codex CLI `client_id`.
- No pooling, no using one user's plan for another user's requests, and "users must be able to use their ChatGPT plan through SIWC without paying you."
- OpenAI "may suspend or disable your application's access to SIWC."

### Codex CLI OAuth

- Codex CLI signs in with ChatGPT through its own client. Reusing that client in another app is impersonation under the SIWC Terms above. OpenAI did publicly welcome Codex subscriptions in third-party harnesses (Thibault Sottiaux, reported by The Register, 2026-02-20), and SIWC is the supported route for that.

### Apps in ChatGPT / plugins

- SIWC's plugin path makes sign-in to your app easier from inside ChatGPT; it does not give your Worker inference on the user's plan. Source: https://developers.openai.com/siwc/quickstart. Not a fit for a photo-capture PWA.

### Allowed options for Layerhouse

1. **Server key** (today): `OPENAI_API_KEY`.
2. **BYOK**: user's own OpenAI API key.
3. **OpenRouter PKCE** with an OpenAI model.
4. **SIWC hosted plan usage**: only after OpenAI approves Layerhouse through the interest form linked from the help article.

## 3. Options in detail

### A. Server API keys (keep)

- Steps: none, already shipped (`src/worker/vision.ts` `getVisionConfigStatus`).
- Token location: Worker secret. Workers: yes. PWA: yes.
- Cost: Ed pays per token. User: nothing.

### B. BYOK, encrypted per user

- Steps: user opens Settings > Vision, picks OpenAI or Anthropic, pastes a key. Worker validates it with one cheap call (for example `GET /v1/models`), encrypts it with AES-GCM via Web Crypto under a Worker secret, stores ciphertext in D1, keeps only the last four characters in clear for display.
- Token location: server (D1, encrypted). Never returned to the client after save.
- Workers: yes, Web Crypto `crypto.subtle` is available. PWA: yes, plain form.
- Limits: the user must create a Console key and set up billing. Pasting a key on a phone is awkward.
- Cost: Ed nothing per call. User pays their provider (Anthropic Max, Ultra and Team API credits apply).

### C. OpenRouter OAuth PKCE

- Steps: generate `code_verifier`, send the user to `https://openrouter.ai/auth?callback_url=...&code_challenge=...&code_challenge_method=S256&state=...` (optional `limit` and `expiration` prefill a spend cap and expiry), then `POST https://openrouter.ai/api/v1/auth/keys` with the code and verifier to receive a user-owned API key. Source: https://openrouter.ai/docs/use-cases/oauth-pkce (accessed 2026-12-07).
- OpenRouter says to store the key "encrypted in a server-side database" and never in browser storage. Same source. So the exchange should run in the Worker and land in the same encrypted table as BYOK.
- Workers: yes, standard HTTPS redirect. PWA: yes, but iOS standalone PWAs can open OAuth in an in-app browser sheet; use a top-level redirect and the `state` param, and keep the verifier server-side keyed by `state` (KV with a 10-minute TTL fits, codes expire in 10 minutes).
- Cost: Ed nothing. User pays OpenRouter credits, which include OpenRouter's fee on top of provider prices; check https://openrouter.ai/pricing before quoting a number.
- Bonus: OpenRouter exposes OpenAI and Anthropic vision models behind one OpenAI-compatible API, so the existing `OPENAI_BASE_URL` path in `vision.ts` already almost fits.

### D. Provider OAuth for API console keys

- No documented OAuth flow from Anthropic or OpenAI that lets a third-party app mint or obtain a user's API key was found in their current docs (Claude Code legal page; SIWC docs). Treat as unavailable.

### E. SIWC plan usage (future)

- Today: self-serve flow needs a `127.0.0.1` callback and local token storage, which a Worker and an iPhone PWA cannot provide. A hosted Layerhouse would need OpenAI's approval.
- If approved: tokens (access, rotating refresh) live server-side per the partner contract, requests go to the Responses API with `store: false`, `stream: true`. Ed pays nothing per call; the user spends their plan allowance.

## 4. Recommended design for Layerhouse

### Shape

Keep the server keys as the instance default. Add a per-user "vision credential" that overrides it. Resolution order per request:

1. The signed-in user's own credential (BYOK or OpenRouter), if present and enabled.
2. The server key (`VISION_PROVIDER`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`).
3. Local colour fallback (today's behaviour).

### Identity

Layerhouse has no user model today; Cloudflare Access fronts the whole instance. Use Access as the identity: verify the `Cf-Access-Jwt-Assertion` JWT in the Worker (team domain JWKS, `aud` = the Access application AUD tag) and key credentials by its `sub` (keep `email` for display). Never trust the plain email header alone. For local dev without Access, use a fixed dev user.

### Data model (D1, `migrations/0003_user_vision_credentials.sql`)

```sql
CREATE TABLE user_vision_credentials (
  id TEXT PRIMARY KEY,
  user_sub TEXT NOT NULL,
  user_email TEXT,
  provider TEXT NOT NULL CHECK (provider IN ('openai', 'anthropic', 'openrouter')),
  source TEXT NOT NULL CHECK (source IN ('byok', 'openrouter_oauth')),
  model TEXT,
  ciphertext TEXT NOT NULL,
  iv TEXT NOT NULL,
  key_version INTEGER NOT NULL DEFAULT 1,
  key_hint TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  last_used_at TEXT,
  last_error TEXT,
  UNIQUE (user_sub, provider)
);
```

### Encryption

- New Worker secret `CREDENTIALS_KEK` (32 random bytes, base64), set with `wrangler secret put`. Add `CREDENTIALS_KEK_PREVIOUS` only during rotation.
- AES-256-GCM via `crypto.subtle`, fresh 12-byte IV per write, additional authenticated data = `user_sub|provider` so a row cannot be copied to another user.
- `key_version` lets a rotation job re-encrypt rows. Decrypt only inside the vision call; never log or return plaintext.

### Flows

- **BYOK save:** `PUT /api/me/vision-credential` with `{provider, apiKey, model?}` → validate with the provider → encrypt → upsert → return `{provider, keyHint}`.
- **OpenRouter connect:** `GET /api/me/vision-credential/openrouter/start` creates verifier + state in KV (TTL 600 s) and redirects; `GET .../callback` checks state, exchanges code, encrypts, upserts, redirects to Settings.
- **Remove:** `DELETE /api/me/vision-credential/:provider`. For OpenRouter, also tell the user they can revoke the key on OpenRouter.
- **Status:** extend `GET /api/config` (`getVisionConfigStatus`) with `visionSource: 'user' | 'server' | 'fallback'` so the UI can say whose quota is being used.

### Risks

- **Ed now stores user secrets.** Mitigate with encryption at rest, AAD binding, no plaintext in logs or responses, and rate limits on the vision endpoint.
- **Worker secret loss** makes all stored keys unreadable; users must re-enter. Acceptable, document it.
- **Cost surprise for users.** Show which key paid for each analysis and suggest OpenRouter's `limit` cap.
- **Access JWT misconfiguration** could let one user read another's credential. Verify the JWT; add tests in `src/tests/api.test.ts`.
- **iOS PWA OAuth quirks.** Test the OpenRouter redirect in standalone mode on a real iPhone.

### Avoid (these break terms)

- Any "Sign in with Claude" button, or asking users for Claude.ai cookies, OAuth tokens, or Claude Code credential files. Anthropic forbids collecting, storing or intermediating them.
- Spoofing Claude Code or Codex clients, their `client_id`, user agent or `originator` headers.
- Running the SIWC open-source flow on the Worker or storing SIWC tokens in D1 without OpenAI's approval.
- Using one user's credential for another user's request, or charging users for using their own ChatGPT plan.
- Using Claude or ChatGPT logos or names in a way that implies partnership.

## todo.txt

- Add per-user vision credentials (BYOK + OpenRouter PKCE) per docs/research/subscription-login.md +layerhouse
- Submit OpenAI Sign in with ChatGPT interest form for hosted plan usage @waiting Ed decision +layerhouse

## Sources

| Source | Date |
| --- | --- |
| https://code.claude.com/docs/en/legal-and-compliance | accessed 2026-12-07 |
| https://www.anthropic.com/legal/consumer-terms | accessed 2026-12-07 |
| https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan | updated 2026-10-30 |
| https://www.theregister.com/software/2026/02/20/anthropic-clarifies-ban-on-third-party-tool-access-to-claude/5014546 | 2026-02-20 |
| https://venturebeat.com/technology/anthropic-cracks-down-on-unauthorized-claude-usage-by-third-party-harnesses | January 2026 |
| https://developers.openai.com/siwc | accessed 2026-12-07 |
| https://developers.openai.com/siwc/quickstart | accessed 2026-12-07 |
| https://developers.openai.com/siwc/token-sharing-open-source | accessed 2026-12-07 |
| https://developers.openai.com/siwc/token-sharing-open-source/sign-in | accessed 2026-12-07 |
| https://developers.openai.com/siwc/token-sharing-open-source/self-hosted-vms | accessed 2026-12-07 |
| https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations | accessed 2026-12-07 |
| https://developers.openai.com/cookbook/articles/sign-in-with-chatgpt | accessed 2026-12-07 |
| https://openai.com/policies/sign-in-with-chatgpt-terms/ | accessed 2026-12-07 |
| https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites | updated about 2026-12-01 |
| https://openrouter.ai/docs/use-cases/oauth-pkce | accessed 2026-12-07 |

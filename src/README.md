# Application Source (`src/`)

Mobile-first 3D filament and printer inventory web application running on **Cloudflare Workers + Static Assets + D1 + R2**.

## Structure

- `src/shared/` — Shared domain types (`types.ts`) and color classification/naming utilities (`colors.ts`).
- `src/worker/` — Cloudflare Worker API built with Hono (`app.ts`, `index.ts`), Cloudflare D1 persistence (`db.ts`), Cloudflare R2 photo upload/streaming/cleanup (`photos.ts`), server-side AI vision integration (`vision.ts`), and maintenance scheduling (`maintenance.ts`).
- `src/client/` — React + TypeScript + Tailwind CSS mobile-first frontend with rear-camera capture, local dominant color fallback, filament inventory, spool QR bundles (manufacturer, type, color, weight — excluding diameter), 3D printer inventory, and per-printer maintenance schedules.
- `src/tests/` — Vitest unit and Worker API integration tests.
- `migrations/` — Cloudflare D1 SQL migrations (`migrations/0001_initial.sql`).

## Local Development

```bash
npm install
npm run db:migrate:local   # Applies D1 migrations to local Wrangler/Miniflare SQLite
npm run dev                # Starts Vite + Cloudflare Workers runtime (local D1 & R2) on :5173
```

## Validation & Deployment

```bash
npm run typecheck          # Type-checks client and Worker
npm test                   # Runs Vitest suite
npm run build              # Builds static assets + Worker bundle via @cloudflare/vite-plugin
npm run deploy             # Builds and deploys to Cloudflare Workers
```

## Optional AI Vision Secrets

Keep API keys strictly in Worker Secrets (or `.dev.vars` locally — copy from `.dev.vars.example`):

- `OPENAI_API_KEY` (optional, with `OPENAI_BASE_URL` and `VISION_MODEL`, defaults to `gpt-4o-mini`)
- `ANTHROPIC_API_KEY` (optional, with `ANTHROPIC_VISION_MODEL`, defaults to `claude-3-5-sonnet-latest`)
- `VISION_PROVIDER` (`auto` | `openai` | `anthropic`, defaults to `auto`)

When no vision API key is configured, the app automatically falls back to browser-side dominant swatch color extraction plus fast manual entry.

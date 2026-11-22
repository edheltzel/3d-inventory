# Application Source (`src/`)

Self-hosted mobile-first 3D filament and printer inventory web application.

## Structure

- `src/shared/` — Shared domain types (`types.ts`) and color classification/naming utilities (`colors.ts`).
- `src/server/` — Express API, SQLite persistence (`node:sqlite`), local photo uploads (`data/uploads/`), server-side AI vision integration (`vision.ts`), and maintenance scheduling (`maintenance.ts`).
- `src/client/` — React + TypeScript + Tailwind CSS mobile-first frontend with rear-camera capture, local dominant color fallback, filament inventory, spool QR bundles (manufacturer, type, color, weight — excluding diameter), 3D printer inventory, and per-printer maintenance schedules.
- `src/tests/` — Vitest unit and HTTP integration tests.

## Commands

```bash
npm install
npm run dev        # Runs Express API (:3001) + Vite dev server (:5173)
npm run typecheck  # Type-checks both client and server
npm test           # Runs Vitest suite
npm run build      # Builds production client and server bundles
npm start          # Serves production app + API on PORT (default 3001)
```

## Optional AI Vision Environment Variables

Keep all API keys server-side (copy `.env.example` to `.env`):

- `OPENAI_API_KEY` (optional, with `OPENAI_BASE_URL` and `VISION_MODEL`, defaults to `gpt-4o-mini`)
- `ANTHROPIC_API_KEY` (optional, with `ANTHROPIC_VISION_MODEL`, defaults to `claude-3-5-sonnet-latest`)
- `VISION_PROVIDER` (`auto` | `openai` | `anthropic`, defaults to `auto`)

When no vision API key is set, the app automatically falls back to client-side dominant swatch color extraction plus fast manual entry.

# 3D Inventory

Self-hosted inventory for 3D printing filament. Mobile-first, works on a desktop too. The product shape below is locked.

## What to read

- **This README is the product lock.** If it conflicts with the design spec, this README wins.
- Design spec (verbatim, 2026-09-28): [docs/3d-inventory-spec.md](docs/3d-inventory-spec.md)
- What the build changed and why: [IMPLEMENTATION.md](IMPLEMENTATION.md)

The spec still governs everything this lock does not override: scan-first intake with list import, local-only manual rows, sourced fields vs user fields, a software remaining-weight estimate, column-mapped import, and the non-goals (no print-job queues, no printer monitors, no shop-floor dashboards).

## Locked product shape

### 1. Stock list and generated QR bundles

A stock list plus generated QR bundles. Each QR carries:

- manufacturer
- filament type
- color
- weight

One scan returns those four. **Diameter is excluded from the QR.** Scanning a spool label in the app's barcode dialog opens that spool.

Each section and spool has its own link (`#/filaments`, `#/filaments/<id>`, `#/locations`, `#/locations/<id>`, `#/printers`), so refresh, Back and bookmarks work. A spool counts as low at 20% or less of its new weight.

### 2. User-defined locations

- Standalone locations are valid. Nest them up to six levels when needed.
- Free-text names.
- Default template: location / row / bin, with numbered labels.
- Both views: an accordion tree, and a location QR per location. There is no floor-plan map.
- Each location has a page with its spool count, the spools inside it and its sublocations, and Add spool here. Scan a location label in the app to open its page. Open its link directly to start a spool with that location selected.

**Printers are locations.** Relocating a spool to a printer does **not** decrement inventory. A second spool on an occupied printer **prompts**. Location validity uses a **fixed one-month** nudge.

### 3. Open Filament Database is opt-in enrichment

OFD is opt-in. Nothing is fetched until you choose Look up after scanning or entering a barcode. Set the refresh interval in the barcode dialog: daily (default), weekly, monthly (30 days), or quarterly (90 days). The app remembers the choice in this browser and refreshes the shared index on the next lookup after it expires.

- Hit: auto-fill, and the user can override.
- Miss: local-only custom filament, never pushed upstream.

New spools default to Workshop / Shelf 1 / Bin 1 unless you pick another storage location or a printer.

## Where this lock overrides the spec

- QR contents are the four fields above. Do not encode diameter, even though the spec's scan card and Size model mention diameter.
- Locations are the standalone or nested location model above (accordion tree, location QR same as spool QR). The spec's looser location record (optional parent, optional QR, bin/shelf/drawer kinds) does not apply where it conflicts. The floor-plan default was dropped: the app ships the tree only.
- OFD is opt-in enrichment plus a local cache. The spec's line that OFD sync is core and not optional does not apply.
- Printers are locations. Move-to-printer does not decrement inventory. A second spool on an occupied printer prompts. The location-validity nudge is fixed at one month. Printers are not a separate "print farm rack" object type.

## Where code goes

Application source lives under [`src/`](src/) (`src/client/`, `src/worker/`, `src/shared/`, `src/tests/`) with Cloudflare D1 SQL migrations under `migrations/`. See [`src/README.md`](src/README.md).

## Local Development (Cloudflare Workers + D1 + R2)

No Cloudflare account credentials are required locally. The `cf` CLI and the Cloudflare Vite plugin emulate D1, R2 and KV on your machine, with local state in `.cloudflare/state`.

```bash
npm install
npm run db:migrate:local
npm run dev
```

Open `http://localhost:5173`. Optional: copy `.dev.vars.example` to `.dev.vars` to test AI vision locally (`OPENAI_API_KEY` or `ANTHROPIC_API_KEY`). Without a key, the app uses local dominant-color extraction fallback.

## Install on your phone

The app is a Progressive Web App. Once it is deployed over HTTPS, add it to your home screen and it opens full screen like a native app.

- **iPhone (Safari):** open the app, tap **Share**, then **Add to Home Screen**. Leave **Open as Web App** on.
- **Android (Chrome):** open the app, tap the menu, then **Install app** (or **Add to Home screen**).

The app shell is cached so it opens without a connection, but inventory data under `/api/*` always comes from the network and is never served from the cache. When a new version is deployed, a **Reload** prompt appears; tap it to update.

To regenerate the icons after changing `public/logo.svg`, run `npx @vite-pwa/assets-generator` from the repo root; it reads `pwa-assets.config.mjs`.

## Deploying to Cloudflare

The app deploys as one Cloudflare Worker that serves the built client as static assets and the API under `/api/*`. Deploys use the [`cf` CLI](https://www.npmjs.com/package/cf) (installed as a dev dependency) and `cloudflare.config.ts`.

Live: <https://3d-inventory.rainyday.workers.dev>

1. **Sign in** (one-time):

   ```bash
   npx cf auth login
   npx cf whoami
   ```

2. **Create the D1 database, the R2 bucket, and the KV namespace** (already done for the live app):

   ```bash
   npx cf d1 create --name 3d-inventory-db
   npx cf r2 buckets create --name 3d-inventory-photos
   npx cf kv namespaces create --title 3d-inventory-cache
   ```

3. **Update `cloudflare.config.ts`**: put the D1 `uuid` into `DB.id` and the KV `id` into `CACHE.id`, and the D1 id into the `db:migrate:*` scripts in `package.json`. The CACHE namespace holds the shared Open Filament Database GTIN index for up to 90 days. Run `npm run cf-typegen` after changing bindings.

4. **Apply D1 migrations to remote**:

   ```bash
   npm run db:migrate:remote
   ```

5. **Set optional AI vision secrets** (strictly server-side; skip if using local color fallback):

   ```bash
   npx cf workers secrets update OPENAI_API_KEY
   # Or use Anthropic instead:
   # npx cf workers secrets update ANTHROPIC_API_KEY
   ```

   Optional vars/secrets: `VISION_PROVIDER` (`auto` | `openai` | `anthropic`), `OPENAI_BASE_URL`, `VISION_MODEL` (default `gpt-4o-mini`), `ANTHROPIC_VISION_MODEL` (default `claude-3-5-sonnet-latest`).

6. **Build and deploy**:

   ```bash
   npm run deploy
   ```

   `cf deploy` builds with Vite, then uploads the Worker and assets. Add `--dry-run` to check the build and bindings without uploading.

7. **Optional — Lock down personal phone access with Cloudflare Access**:
   - Your deployed `*.workers.dev` or custom-domain URL is public by default. To keep your personal workshop inventory private while staying convenient on your phone, attach a custom domain in the Cloudflare Dashboard (**Workers & Pages → 3d-inventory → Settings → Domains & Routes**) and protect it with a free **Cloudflare Zero Trust Access** self-hosted application policy (e.g. one-time email PIN or Google/GitHub login restricted to your email).

Parked, not in v1: OrcaSlicer + Klipper usage tracking (design spec, "Later / Parked").

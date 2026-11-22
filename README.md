# 3D Inventory

Self-hosted inventory for 3D printing filament. Desktop-first. This repository is a bootstrap: the product shape below is locked, and application features are not implemented yet.

## What to read

- **This README is the product lock.** If it conflicts with the design spec, this README wins.
- Design spec (verbatim, 2026-09-28): [docs/3d-inventory-spec.md](docs/3d-inventory-spec.md)
- Where to start implementing: [IMPLEMENTATION.md](IMPLEMENTATION.md)

The spec still governs everything this lock does not override: scan-first intake with list import, local-only manual rows, sourced fields vs user fields, a software remaining-weight estimate, column-mapped import, and the non-goals (no print-job queues, no printer monitors, no shop-floor dashboards).

## Locked product shape

### 1. Stock list and generated QR bundles

A stock list plus generated QR bundles. Each QR carries:

- manufacturer
- filament type
- color
- weight

One scan returns those four. **Diameter is excluded from the QR.**

### 2. User-defined locations

- Minimum 2 levels, maximum 6.
- Free-text names.
- Default template: location / row / bin, with numbered labels.
- Default view: schematic floor-plan map.
- Fallback view: accordion tree.
- Location QRs use the same mechanic as spool QRs.

**Printers are locations.** Relocating a spool to a printer does **not** decrement inventory. A second spool on an occupied printer **prompts**. Location validity uses a **fixed one-month** nudge.

### 3. Open Filament Database is opt-in enrichment

OFD is opt-in, with a local cache refreshed on a cadence the user chooses: daily, weekly, monthly, or quarterly.

- Hit: auto-fill, and the user can override.
- Miss: local-only custom filament, never pushed upstream.

A new spool defaults to a default location. That default can be overridden at creation.

## Where this lock overrides the spec

- QR contents are the four fields above. Do not encode diameter, even though the spec's scan card and Size model mention diameter.
- Locations are the 2–6 level model above (floor-plan default, accordion fallback, location QR same as spool QR). The spec's looser location record (optional parent, optional QR, bin/shelf/drawer kinds) does not apply where it conflicts.
- OFD is opt-in enrichment plus a local cache. The spec's line that OFD sync is core and not optional does not apply.
- New spools start at a default location, overridable at creation, rather than requiring a location choice before the spool exists.
- Printers are locations. Move-to-printer does not decrement inventory. A second spool on an occupied printer prompts. The location-validity nudge is fixed at one month. Printers are not a separate "print farm rack" object type.

## Where code goes

Application source lives under [`src/`](src/) (`src/client/`, `src/worker/`, `src/shared/`, `src/tests/`) with Cloudflare D1 SQL migrations under `migrations/`. See [`src/README.md`](src/README.md).

## Local Development (Cloudflare Workers + D1 + R2)

No Cloudflare account credentials are required locally — Wrangler/Miniflare emulates D1 and R2 on your machine.

```bash
npm install
npm run db:migrate:local
npm run dev
```

Open `http://localhost:5173`. Optional: copy `.dev.vars.example` to `.dev.vars` to test AI vision locally (`OPENAI_API_KEY` or `ANTHROPIC_API_KEY`). Without a key, the app uses local dominant-color extraction fallback.

## Deploying to Cloudflare

1. **Authenticate Wrangler** (one-time):

   ```bash
   npx wrangler login
   ```

2. **Create the D1 database and R2 bucket**:

   ```bash
   npx wrangler d1 create 3d-inventory-db
   npx wrangler r2 bucket create 3d-inventory-photos
   ```

3. **Update `wrangler.jsonc`**:
   - Paste the `database_id` returned by `wrangler d1 create` into `d1_databases[0].database_id` (replacing `REPLACE_WITH_D1_DATABASE_ID`).
   - If you chose a different database or bucket name, update `database_name` / `bucket_name` to match, then run `npm run cf-typegen`.

4. **Apply D1 migrations to remote**:

   ```bash
   npm run db:migrate:remote
   ```

5. **Set optional AI vision secrets** (strictly server-side; skip if using local color fallback):

   ```bash
   npx wrangler secret put OPENAI_API_KEY
   # Or use Anthropic instead:
   # npx wrangler secret put ANTHROPIC_API_KEY
   ```

   Optional vars/secrets: `VISION_PROVIDER` (`auto` | `openai` | `anthropic`), `OPENAI_BASE_URL`, `VISION_MODEL` (default `gpt-4o-mini`), `ANTHROPIC_VISION_MODEL` (default `claude-3-5-sonnet-latest`).

6. **Build and deploy**:

   ```bash
   npm run deploy
   ```

7. **Optional — Lock down personal phone access with Cloudflare Access**:
   - Your deployed `*.workers.dev` or custom-domain URL is public by default. To keep your personal workshop inventory private while staying convenient on your phone, attach a custom domain in the Cloudflare Dashboard (**Workers & Pages → 3d-inventory → Settings → Domains & Routes**) and protect it with a free **Cloudflare Zero Trust Access** self-hosted application policy (e.g. one-time email PIN or Google/GitHub login restricted to your email).

Parked, not in v1: OrcaSlicer + Klipper usage tracking (design spec, "Later / Parked").

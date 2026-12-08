<p align="center">
  <img src="docs/social-card.png" alt="Layerhouse, a self-hosted 3D printing filament inventory and spool tracker" width="100%" />
</p>

# Layerhouse

[![License: MIT](https://img.shields.io/badge/license-MIT-121212)](LICENSE)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)](https://workers.cloudflare.com/)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PWA](https://img.shields.io/badge/PWA-installable-5A0FC8?logo=pwa&logoColor=white)](#install-on-your-phone)

**Know every spool on the shelf.** Layerhouse is a self-hosted 3D printing filament inventory: a spool manager and filament tracker that shows what you have, how much is left, where it lives, and which printer it is loaded in. It is a mobile-first PWA, so it installs on your phone and works right at the shelf.

Scan a spool, snap a photo or import a spreadsheet. The app fills in brand, color and material, tracks remaining weight, nudges you when a spool's location is a month old, and keeps printer maintenance on schedule. It runs on one Cloudflare Worker and installs on your phone as an app.

**[Try the demo](https://layerhouse-demo.rainyday.workers.dev).** No account or API key needed. Your changes and photos are stored in this browser. Photo capture picks the spool color locally.

## Tour

### Spools at a glance

Stock tiles up top (total spools, grams left, low spools, materials), then search, filters and a list or grid. Each row shows the color swatch, how much is left and where it is. A spool counts as low at 20% or less of its new weight, and the quick buttons log usage in one tap.

<p align="center">
  <img src="docs/screenshots/spools-390.webp" alt="3D printing filament inventory on a phone: spool list with remaining weight" width="250" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/spools-1440.webp" alt="Filament tracker on a desktop: stock tiles, filters and spool list" width="560" />
</p>

### Add a spool in seconds

One editor for every way in: type it, take a photo (AI vision or a local color pick), scan the maker's barcode with optional Open Filament Database lookup, or start from a location label. Brands, materials and spool sizes are one-tap chips.

<p align="center">
  <img src="docs/screenshots/spool-editor-390.webp" alt="Spool editor sheet on a phone" width="250" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/scan-390.webp" alt="Scan a barcode or label" width="250" />
</p>

### Locations that match your shelves

Name your own places and nest them up to six levels: cabinet, row, bin. The tree shows spool counts on every branch, each location gets a printable QR label, and its page lists what is inside. Scan the label to jump there or to add a spool right into it.

<p align="center">
  <img src="docs/screenshots/locations-1440.webp" alt="Location tree with spool counts" width="540" />
  &nbsp;
  <img src="docs/screenshots/location-detail-390.webp" alt="Location page on a phone" width="220" />
</p>

### Printers and maintenance

Printers are locations too, so loading a spool moves it without using it up. Each printer shows its loaded filament and a maintenance schedule with overdue and due-soon badges, recurring intervals and history. The overdue count follows you in the top bar.

<p align="center"><img src="docs/screenshots/printers-1440.webp" alt="Printers with maintenance status" width="820" /></p>

### A design system you can see

Every component and token lives on its own page at `#/design`. Two themes ship: Corbel, a warm mono look where spool colors are the only bright color, and Blueprint, cool slate with navy ink. Switch with `?theme=blueprint`, or build your own skin from one CSS file.

<p align="center">
  <img src="docs/screenshots/design-1440.webp" alt="Design system page" width="400" />
  &nbsp;
  <img src="docs/screenshots/blueprint-spools-1440.webp" alt="Blueprint theme" width="400" />
</p>

## Built with

| Layer | Tools |
| --- | --- |
| App | React 19, TypeScript, Vite 8 |
| UI | Tailwind CSS 4, shadcn/ui components on React Aria, lucide icons |
| Backend | Cloudflare Workers, D1 (SQLite), R2 (photos), KV (barcode index cache) |
| Phone | Progressive Web App with an offline app shell |
| Ship | The `cf` CLI and the Cloudflare Vite plugin |
| Tests | Vitest |

Design docs: [DESIGN.md](DESIGN.md) (look and rules), [docs/theming.md](docs/theming.md) (tokens and themes), [docs/components-api.md](docs/components-api.md) (component API).

## Read next

- [docs/3d-inventory-spec.md](docs/3d-inventory-spec.md): the original design spec (2026-09-28).
- [IMPLEMENTATION.md](IMPLEMENTATION.md): what the build changed and why.
- The **Product shape** section below is the product lock. If it conflicts with the spec, this README wins. The spec still governs everything the lock does not override: scan-first intake with list import, local-only manual rows, sourced fields vs user fields, a software remaining-weight estimate, column-mapped import, and the non-goals (no print-job queues, no printer monitors, no shop-floor dashboards).

## Product shape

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

**Printers are locations.** Relocating a spool to a printer does **not** decrement inventory. Putting a spool on an occupied printer **swaps** it: the editor names the spool coming off, and saving moves that spool to the built-in **To put away** location in the same write. Tick "Load as an additional spool" for AMS or MMU printers to keep both, or tick "is used up. Delete it instead" on the outgoing spool to delete it after a confirm, in the same write. A spool in To put away shows **Needs a home**; one tap puts it back in the storage location it had before it went on the printer. Location validity uses a **fixed one-month** nudge.

### 3. Open Filament Database is opt-in enrichment

OFD is opt-in. Nothing is fetched until you choose Look up after scanning or entering a barcode. Set the refresh interval in the barcode dialog: daily (default), weekly, monthly (30 days), or quarterly (90 days). The app remembers the choice in this browser and refreshes the shared index on the next lookup after it expires.

- Hit: auto-fill, and the user can override.
- Miss: local-only custom filament, never pushed upstream.

New spools default to Workshop / Shelf 1 / Bin 1 unless you pick another storage location or a printer.

### Where this lock overrides the spec

- QR contents are the four fields above. Do not encode diameter, even though the spec's scan card and Size model mention diameter.
- Locations are the standalone or nested location model above (accordion tree, location QR same as spool QR). The spec's looser location record (optional parent, optional QR, bin/shelf/drawer kinds) does not apply where it conflicts. The floor-plan default was dropped: the app ships the tree only.
- OFD is opt-in enrichment plus a local cache. The spec's line that OFD sync is core and not optional does not apply.
- Printers are locations. Move-to-printer does not decrement inventory. A second spool on an occupied printer swaps the loaded one into To put away unless you load it as an additional spool. The location-validity nudge is fixed at one month. Printers are not a separate "print farm rack" object type.

## Where code goes

Application source lives under [`src/`](src/) (`src/client/`, `src/worker/`, `src/shared/`, `src/tests/`) with Cloudflare D1 SQL migrations under `migrations/`. See [`src/README.md`](src/README.md).

## Run it locally

No Cloudflare account credentials are required locally. The `cf` CLI and the Cloudflare Vite plugin emulate D1, R2 and KV on your machine, with local state in `.cloudflare/state`.

```bash
npm install
npm run db:migrate:local
npm run dev
```

Open `http://localhost:5173`. Copy `.dev.vars.example` to `.dev.vars` to use the fixed local user. To test personal AI keys, generate a local `CREDENTIALS_KEK` with `openssl rand -base64 32` and add it to `.dev.vars`. Without a vision key, the app uses local dominant-color extraction.

## Install on your phone

The app is a Progressive Web App. Once it is deployed over HTTPS, add it to your home screen and it opens full screen like a native app.

- **iPhone (Safari):** open the app, tap **Share**, then **Add to Home Screen**. Leave **Open as Web App** on.
- **Android (Chrome):** open the app, tap the menu, then **Install app** (or **Add to Home screen**).

The app shell is cached so it opens without a connection, but inventory data under `/api/*` always comes from the network and is never served from the cache. When a new version is deployed, a **Reload** prompt appears; tap it to update.

To regenerate the icons after changing `public/logo.svg`, run `npx @vite-pwa/assets-generator` from the repo root; it reads `pwa-assets.config.mjs`.

## Deploying to Cloudflare

The app deploys as one Cloudflare Worker that serves the built client as static assets and the API under `/api/*`. Deploys use the [`cf` CLI](https://www.npmjs.com/package/cf) (installed as a dev dependency) and `cloudflare.config.ts`.

The maintainer's workshop is private behind Cloudflare Access. The public demo is a separate, static-assets-only Worker without bindings. It stores workshop data in IndexedDB and works offline after the first load. Barcode lookup still needs an internet connection.

Use `npm run build:demo` to build into `dist-demo/` and `npm run deploy:demo` to deploy the public demo using `cloudflare.demo.config.ts`. These commands do not deploy the private workshop.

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

3. **Update `cloudflare.config.ts`**: put the D1 `uuid` into `DB.id` and the KV `id` into `CACHE.id`, and the D1 id into the `db:migrate:*` scripts in `package.json`. The CACHE namespace holds the shared Open Filament Database GTIN index. D1 holds the short-lived OpenRouter login attempts. Set `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` (the Application Audience tag, not the application ID), and `ACCESS_ALLOWED_EMAIL` to match your Cloudflare Access application and policy. `ACCESS_ALLOWED_EMAIL` takes one address; leave it unset when your Access policy lets several people in, or everyone but that person shows as signed out. Never set `ACCESS_DEV_USER` in production. Run `npm run cf-typegen` after changing bindings.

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

   Optional vars/secrets: `VISION_PROVIDER` (`auto` | `openai` | `anthropic`), `OPENAI_BASE_URL`, `VISION_MODEL` (default `gpt-4o-mini`), `ANTHROPIC_VISION_MODEL` (default `claude-haiku-4-5`).

   The server key only analyzes photos for people signed in through Cloudflare Access (see the last step). To use it without Access, set the var `SERVER_VISION_WITHOUT_ACCESS=true`. Anyone who can reach the URL can then spend your key, up to 12 photos a minute shared across all of them. Personal keys always need Access.

6. **Enable personal keys (optional)**: generate a separate 32-byte key with `openssl rand -base64 32`, save it in your secret manager, then enter it when prompted by `npx cf workers secrets update CREDENTIALS_KEK`. Never reuse the local key. Losing this secret requires users to add their keys again.

   In **AI vision settings**, connect OpenRouter, or paste an OpenAI, Anthropic, OpenRouter or Grok (xAI) API key. Layerhouse checks each key with the provider before saving it. Grok keys read photos with `grok-4.7` through the xAI Responses API, and OpenRouter keys use `openai/gpt-4o-mini`. The newest saved key takes priority. Without a personal key, the app uses the server key or color only. If a personal key fails, the app uses color only without retrying on the server key. OpenRouter uses your own credits. Check the spending cap when connecting. Removing the key from Layerhouse does not revoke it on OpenRouter.

   Claude Max and Ultra subscribers, and Team Owners or Primary Owners, can [claim the plan's monthly API credits](https://support.claude.com/en/articles/17154008-monthly-api-credits-for-max-ultra-and-team-plans) ($100 on Max, $200 on Ultra, or the Team pool) by linking a Claude Console organization. Anyone with an API key from that organization can then paste it here. Signing in with a Claude.ai account is not supported, because [Anthropic's terms](https://code.claude.com/docs/en/legal-and-compliance) do not allow Claude.ai login in third-party apps.

7. **Build and deploy**:

   ```bash
   npm run deploy
   ```

   `cf deploy` builds with Vite, then uploads the Worker and assets. Add `--dry-run` to check the build and bindings without uploading.

7. **Optional: keep your instance private with Cloudflare Access**:
   - Your deployed `*.workers.dev` or custom-domain URL is public by default. To keep your personal workshop inventory private while staying convenient on your phone, attach a custom domain in the Cloudflare Dashboard (**Workers & Pages → layerhouse → Settings → Domains & Routes**) and protect it with a free **Cloudflare Zero Trust Access** self-hosted application policy (e.g. one-time email PIN or Google/GitHub login restricted to your email).
   - The account button in the header shows who is signed in through Access, with **Sign out** (`/cdn-cgi/access/logout`) and a **Sign in** link when nobody is. Locally, `ACCESS_DEV_USER` in `.dev.vars` stands in for the signed-in user, but only for requests to `localhost`, `127.0.0.1` or `[::1]`. `npm run dev` listens on loopback only. `npm run dev:lan` opens it to your network for phone testing; use it only on a trusted network, since anyone there can claim the dev user. When an Access session expires, the account sheet offers **Sign in again**.

Parked, not in v1: OrcaSlicer + Klipper usage tracking (design spec, "Later / Parked").

## License

[MIT](LICENSE) © 2026 Ed Heltzel

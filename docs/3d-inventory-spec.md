# Self-hosted 3D printing inventory — design spec

**Status:** design lock for v1 (voice duck session, 2026-09-28)  
**Audience:** implementation (Atlas / factory), not end-user docs  
**Related research:** Open Filament Database schemas at `https://api.openfilamentdatabase.org/api/v1/schemas/`; manufacturer barcode APIs absent; UPCitemdb / Barcode Lookup gated third-party only

---

> **Captain lock (2026-09-28):** Where the sections below conflict with this box, the lock wins.
>
> 1. **Stock list + generated QR bundles** — manufacturer, filament type, color, weight; one scan returns those fields; **diameter excluded** from the QR bundle.
> 2. **User-defined locations** — min two levels, max six; free-text names; default template = location / row / bin; **schematic floor-plan map as default view**, accordion tree as fallback; location QRs use the **same generation mechanic** as spool QRs.
> 3. **OFD as opt-in enrichment** with a **local cache** synced on user-chosen cadence (daily / weekly / monthly / quarterly); auto-fill on lookup hit with overrides allowed; manual entry on miss saved as **local-only custom filament never pushed upstream**; new spool defaults to a default location, overridable at creation.
>
> **Printer / location:** Printers **are** locations. Relocating a spool to a printer does **not** decrement inventory. Adding a second spool to an occupied printer **prompts** whether to add. Fixed **one-month nudge** checks whether a filament’s location is still valid.


## Overview

A self-hosted inventory app for 3D printing filament first, then small parts and basic building materials. Desktop-first. Scan a manufacturer code (or import a list), create your own QR for the physical instance on the shelf, and keep custom bins that match how people actually store things. UX stays simple and intuitive for non-technical users and inexperienced makers.

Scope is inventory management only. No print jobs, printer monitors, or shop-floor dashboards in product scope.

---
## Goals

1. **Scan-first intake (with list import escape hatch).** On first use (and anytime stock is empty of pending work), ask “import a list?” If no, guide “scan your first spool.” Manufacturer UPC/EAN/GTIN answers *what it is*. A generated QR answers *which physical instance is on your shelf*. Both are first-class.
2. **Unknown UPC path.** Try external lookup first when enabled; if nothing useful returns, fall back to manual entry. Manual rows stay local-only unless a later community feature is explicitly opted into.
3. **Primary catalog: Open Filament Database.** Prefer their free daily dumps, stored locally, so resolution works offline after sync. Do not depend on manufacturer barcode APIs (none of the majors publish a public UPC→product API). UPCitemdb / Barcode Lookup are best-effort only, behind an install-time opt-in (default **off**).
4. **Refresh on a schedule the user chooses.** Cron-style sync of the local Open Filament Database mirror: daily / weekly / monthly / quarterly.
5. **Sourced vs user fields never overwrite each other.** Schema splits them on day one (catalog-sourced columns vs user/local columns). Updates to the upstream dump refresh sourced fields only; user edits, locations, QRs, weights, and notes stay put.
6. **Mirror Open Filament Database shape.** Brand → Material → Filament → Variant → Sizes. Identifiers (GTIN/EAN/article/barcode/NFC/QR upstream ids) live on **Size**. Color lives on **Variant**. Validate local catalog copies against their published JSON Schema Draft-07. **App-generated instance QR attaches on Size** (or a local instance row keyed to Size — see Data Model).
7. **Bulk import.** Delimited files, Excel, Google Sheets, and Apple Numbers, with a column-mapping UI. Analyze the sheet before committing an import.
8. **NoSQL-style data layer.** Prefer a document/NoSQL store over a rigid serialized mash so custom plugins and flexible attributes stay easy.
9. **Remaining filament without hardware.** Software estimate from a user-entered fresh (or last-known) weight. Pure software in v1 — no NFC, no spool hardware, no live telemetry.
10. **Custom bins / locations.** Adaptable storage model: bins, shelves, drawers as the user actually stores things — not a fixed warehouse taxonomy.

---
## Non-goals

- Print job queues, slicer job submission, or printer status monitors
- Cloud-hosted multi-tenant SaaS as the primary product (self-hosted Docker / local web server is the target)
- Building or operating a community shared product database in v1
- NFC tags, RFID readers, or per-roll hardware in v1
- A live monitoring center / telemetry hub in v1
- Replacing Open Filament Database (we consume and mirror; we do not fork their contribution workflow in v1)

---
## v1 Scope

| In | Out |
| --- | --- |
| Filament inventory (identity, color, size/SKU, location, qty, remaining estimate) | Parts / fasteners / building materials (later) |
| Scan manufacturer UPC/GTIN; generate shelf QR | NFC write/read |
| Local Open Filament Database dump + scheduled refresh | Manufacturer commerce APIs as required deps |
| Opt-in third-party barcode APIs (default off) | Always-on paid barcode brokers |
| Manual entry when lookup fails (local-only) | Publishing manual entries to a shared DB |
| Column-mapped import (CSV/TSV, Excel, Sheets, Numbers) + pre-import analysis | Magical auto-schema with no review |
| Custom bins / locations | Print farm racks as a special object type |
| Software remaining-weight estimate | Hardware-measured length / runout sensors |
| Desktop-first simple UX | Mobile-native app (responsive web OK if it stays simple) |
| NoSQL document store | Heavy relational warehouse |

**Install prompt:** “Enable third-party barcode lookup integrations?” — default **No**. When Yes, allow configuring UPCitemdb (free trial / key) and/or Barcode Lookup (key); treat results as best-effort enrichment, never as sole source of truth.

---
## UX Flow

### First run / empty shelf

1. Welcome: one sentence on what the app does (inventory for makers, not a print monitor).
2. Prompt: **Import a list?**  
   - **Yes** → import wizard (file/Sheets pick → analyze → column map → confirm).  
   - **No** → **Scan your first spool.**
3. Optional: enable third-party barcode APIs (default off).
4. Choose Open Filament Database refresh cadence (default weekly suggested; options: daily / weekly / monthly / quarterly).

### Scan-first intake (happy path)

1. User scans manufacturer barcode on the spool/bag.
2. Resolve against **local** Open Filament Database mirror (`Size.gtin` / deprecated `ean` / other size identifiers).
3. If miss and third-party opt-in is on → try configured lookup APIs.
4. If still miss → manual identity form (brand, material, product line, color, diameter, weight). Mark row as **user-sourced / local-only**.
5. Show resolved card: material, color (`color_hex` + name), size (diameter × weight). User confirms.
6. Assign **location** (existing bin or create custom bin).
7. **Generate QR** for this physical instance; user prints/labels and sticks it on the spool or bin slot.
8. Optional: enter **fresh weight** (grams) as baseline for remaining estimate.
9. Done — item is on the shelf inventory.

### Scan shelf QR (everyday)

1. Scan app-generated QR.
2. Open that instance: what it is, where it is, remaining estimate, notes.
3. Actions: move bin, adjust qty/weight, mark empty/archive.

### Import path

1. Choose source: delimited file, Excel, Google Sheets, Apple Numbers.
2. **Analyze first:** row counts, guessed types, duplicate keys, empty required columns, sample rows.
3. Column-mapping UI: map source columns → app fields (sourced vs user fields labeled).
4. Dry-run summary → commit.
5. Unmatched manufacturer codes follow the same unknown-UPC path (queue for scan/manual).

### Non-technical UX principles

- One primary action per screen.
- Plain language (“What is this?” / “Where does it live?”), not schema jargon.
- Fail soft with a clear next step (manual entry), never a dead end.
- Desktop-first layout; large scan affordance; keyboard paste of codes allowed.

---
## Data Model

### Catalog layer (sourced — Open Filament Database mirror)

Copy their entity hierarchy and validate with their Draft-07 schemas (`/api/v1/schemas/`):

```
Brand
  └── Material          # material enum (PLA, PETG, …)
        └── Filament    # product line (e.g. PolyTerra PLA)
              └── Variant   # color / finish
                    └── Size[]  # SKU / spool geometry + trade identifiers
```

**Variant holds color:** `color_hex` (string or array of `#RRGGBB`), optional `hex_variants`, `color_standards`, `traits` (boolean map).

**Size holds identifiers:** `gtin` (preferred), `ean` (deprecated alias), `article_number`, `barcode_identifier`, `nfc_identifier`, `qr_identifier`, plus `filament_weight`, `diameter`, spool geometry, `purchase_links`.

Upstream `uuid` / `moved_from` preserved for stable joins across dump refreshes.

### Local inventory layer (user — never clobbered by refresh)

Document-oriented collections (names illustrative):

| Collection | Purpose |
| --- | --- |
| `instances` | One physical spool/part on the user’s shelf |
| `locations` | Custom bins / shelves / drawers |
| `imports` | Import jobs, maps, analysis reports |
| `settings` | Refresh cron, third-party API toggles/keys (secrets stored safely), UX prefs |
| `lookup_cache` | Optional cache of third-party barcode hits (tagged sourced) |

**Instance (minimum fields):**

- `id` — local id  
- `shelf_qr` — app-generated QR payload (unique)  
- `catalog_size_uuid` or `catalog_size_id` — link into mirrored Size when known  
- `catalog_variant_uuid` — denormalized for color display  
- User overrides / locals: `display_name?`, `notes?`, `location_id`, `quantity` (default 1 for filament spools), `fresh_weight_g?`, `last_weight_g?`, `remaining_g?` (computed or stored), `remaining_updated_at?`  
- Provenance: `source` = `ofd` | `third_party` | `manual` | `import`  
- `manual_identity?` — embedded identity when no catalog link (local-only)  
- Timestamps, soft-delete / archived  

**Location:**

- `id`, `name`, `kind` (bin / shelf / drawer / other), `parent_id?`, `qr?` (optional location QR), user metadata

**Field coexistence rule:** every document that can be enriched from OFD stores `sourced` and `user` (or parallel field namespaces) so refresh updates `sourced.*` only. User edits never write into sourced namespaces.

### Remaining filament (v1 software)

```
remaining_g ≈ last_weight_g ?? fresh_weight_g
```

User updates weight when they care; app may show % remaining vs `catalog Size.filament_weight` or user fresh weight. No length sensors in v1.

### Parts / materials later

Same instance + location model; catalog link optional; identity mostly manual or import until a parts taxonomy exists. Do not force OFD filament schema onto screws and sheet goods.

---
## Data Sources

| Source | Role | Access |
| --- | --- | --- |
| **Open Filament Database** | Primary filament catalog + GTIN on Size | Free daily static JSON/CSV/SQLite; schemas Draft-07; local mirror required |
| **UPCitemdb** | Best-effort UPC enrichment | Free trial ~100 req/day no signup; paid + API key |
| **Barcode Lookup** | Best-effort UPC enrichment | Registration + API key; paid plans |
| **Manufacturer APIs** | Not used as barcode lookup | No public UPC APIs for Prusa / Polymaker / eSun / Bambu / MatterHackers / Hatchbox / Elegoo / Sunlu (store scrapers ≠ vendor APIs) |
| **GS1 GEPIR** | Not primary | Party/GTIN registry, tight daily caps, not filament product cards |
| **User manual + imports** | Local truth when catalog misses | Stays local-only in v1 |

Install-time: third-party integrations **default off**. OFD sync is core, not optional.

---
## Refresh

1. On schedule (user: daily / weekly / monthly / quarterly), fetch OFD dump(s) and/or changed API trees into the local mirror.
2. Validate payloads against cached Draft-07 schemas (fail the sync with a clear log if validation fails; do not half-apply).
3. Upsert catalog entities by upstream `uuid` (honor `moved_from` redirects when present).
4. Update **sourced** fields only on linked instances; never mutate user fields, locations, shelf QRs, or weights.
5. Surface a short sync report: new brands/variants, broken links, validation errors.
6. Offline: resolve scans against the last successful local mirror.

---
## Conflicts

| Case | Behavior |
| --- | --- |
| OFD refresh vs user edit on same conceptual field | Impossible by schema: sourced vs user namespaces |
| Two instances, same manufacturer GTIN | Allowed — same *what*, different shelf QRs |
| Import row matches existing instance | Mapping UI / dry-run asks: skip, update user fields, or create duplicate instance |
| Third-party lookup disagrees with OFD | Prefer OFD when GTIN hits local mirror; show third-party as alternate only if OFD missed |
| Manual identity later matches OFD | Offer “link to catalog” without deleting user notes/location/QR |
| Upstream Size discontinued | Flag on sourced card; do not auto-archive user instance |

---
## Later / Parked

- **Expand inventory** beyond filament: small parts, fasteners, basic building materials; custom bins already support this structurally.
- **v3 — community shared manual DB:** opt-in publish of local-only manual entries (not in v1).
- **Phase 2 — NFC tags:** estimate remaining / open roll from phone NFC (after software weight path is trusted).
- **Phase 3 — monitoring center:** hardware that ships with the roll, talks to self-hosted Docker/web for live updates.
- **Parked — OrcaSlicer plugin + Klipper actual-vs-estimated usage** via modified runout sensors: needs printer-side storage; runout sensors do not measure length. On repo creation, open a GitHub issue titled **“OrcaSlicer + Klipper usage tracking”** and leave it parked.

---
## Success Criteria

v1 is successful when:

1. User can **scan a manufacturer spool code** and see the **correct material and color** (from local OFD when the GTIN exists).
2. User can **generate and scan a shelf QR** and land on that physical instance without typing.
3. User can **glance at the shelf map / list** and know what they have and where it is — **no manual spreadsheet** for day-to-day filament stock.
4. OFD refresh can run on the chosen cadence **without wiping** locations, QRs, weights, or notes.
5. Unknown UPCs degrade to **manual local entry** without blocking intake.
6. A non-technical maker can complete first-spool intake without reading a schema doc.

---
## Appendix A — OFD schema pointers (for implementers)

- Schema index: `https://api.openfilamentdatabase.org/api/v1/schemas/index.json`
- Hierarchy docs: `https://openfilamentdatabase.org/docs`
- Contribution manual (field semantics): OpenFilamentCollective/open-filament-database `docs/manual.md`
- Identifiers on **Size**: `gtin`, deprecated `ean`, `article_number`, `barcode_identifier`, `nfc_identifier`, `qr_identifier`
- Color on **Variant**: `color_hex`, `hex_variants`, `color_standards`, `traits`

## Appendix B — Open product decisions (still light)

- Product name / repo name (issue “OrcaSlicer + Klipper usage tracking” opens when repo exists)
- Exact NoSQL engine (e.g. SQLite+JSON vs DuckDB vs embedded document DB) — pick at scaffold; keep document-shaped API
- Whether `instances` embed a denormalized color snapshot for offline UI speed (recommended) vs always join mirror

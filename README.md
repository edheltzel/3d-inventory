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

Application source will live under [`src/`](src/). See [`src/README.md`](src/README.md). Nothing there is implemented in this bootstrap.

Parked, not in v1: OrcaSlicer + Klipper usage tracking (design spec, "Later / Parked").

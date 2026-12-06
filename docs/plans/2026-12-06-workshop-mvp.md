# Workshop MVP design plan

**Goal:** A first-time printer owner can add a spool, find it later, record what they used, and put it back without learning the app’s structure first.

**Sources:** [Design critique](handoffs/design-critique.md), [novice walkthrough](../workshop-ux-review.md), and current React/Tailwind v4 client. The critique observed desktop empty-state flows, not a populated inventory or mobile. The previous novice walkthrough did not exercise physical scanners or complete an import. Treat visual counts and readiness rankings from the critique as inputs, not release evidence. Rebaseline on the current dirty checkout before changing the UI. Do not seed or replace the user’s local data.

## Current flow

```text
Open the workshop
├─ Choose Filament, Locations, or Printers → state-only sidebar selection
├─ Add spool → choose manual, photo, barcode, or import → long editor
│  └─ Pick a saved location or manage locations inline → save spool separately
└─ Find a spool → search/filter the list → row actions for weight and QR
   └─ Location QR → preselected new spool form via ?storage=
```

## Desired flow

```text
Open or return to the workshop
├─ Find a spool → search/sort/filter or scan → view color, weight, storage and printer
│  └─ Log usage → immediate row/detail feedback → save or restore previous value on failure
├─ Add a spool → manual essentials or available scanner → review → save
│  └─ Need a place? → create/select it in the editor → return to the same draft
├─ Open a location → see what’s there → optionally add a spool here
└─ Open Printers → see mounted filament and maintenance → add a printer even when populated
```

## Implementation waves

| Wave / task ID | Scope and file anchors | Exit checks |
| --- | --- | --- |
| 1 · `workshop-foundations` | Establish semantic color, text, spacing, radius and focus tokens in `src/client/index.css`. Pilot the spool editor and sidebar with Button, Chip, Dialog/Sheet, EmptyState and feedback styles. Move the six custom overlays onto the shared dialog; keep existing native dialog behavior. Replace native confirms with accessible, descriptive in-app confirmations; keep the worker’s occupied-location protection. | Capture empty/populated and editor states at 390 and 1280px with isolated data. Test keyboard entry, Escape, focus return, loading/errors, and camera teardown. Confirm or cancel each destructive action; cancel sends no request. |
| 2 · `workshop-navigation` | Move section and item identity into the URL with stable IDs. Start in `App.tsx` and `WorkshopNavigation.tsx`; preserve existing QR links as redirects or compatibility entry points. Give each destination one primary action. Wire Add printer through `PrinterList.tsx` for empty and populated views. | Refresh, Back/Forward, pasted links, missing IDs, and legacy `?storage=` all have defined results. Mobile drawer still dismisses and restores focus. |
| 3 · `workshop-inventory-flow` | Make `FilamentList.tsx` and spool detail answer “which spool, how much, where?” Use real filament swatches as the identifying visual; keep rows as the default and the existing grid as an option. Add useful sorting and replace the fixed 200 g threshold with a documented remaining-percentage rule. Update individual records from mutation responses; if making weight changes optimistic, reconcile or roll back failures and prevent out-of-order writes. In `FilamentFormModal.tsx` put label essentials first and group advanced fields; preserve the draft across location edits and photo/barcode fallbacks. | Test sorting, 250 g vs 3 kg spools at equal fill percentages, repeated and failed weight updates, manual intake, and inline location creation. Compare filled layouts at both widths. |
| 4 · `workshop-location-printer-flow` | Add location contents/counts and meaningful location search without losing full paths. Keep standalone locations valid and preserve the inline manager and cascade-delete guard. Put mounted filament and maintenance status in printer views. Prototype location QR landing and a scan dispatcher that distinguishes location links, spool QR, and manufacturer barcode; keep manual lookup and add-at-location available. | Check counted descendants, empty/deep/long-named locations, renames, existing QR labels, no-camera fallback, and removal of occupied branches. Defer drag/reparent and usage history until persistence and interaction are designed. |
| 5 · `workshop-release-review` | Finish the visual identity, copy, target sizes, and feedback across actual screens. Validate dark mode only once surface and contrast tokens cover the core flow. Repeat an independent novice walkthrough on desktop and mobile using a disposable inventory. | Record renders, keyboard/focus, slow/error paths, reduced motion, mobile hardware vs emulation, and whether each core task was completed without help. Run `npm run typecheck`, `npm test`, `npm run build`; the project has no lint script. No MVP verdict until the core flow is exercised on populated data. |

## Boundaries and decisions

- Routing owns navigation and link identity. The editor owns unsaved spool fields. Location management keeps its current immediate-save contract; the spool saves separately. The Worker and D1 remain authoritative for IDs, assignments and deletion guards.
- Default direction: keep the sidebar/mobile drawer and the current neutral/orange palette as the baseline. Use spool colors for product identity rather than adding decoration. Compare a filled grid against rows before changing the default.
- Default destructive action: confirm before deleting. Do not promise Undo until restoration of the affected records and photos is supported.
- Decide before changing QR behavior: keep existing location labels opening prefilled intake, or make newly printed labels open location contents with an Add spool here action. Existing labels must keep working either way.
- Not in this plan: floor-plan editor, printer telemetry, or OrcaSlicer/Klipper integration.

## todo.txt

Order: `workshop-foundations` → `workshop-navigation` → `workshop-inventory-flow` → `workshop-location-printer-flow` → `workshop-release-review`. These are planned, not completed.

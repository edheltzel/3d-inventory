# Implementation

The app is built. Read [README.md](README.md) for the locked product shape and [`src/README.md`](src/README.md) for how the code is laid out.

Where the build differs from the lock, on purpose:

- Locations render as an accordion tree. Every location can hold spools, whether standalone or nested. Rename locations from the tree. A storage location’s QR opens a new spool form with that location selected. The schematic floor-plan view was not built.
- The Open Filament Database is consulted only when you choose Look up after scanning or entering a barcode. The shared GTIN index and fetch timestamp are stored in the CACHE KV namespace. Each browser remembers its refresh interval and sends it with the lookup. Changing the interval does not fetch the index until the next lookup.
- Printer maintenance schedules shipped alongside the inventory. The spec's non-goals bar printer monitors; this stays until that call is revisited.

Parked, not in v1: OrcaSlicer + Klipper usage tracking (GitHub issue #1).

## Workshop dashboard

- Filament, Storage locations, and Printers are separate destinations. Use the persistent sidebar on desktop or the navigation drawer on phones and tablets. **Add spool** groups manual entry, photos, barcode lookup, and list import.
- The filament list opens in row view and can filter by storage location. A spool editor can create and select a location or rename and remove locations without discarding the spool draft. Location edits save immediately. Move spools out of a location before removing it or its parent.

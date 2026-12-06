# Implementation

The app is built. Read [README.md](README.md) for the locked product shape and [`src/README.md`](src/README.md) for how the code is laid out.

Where the build differs from the lock, on purpose:

- Locations render as an accordion tree with a QR per location. The schematic floor-plan view was not built.
- The Open Filament Database is consulted only when you choose Look up after scanning or entering a barcode. The GTIN index is cached for one day in the CACHE KV namespace, so it survives a worker restart. There is no daily/weekly/monthly/quarterly picker.
- Printer maintenance schedules shipped alongside the inventory. The spec's non-goals bar printer monitors; this stays until that call is revisited.

Parked, not in v1: OrcaSlicer + Klipper usage tracking (GitHub issue #1).

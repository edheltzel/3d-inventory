# 3D Inventory design critique (Forge, for Iris)

Verdict: proof of concept. Not MVP ready. The pieces work, but the app has no visual identity, no shared design system, no real routing, and its core job (find a spool and see how much is left) is buried.

Evidence: live app at localhost:5173 (Filament empty state, Storage locations, Printers, Add spool menu, Add Filament Spool form), plus a scan of src/client. Not checked: mobile widths, and the filled filament list (loading sample data would overwrite the user's data).

## P0: blocks MVP

1. **No design system.** No `@theme` tokens in src/client/index.css. The UI uses 15 different orange shades (orange-50 to orange-950, 49 uses). Primary buttons are three different oranges: header "Add spool" is orange-700, "Add First Printer" is a bright orange-600, and the form's PLA chip is a third. Radii mix rounded-md/lg/xl/2xl/3xl/full (180 uses). Text sizes are hard-coded as text-[11px] in 46 places. Fix: define tokens (color, radius, type scale, spacing, elevation) and use only those.
2. **No identity.** The UI is a stock Tailwind zinc/orange admin template on a #F6F6F4 background, with a generic ring logo. Nothing says filament, color, or making things. Spools are the product: their colors should be the hero (real swatch spools, a color-led grid), not a gray card list.
3. **No routing.** App.tsx keeps the section in `useState('filaments')`. A refresh always drops you on Filament, the back button leaves the app, and there are no deep links to a spool, a printer, or a location (the QR flow uses a ?storage= hack). Fix: URL routes per section and per item.
4. **Modals are inconsistent and not accessible.** Six overlays are hand-made `fixed inset-0` divs (BarcodeScan, CameraCapture, ImportList, LocationQr, PrinterForm, SpoolQr) with no Escape key, focus trap or focus return. Only FilamentFormModal uses a native `<dialog>`. Fix: one shared Dialog/Sheet primitive (bottom sheet on mobile).
5. **Destructive actions use window.confirm** (App.tsx delete spool and printer, LocationManager, MaintenancePanel). It looks broken and gives no undo. Fix: an in-app confirm, or delete plus an Undo toast.

## P1: hurts every session

6. **The global CTA ignores the page.** The header always says "Add spool", even on Printers and Locations. On Printers, the only way to add a printer is the empty-state button (PrinterList.tsx:101). Once one printer exists, there is no Add printer button at all. Fix: a context-aware primary action per page.
7. **The two empty states disagree.** Filament is left-aligned in a full-width card with two CTAs plus a "Load sample data" link. Printers is a centered narrow card with a Title Case "Add First Printer" in a different orange. Pick one empty-state pattern.
8. **Copy casing and labels are mixed.** Sentence case in nav and headers, Title Case in the form ("Add Filament Spool", "Color Swatch & Hex", "Spool Weight & Remaining Estimate", "Take / Upload Photo", "Save Changes"). The header says "spool", the page says "Filament", the form says "Filament Spool". Pick one noun and sentence case everywhere.
9. **Add Filament Spool form is a wall.** It has 8 sections in one long scroll, three different chip styles (brand pills gray, material outline with an orange selection, weight and diameter black selections), cramped preset chips (250g/500g... at about 24px tall), a native `<select>` for location, and asterisks without a legend. The photo block is a flat orange square with a ring, which reads as a placeholder. Fix: a stepped flow or grouped sections. Photo or scan first (it pre-fills everything), then essentials (brand, color, material), then optional details collapsed. Use one chip component with a minimum 40px touch target.
10. **The filament list has no sort.** Only brand/location lists are alphabetized (FilamentList.tsx:77,80). You cannot sort by remaining weight, color, material or last used, which is the core job. Filters mix dropdowns (brand) with pills (material).
11. **"Low stock" is a fixed ≤200g** (FilamentList.tsx:108), whatever the spool size. A 250g sample spool is always "low", and a 3kg spool at 210g never is. It should be a percent of freshWeightG, or user-set. Show it as a fill ring or bar on the spool itself, with a clear low badge, not amber text.
12. **Every mutation refetches everything.** handleQuickAdjustWeight, delete and others call loadAllData(), so the "-50g" quick action waits on 4 requests and the list flickers. Fix: optimistic update of the one item.
13. **Native `<select>` in 7 places** (parent location, spool location, brand filter, import, barcode). They look out of place next to the custom chips. For locations this is the worst UX: a flat select cannot show the tree. Use a tree-aware combobox with search and breadcrumb paths.

## P2: polish that separates "works" from "wow"

14. **Storage locations.** Tree lines were added (LocationManager.tsx). Still missing: spool count per location, a count badge per branch, drag to reparent, and inline rename. Icon actions (QR, edit, delete) repeat on every row, which makes 21 icons for 7 rows. Show them on hover or focus, or in one overflow menu. The QR icon has no label.
15. **Iconography is generic lucide.** Disc3 for filament and MapPin for every location. Better: a custom spool glyph tinted with the spool color, location-kind icons (shelf, bin, drawer, dry box) the user can pick, and printer brand marks or photos.
16. **Layout wastes space.** At 1280px the content stops at 892px, leaving a large empty band. The sidebar holds only 3 links, plus about 180px of dead space under the header. Use the width (master-detail: list plus a detail pane for the selected spool or printer).
17. **Touch targets.** 15 controls are 24 to 32px (PrinterList edit/delete/maintenance toggle at h-8 w-8, "-50g", the QR buttons). 44px is the minimum on mobile.
18. **Feedback.** The toast is a 3.4s text-only message with no undo and no success/error styling. There is no skeleton matching the real card, and no motion language (19 ad-hoc transitions).
19. **Dark mode** is absent (one `dark:` class). A workshop/garage app is often used in dim light. Ship it with the token pass.
20. **AI badge.** The "AI" status is a tiny icon with a `title` tooltip (FilamentList.tsx:443), so it is invisible on touch.

## Data and UX flow notes for the plan

- Core loop to optimize: **grab spool, scan QR/photo, see it, log usage, put it back (location confirm)**. Today that loop spans the camera modal, a long form, the list, a modal QR, and a toast. Make "scan anything" (spool QR, location QR, barcode) one entry point that routes by what it reads.
- Spool detail page (it doesn't exist yet): photo, remaining ring, usage history, location breadcrumb, printer it is loaded in, QR.
- Location QR to "what's in this bin" view, not straight to "add spool".
- Printers: loaded spool shown as a color chip on the printer card. Maintenance urgency should drive a badge in the nav.

## Suggested order

1. Tokens + primitives (Button, Chip, Dialog/Sheet, Select/Combobox, Toast with undo, EmptyState, ConfirmDialog). Use the ensoul skill for the design system.
2. Routing + context-aware primary action.
3. Filament list redesign (sort, color-led grid, remaining ring, spool detail).
4. Add-spool flow redesign.
5. Locations (counts, tree combobox, contents view) and Printers (add button, loaded spool).
6. Dark mode, motion, a11y pass, mobile pass with screenshots at 390px.

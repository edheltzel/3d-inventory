# Handoff: restyle 3D Inventory in the Corbel look

From Forge to Picasso. Ed wants 3D Inventory to look like **Corbel**, a sales dashboard by Code and Chill: https://codeandchill.store/templates/corbel. Ed pasted its source (corbel-sales-dashboard.tsx) and a screenshot of its light **mono** palette into Forge's tab.

Adopt the visual language only. Do not ship the sales dashboard or its fake data. Keep every 3D Inventory flow and route: filaments, locations, printers, intake, scanning, dialogs, and quick weight changes.

## Repo facts
- Stack: React 19, Tailwind 4 (`@theme` tokens in `src/client/index.css`), Vite 6, and `lucide-react`. There is no component library and no shadcn setup (no components.json, no `@/` alias). Shared UI lives in `src/client/components/ui/`.
- Shell: `src/client/components/WorkshopNavigation.tsx` is a sidebar on lg, a `<dialog>` drawer on mobile, and a sticky header holding the Add spool menu. `App.tsx` renders the sections.
- `DESIGN.md` describes the current Quiet Stockroom look (cool, blue accent). Rewrite it for Corbel when you're done.
- Ed may later adopt React Aria Components. See `docs/research/react-component-libraries.md`. Keep the markup compatible with that move.
- `motion` is not installed (latest is 12.x). Corbel uses `motion/react`. Add it only if you use it, and honor `useReducedMotion` / `MotionConfig reducedMotion="user"`.

## Corbel look (mono, light)
- **Page:** bg `#efefed` with three large blurred radial blobs (`#e1e1de`, `#f9f9f7`, `#e6e6e3`) that drift slowly. Text `#121212`, muted `#4f4f4c`, faint `#636360`.
- **Lines:** `rgba(17,17,17,.09)`, strong `rgba(17,17,17,.17)`. Well/inset fill `rgba(17,17,17,.06)`.
- **Panes:** radius 22px. Glass fill `rgba(255,255,255,.64)`, inset ring `rgba(255,255,255,.92)`, shadow `0 1px 0 rgba(255,255,255,.8) inset, 0 22px 44px -30px rgba(0,0,0,.22)`. Floating surfaces `#fcfcfb`.
- **Tiles:** big KPI tiles with radius 22px:
  - dark ink tile `#121212` with light text
  - white tile
  - light gray tile `#e2e2de`
  - mid gray tile `#d2d2cd`
  Inside each: a 12.5px label with an info dot, a 26px semibold figure, a delta pill, and a dashed divider over an underlined "See …" link. A small chart sits on the right: mini bars, sparkline, ring, or equaliser.
- **Status:** up `#22735c` on `#d5eee4`, down `#b1412a` on `#f8e1da`, warn `#85580a` on `#f5ead2`. Status keeps its color in mono. Use warn for low stock.
- **Buttons:** pills, height 40 (34 small). Default: glass fill with a 1px inset ring. Primary is ink (`#121212` with `#f6f6f4` text). Ghost is transparent.
- **Inputs:** height 40, radius 14, glass fill, inset ring. Focus shows a 1.5px ink ring.
- **Type:** Urbanist, falling back to Avenir Next / system. 14px base, weight 500, tabular numbers. Page title 28 to 38px semibold, tracking -0.025em.
- **Top bar:**
  - left: logo tile (40px, radius 13, ink) with the app name and a subtitle
  - center: pill tabs in a glass track; the active tab is an ink pill that slides between tabs, and a tab can show a count badge
  - right: avatar or actions
- **Dock:** a dark rounded pill (`#121212`) of 44px round icon buttons. It sits vertically at the left edge on lg and horizontally at the bottom center on mobile, with a safe-area inset. The active item gets a small dot. A tooltip appears to the right on lg.
- **Segmented control:** a well track with a white pill that slides on x.
- **Tables and rows:**
  - inside a pane
  - header row on a faint fill
  - 52px rows that highlight on hover
  - a colored status dot before the label
- **Side sheets:**
  - float 12px inside the window, radius 28
  - slide in from the right with a blurred backdrop
  - go full-screen on phones
- **Toasts:** an ink pill at the bottom center with a mint check circle.
- **Motion:** expo-out easing (0.16,1,0.3,1).
  - Cards land in sequence: y 26, scale 0.985, 0.9s.
  - Numbers count up.
  - No overshoot.
- **Mobile:** content pads 16px, with 120px bottom padding so the dock never covers content.

## Suggested mapping
- **Top tabs:** Filament (with a spool count), Locations, Printers (with an overdue-maintenance count).
- **Dock:**
  - Add spool: manual, photo, barcode, import
  - Scan label
  - Import
  - Theme, optional: dark mode only if you finish the light mode first
- **Filament page:**
  - 4 KPI tiles: Total spools (ink tile), Remaining stock (white tile with sparkline), Low spools (gray tile with ring, warn delta), Materials (gray tile with mini bars)
  - the spool list as a glass pane table
  - the material filter as a segmented control
- **Locations and Printers:** glass panes. The spool and printer editors become Corbel-style side sheets on desktop and keep the bottom sheet on phones.

## Proof Ed expects
- Fresh screenshots at 390px and 1440px, taken on the isolated copy. Run `npx vite --config .ui-review/vite.isolated.config.ts` (port 5199, its own state). **Never** load sample data into Ed's live app on :5173.
- Rerun the walkthrough and the dialog and camera checks: `node .ui-review/walkthrough.cjs`, `node .ui-review/walkthrough.cjs 1280` and `node .ui-review/mobile.cjs`. Playwright core is in /tmp/pw.
- `npm run typecheck`, `npm test` (40 tests), and `npm run build` must all pass.
- WCAG AA contrast on every text color you introduce.
- Update `DESIGN.md`, todo.txt (tuxedo) and `TODO.md`. Do not commit unless Ed asks.

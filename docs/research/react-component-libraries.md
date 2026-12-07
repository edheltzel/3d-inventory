# React component libraries for 3D Inventory

Research date: 2026-12-06. Maintenance cutoff: a release or a default-branch commit on or after 2026-11-06.

App baseline (checked in this repo): React 19.3.1, Tailwind CSS 4.3.5, Vite 6.4.6, lucide-react. 13 components in `src/client/components`, own `ui/Sheet.tsx` over native `<dialog>`, design tokens in `src/client/index.css` (`@theme`: canvas, surface, ink, line, accent #204b9d, stock-low, danger). Look: "Quiet Stockroom" (DESIGN.md).

## Recommendation (top 3)

1. **React Aria Components** - the only library that covers every pattern the app has: Tree, Toast, ComboBox, Modal/Dialog for sheets, and built-in drag-and-drop for the sortable list. Unstyled, styled with Tailwind through data attributes, best touch and screen reader handling for 390 px phones. Migration: medium, one component at a time.
2. **shadcn/ui (Base UI flavour)** - copies Tailwind 4 source into the repo, so the `@theme` tokens map straight on and the look stays ours. Has Sheet, Drawer, Combobox, Sonner toast, Alert dialog. Gaps: no tree view, no sortable list (keep our tree, add dnd-kit or similar). Migration: low to medium.
3. **Ark UI** - headless, Zag.js state machines, styled with Tailwind via `data-part`/`data-state`. Has Tree View, Toast, Drawer, Combobox. Gap: no sortable list. Smaller community than the first two. Migration: medium.

Not ranked: Mantine and Chakra bring their own theme engine (CSS modules / Emotion) that fights Tailwind tokens; HeroUI ships an opinionated visual style and no tree; Radix Primitives lacks combobox, tree and drawer.

## Comparison

| Library | Latest release | Last commit (default branch) | npm weekly | React 19 | Tailwind 4 | A11y basis | Tree | Toast | Sheet/Drawer | Combobox | Styling model | Migration |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| React Aria Components | 1.23.0, 2026-12-02 | 2026-12-04 | 8.9M | Yes (peer ^19) | Yes (data attrs, tailwindcss-react-aria-components plugin) | React Aria (Adobe) | Yes (`Tree`, drag and drop) | Yes (`Toast`) | Modal + Dialog; `Sheet` on main | Yes (`ComboBox`, `Autocomplete`) | Tailwind on unstyled parts | Medium |
| shadcn/ui (CLI `shadcn`) | shadcn 4.24.1, 2026-12-04 | 2026-12-06 | 18.9M (CLI runs) | Yes | Yes, native v4 | Radix or Base UI (pick per project) | No | Yes (Sonner) | Yes (Sheet, Drawer) | Yes | Tailwind source copied into repo | Low-medium |
| Base UI (`@base-ui/react`) | 1.9.0, 2026-10-09 | 2026-12-04 | 33.2M | Yes (peer ^19) | Yes (unstyled, `className`) | Base UI (MUI, ex-Radix team) | No | Yes | Yes (Dialog, Drawer) | Yes (Combobox, Autocomplete) | Tailwind on unstyled parts | Medium |
| Radix Primitives (`radix-ui`) | 1.8.2, 2026-12-04 | 2026-12-06 | 30.1M | Yes | Yes (unstyled) | Radix | No | Yes | Dialog only (no drawer) | No | Tailwind on unstyled parts | Medium |
| Ark UI (`@ark-ui/react`) | 5.40.1, 2026-11-23 | 2026-11-30 | 1.5M | Yes (>=18) | Yes (data-part/state) | Zag.js state machines | Yes (`tree-view`) | Yes | Yes (Drawer, Dialog) | Yes | Tailwind on unstyled parts | Medium |
| HeroUI v3 (`@heroui/react`) | 3.2.8, 2026-11-22 | 2026-12-03 (`v3` branch) | 1.2M | Yes (peer >=19) | Yes (peer >=4) | React Aria | No | Yes | Yes (Drawer, Sheet, Modal) | Yes | Pre-styled; override theme/variables | High (restyle to Quiet Stockroom) |
| Mantine (`@mantine/core`) | 9.9.0, 2026-12-04 | 2026-12-05 | 4.2M | Yes (peer ^19.2) | Coexists only; own CSS modules | Mantine's own | Yes (`Tree`, `TreeSelect`) | Yes (`@mantine/notifications`) | Yes (Drawer, Modal) | Yes (`Combobox`) | Override Mantine theme | High |
| Chakra UI v3 (`@chakra-ui/react`) | 3.38.0, 2026-11-03 | 2026-12-06 | 2.4M | Yes (>=18) | No; Emotion runtime + own tokens | Ark UI / Zag.js | Yes (`tree-view`) | Yes | Yes (Drawer) | Yes | Override Chakra theme | High |
| coss ui (Cal.com, `cosscom/ui`) | No npm package; registry copy-in | 2026-12-04 | n/a | Yes | Yes, native v4 | Base UI | No | Yes | Yes (Sheet, Drawer) | Yes | Tailwind source copied into repo | Low-medium |
| Intent UI | v4.0.5 (GitHub), 2026-12-05 | 2026-12-05 (`4.x`) | ~100 (CLI) | Yes | Yes, native v4 | React Aria | Check per release | Yes | Yes | Yes | Tailwind source copied into repo | Low-medium |
| Untitled UI React | untitledui 0.1.69, 2026-10-02 | 2026-11-18 | 4.6K (CLI) | Yes | Yes, native v4 | React Aria | No | Yes | Yes | Yes | Tailwind source copied into repo | Medium |
| daisyUI | 5.8.3, 2026-11-26 | 2026-11-26 | 1.5M | n/a (CSS only) | Yes (plugin) | None (CSS classes only) | No | CSS only | CSS only (drawer, modal) | No | Tailwind plugin + themes | Low, but no a11y behaviour |

Download counts: api.npmjs.org last-week point, read 2026-12-06. shadcn and Base UI counts are inflated by CLI runs and transitive installs.

## Dropped (failed the one-month maintenance check)

| Library | Last release | Last commit | Why dropped |
|---|---|---|---|
| Radix Themes (`@radix-ui/themes`) | 3.3.0, 2026-01-31 | 2026-04-11 | No release or commit since April 2026 |
| Park UI (`chakra-ui/park-ui`) | `@park-ui/cli` 1.0.1, 2025-11-20 | 2026-02-21 | No activity since February 2026 |
| Headless UI (`@headlessui/react`) | 2.2.10, 2026-04-07 | 2026-04-13 | No activity since April 2026 |

## Fit notes for this app

- **Tokens:** shadcn, coss ui, Intent UI and every headless option read our `@theme` variables directly. Mantine, Chakra and HeroUI need their own theme objects that duplicate `index.css`.
- **Sheets:** the app already has a working native `<dialog>` Sheet. Any library swap here mostly buys focus restore, scroll lock and swipe-to-close; it is not urgent.
- **Sortable list and tree:** only React Aria ships both (Tree and GridList with `useDragAndDrop`, keyboard and screen reader drag included). Everything else needs dnd-kit or the current code.
- **Bundle and Workers:** all options are client-side only; none affect the Cloudflare Worker. Chakra adds Emotion at runtime; Mantine adds its own CSS.
- **Migration path for the top pick:** start with ComboBox (spool/location pickers) and Toast, then Tree for locations with drag-and-drop, then replace `ui/Sheet.tsx` with Modal + Dialog. Keep the current Tailwind classes; swap `:hover`/`:focus` for `data-hovered`/`data-focus-visible`.

## Sources (read 2026-12-06)

- npm registry metadata (latest version, publish time, peer deps): https://registry.npmjs.org/<package>
- npm downloads: https://api.npmjs.org/downloads/point/last-week/<package>
- GitHub repos, default branch commits and releases (via GitHub API):
  - https://github.com/adobe/react-spectrum - react-aria-components@1.23.0 released 2026-12-02; commit 2026-12-04
  - https://github.com/shadcn-ui/ui - shadcn@4.24.1 released 2026-12-04; commit 2026-12-06
  - https://github.com/mui/base-ui - v1.9.0 released 2026-10-09; commit 2026-12-04
  - https://github.com/radix-ui/primitives - radix-ui 1.8.2 published 2026-12-04; commit 2026-12-06
  - https://github.com/radix-ui/themes - 3.3.0 released 2026-01-31; commit 2026-04-11
  - https://github.com/chakra-ui/ark - @ark-ui/react 5.40.1 published 2026-11-23; commit 2026-11-30
  - https://github.com/chakra-ui/park-ui - last commit 2026-02-21
  - https://github.com/chakra-ui/chakra-ui - @chakra-ui/react@3.38.0 released 2026-11-03; commit 2026-12-06
  - https://github.com/heroui-inc/heroui - v3.2.8 released 2026-11-22; commit 2026-12-03
  - https://github.com/mantinedev/mantine - 9.9.0 released 2026-12-04; commit 2026-12-05
  - https://github.com/tailwindlabs/headlessui - @headlessui/react v2.2.10 released 2026-04-07; commit 2026-04-13
  - https://github.com/saadeghi/daisyui - v5.8.3 released 2026-11-26
  - https://github.com/cosscom/ui - commit 2026-12-04
  - https://github.com/intentui/intentui - v4.0.5 released 2026-12-05
  - https://github.com/untitleduico/react - commit 2026-11-18
- Component coverage: each repo's component source folder on its default branch (e.g. `packages/react-aria-components/src`, `packages/react/src` in mui/base-ui, `packages/react/src/components` in chakra-ui/ark), read 2026-12-06.

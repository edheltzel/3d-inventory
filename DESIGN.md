# Workshop visual design: Corbel mono

3D Inventory uses the visual language of Corbel (Code and Chill), light mono palette. It is a calm, warm-grey workspace where the spool colors are the only saturated color, and status keeps its own green, amber and red.

## Tokens (src/client/index.css)

- **Page:** `canvas` #efefed, with three blurred radial blobs (#e1e1de, #f9f9f7, #e6e6e3) that drift slowly on `body::before`. Text `ink` #121212, `muted-foreground` #4f4f4c, `faint` #636360.
- **Lines:** `line` rgba(17,17,17,.09), `line-strong` .17, `well` .06 fill.
- **Status:** `up` #22735c on `up-soft` #d5eee4, `warn` #85580a on `warn-soft` #f5ead2 (low stock, stale locations, due soon), `down` #b1412a on `down-soft` #f8e1da (overdue, delete, errors).
- **shadcn roles:** `:root` sets `background`, `foreground`, `card`, `popover`, `primary` (ink), `primary-foreground`, `secondary` #e4e4e0, `muted` #ececea, `muted-foreground`, `accent` (hover fill), `destructive` (down), `border`, `input` (line-strong) and `ring` (ink) to Corbel values, so every library component lands on-palette. `primary-hover` #2a2a28.
- **Remapped scales:** `zinc` is warm mono, `emerald`, `amber` and `red` resolve to up, warn and down, so older class names stay on-palette. New code should use the named tokens.
- **Radius:** sm 8, md 10, lg 14 (inputs), xl 16, 2xl 22 (panes, tiles), 3xl 28 (sheets), `dock` 18. Buttons, toggles, tabs and segments are pills.
- **Type:** Urbanist (Google Fonts), then Avenir Next and system. 14px base, weight 500, tabular numbers. Page titles 28 to 38px semibold, tracking -0.025em. Tile figures 26px.
- **Motion:** expo-out `ease-expo` (0.16,1,0.3,1). `animate-land` (y 26, scale .985, 0.9s, staggered), `animate-sheet-in`, `animate-rise`. Numbers count up. No overshoot. `prefers-reduced-motion` turns animation and the count-up off.

## Component library

shadcn/ui on React Aria Components (`components.json` style `aria-nova`). Components are copied into `src/client/components/ui/` and restyled to Corbel; add more with `npx shadcn@latest add <name>` and restyle them the same way. Class merging uses `cn` from `@/lib/utils`, which knows the custom text, shadow and radius tokens. The live reference is `#/design` (DesignSystem.tsx).

- **Button** (`button.tsx`): pill, 40px. `default` ink for the one main action, `outline` glass for the rest, `secondary`, `ghost` for icons, `destructive`, `link`. Sizes `xs` 32, `sm` 36, `default` 40, `lg` 44, `icon-xs` to `icon-lg`. Uses `onPress` and `isDisabled`.
- **Toggle** (`toggle.tsx`): pill chips for small single choices (material, spool size, nozzle). Selected is ink. `outline` for chips on white, `default` on a well.
- **Segmented** (`Segmented.tsx`): sliding pill filter control, the one custom control.
- **Input, Textarea, NativeSelect, Select**: 40px, radius 14, glass fill, 1px inset ring, 1.5px ink ring on focus. `NativeSelect` takes `className` for its wrapper and `selectClassName` for the select. Prefer `NativeSelect` in forms on phones.
- **Field, Label, Checkbox, Switch**: label sits next to the control; checkbox and switch fill ink when on.
- **Sheet** (`sheet.tsx`): React Aria modal. Bottom sheet on phones; `side` makes it a right-hand side sheet on sm and up. Escape and the backdrop close it (not for `alertdialog`). `SheetHeader`, `SheetTitle`, `SheetDescription`, `SheetFooter`.
- **useConfirm** (`useConfirm.tsx`): alert sheet with Cancel focused first and a destructive action.
- **Toaster** (`sonner.tsx`): ink pill at the bottom center (96px up on phones). `toast.success` closes after 3.4s; errors stay with a close button.
- **Badge, Card, Progress, Skeleton, Separator, Tabs, Tooltip, DropdownMenu, Combobox, Dialog, AlertDialog**: installed and themed by the tokens for new work.

## Utilities

- `pane`: glass fill rgba(255,255,255,.64), white inset ring, soft drop shadow, radius 22. Every page section, list and card sits in one.
- `glass`: glass fill with a 1px inset ring (outline buttons and toggles).
- `well`: inset track for segmented controls.

## Shell (WorkshopNavigation.tsx)

- **Top bar:** a 40px ink logo tile with the name and subtitle, and pill tabs in a glass track (Filament with spool count, Locations, Printers with an overdue count in red). The active tab is an ink pill that slides. On phones the tabs sit in a full-width row under the logo.
- **Dock:** an ink pill of 44px round buttons: Add spool (opens the four intake choices), photo, scan label or barcode, import. Vertical on the left edge on lg with tooltips on the right; bottom center on phones above the safe area. Content keeps 120px bottom padding on phones.

## Pages

- **Filament:** four KPI tiles (StockTiles.tsx): Total spools on ink with mini bars, Remaining stock on white with a sparkline of remaining fractions, Low spools on light grey with a ring and a warn pill, Materials on mid grey with bars. Each has a dashed divider and an underlined action that filters or sorts the list. Filters live in a pane; material and layout use the sliding `Segmented` control (ui/Segmented.tsx). The list is one pane with 52px+ rows that lighten on hover.
- **Locations:** the tree and the New location form are panes; branch lines and spool-count pills stay.
- **Printers:** three tiles (printers, overdue, due in 7 days) and one pane per printer. Status badges carry a colored dot.
- **Sheets:** the spool and printer editors float 12px inside the window from the right (radius 28) on sm and up, with a blurred ink backdrop, and stay bottom sheets on phones. Other dialogs are centered.
- **Toasts:** Sonner ink pill at the bottom center with a mint check; errors are red and stay until dismissed.

## Rules

- Spool swatches carry color; chrome stays mono.
- Pair every status color with text or an icon.
- Text colors introduced here meet WCAG AA on their surfaces (ink 16:1, muted 7:1, faint 5.2:1 on canvas; up 4.7, warn 5.2, down 4.6 on their soft fills).
- Build controls from `components/ui`; do not hand-style a button, input or chip in a page.

# Workshop visual design: Corbel mono

Layerhouse uses the visual language of Corbel (Code and Chill), light mono palette. It is a calm, warm-grey workspace where the spool colors are the only saturated color, and status keeps its own green, amber and red.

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
- **Sheet** (`sheet.tsx`): React Aria modal. Bottom sheet on phones; `side` makes it a right-hand side sheet on sm and up. Escape closes every sheet; a backdrop click closes it too, except for `alertdialog`. `SheetHeader`, `SheetTitle`, `SheetDescription`, `SheetFooter`.
- **useConfirm** (`useConfirm.tsx`): alert sheet with Cancel focused first and a destructive action.
- **Toaster** (`sonner.tsx`): ink pill at the bottom center (96px up on phones). `toast.success` closes after 3.4s; errors stay with a close button.
- **Badge, Card, Progress, Skeleton, Separator, Tabs, Tooltip, DropdownMenu, Combobox, Dialog, AlertDialog**: installed and themed by the tokens for new work.

## Primitives

What each `components/ui` file is built on. Checked on 2026-12-07 against `react-aria-components` 1.23.0, `shadcn` 4.24.1 and `sonner` 2.0.8 (package-lock.json; all three are the latest on npm). Each shadcn item comes from the `aria-nova` registry (`https://ui.shadcn.com/r/styles/aria-nova/<name>.json`). The same list, with links, is on `#/design`.

| Component | React Aria primitive | shadcn item | Corbel changes | Keyboard and a11y | Used in |
| --- | --- | --- | --- | --- | --- |
| Button, LinkButton (`button.tsx`) | [Button](https://react-aria.adobe.com/Button), [Link](https://react-aria.adobe.com/Link) | [button](https://ui.shadcn.com/docs/components/aria/button) | Pill, 6 variants (default ink, outline glass, secondary, ghost, destructive, link), 8 sizes `xs` to `icon-lg` | `onPress` covers mouse, touch and keyboard (Enter, Space); `onClick` is only an alias. `isPending` keeps focus but blocks presses [B] | Every screen |
| Toggle (`toggle.tsx`) | [ToggleButton](https://react-aria.adobe.com/ToggleButton) | [toggle](https://ui.shadcn.com/docs/components/aria/toggle) | Pill chips, ink when selected, `default` on a well, `outline` on white, sizes sm/default/lg | Sets `aria-pressed` (checked in app) [TB] | FilamentFormModal, PrinterFormModal, MaintenancePanel |
| ToggleGroup (`toggle-group.tsx`) | [ToggleButtonGroup](https://react-aria.adobe.com/ToggleButtonGroup) | [toggle-group](https://ui.shadcn.com/docs/components/aria/toggle-group) | Token colors only | `selectionMode` single (default) or multiple, `disallowEmptySelection` [TBG] | Not used yet |
| Segmented (`Segmented.tsx`) | None. Native `<button>` with `aria-pressed` in a `role="group"` | Ours | Sliding white pill on a well, measured with ResizeObserver | Native buttons: Tab to reach, Enter and Space activate, `aria-pressed` marks the active one [APG] | FilamentList |
| Checkbox (`checkbox.tsx`) | [Checkbox](https://react-aria.adobe.com/Checkbox) | [checkbox](https://ui.shadcn.com/docs/components/aria/checkbox) | Label inside the hit area, ink fill when on, lucide icons | `isIndeterminate`, form validation, `data-focus-visible` for keyboard focus [CB] | FilamentFormModal |
| Switch (`switch.tsx`) | [Switch](https://react-aria.adobe.com/Switch) | [switch](https://ui.shadcn.com/docs/components/aria/switch) | Label inside the hit area, ink track when on | On/off setting with keyboard focus state [SW] | Design page only |
| Input, Textarea, Label (`input.tsx`, `textarea.tsx`, `label.tsx`) | Input, TextArea, Label from [TextField](https://react-aria.adobe.com/TextField) | [input](https://ui.shadcn.com/docs/components/aria/input), [textarea](https://ui.shadcn.com/docs/components/aria/textarea), [label](https://ui.shadcn.com/docs/components/aria/label) | 40px, radius 14, glass fill, 1px inset ring, 1.5px ink ring on focus | Native validation by default (`validationBehavior="native"`) [TF] | Input: FilamentList, FilamentFormModal, BarcodeScanModal, MaintenancePanel, PrinterFormModal. Textarea: FilamentFormModal, PrinterFormModal, ImportListModal. Label: Field |
| Field (`field.tsx`) | None. `div role="group"` around Label | [field](https://ui.shadcn.com/docs/components/aria/field) | Token colors only | Groups a label, control, description and error | Design page only |
| NativeSelect (`native-select.tsx`) | None. Native [`<select>`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/select) | [native-select](https://ui.shadcn.com/docs/components/aria/native-select) | Glass field look, `selectClassName` for the select, wrapper takes `className` | The platform picker, best on phones | FilamentList, FilamentFormModal, BarcodeScanModal, ImportListModal |
| Select (`select.tsx`) | [Select](https://react-aria.adobe.com/Select), [ListBox](https://react-aria.adobe.com/ListBox), [Popover](https://react-aria.adobe.com/Popover), [SearchField](https://react-aria.adobe.com/SearchField) | [select](https://ui.shadcn.com/docs/components/aria/select) | Glass trigger with inset ring, lucide icons | Collapsible option list, native validation by default [SE]; popover closes on Escape [PO] | Design page only |
| Combobox (`combobox.tsx`) | [ComboBox](https://react-aria.adobe.com/ComboBox), [TagGroup](https://react-aria.adobe.com/TagGroup), [Group](https://react-aria.adobe.com/Group) | [combobox](https://ui.shadcn.com/docs/components/aria/combobox) | Lucide icons, our Button and InputGroup | Filters a list as you type; `menuTrigger="manual"` opens on the button or arrow keys [CO] | Not used yet |
| InputGroup (`input-group.tsx`) | [Group](https://react-aria.adobe.com/Group) | [input-group](https://ui.shadcn.com/docs/components/aria/input-group) | Token colors only | Groups related controls with hover and focus-within states [GR] | Inside Select and Combobox |
| DropdownMenu (`dropdown-menu.tsx`) | [Menu](https://react-aria.adobe.com/Menu), [Popover](https://react-aria.adobe.com/Popover) | [dropdown-menu](https://ui.shadcn.com/docs/components/aria/dropdown-menu) | `destructive` item variant, lucide icons | Alt+Down opens it, typeahead by `textValue` [ME]; Escape closes (checked in app) | Design page only |
| Sheet (`sheet.tsx`) | [ModalOverlay, Modal, Dialog, Heading](https://react-aria.adobe.com/Modal) | [sheet](https://ui.shadcn.com/docs/components/aria/sheet) | Rewritten: always-open and controlled by the parent (no DialogTrigger), `side` for a right sheet on sm and up, bottom sheet on phones, `role` prop, blurred ink backdrop, radius 28 | Escape closes unless `isKeyboardDismissDisabled`; `isDismissable` adds outside click; focus returns to the trigger [MO]. Focus moves in, outside content is hidden from assistive tech [DI]. Tab stays inside [FS] (checked in app) | CameraCaptureModal, FilamentFormModal, SpoolQrModal, BarcodeScanModal, LocationQrModal, PrinterFormModal, ImportListModal |
| useConfirm (`useConfirm.tsx`) | Sheet with Dialog `role="alertdialog"` [MO] | Ours | Cancel focused first, destructive action, warning icon | Outside click does not close; Escape cancels (checked in app) | App, LocationManager, MaintenancePanel |
| Dialog, AlertDialog (`dialog.tsx`, `alert-dialog.tsx`) | [DialogTrigger, ModalOverlay, Modal, Dialog](https://react-aria.adobe.com/Modal) | [dialog](https://ui.shadcn.com/docs/components/aria/dialog), [alert-dialog](https://ui.shadcn.com/docs/components/aria/alert-dialog) | Token colors, our Button | Same as Modal [MO] | Not used yet |
| Tabs (`tabs.tsx`) | [Tabs, TabList, Tab, TabPanel](https://react-aria.adobe.com/Tabs) | [tabs](https://ui.shadcn.com/docs/components/aria/tabs) | Token colors only | `keyboardActivation="automatic"`: focusing a tab selects it [TA]; arrow keys move between tabs (checked in app) | Design page only |
| Tooltip (`tooltip.tsx`) | [TooltipTrigger, Tooltip, OverlayArrow](https://react-aria.adobe.com/Tooltip), Focusable | [tooltip](https://ui.shadcn.com/docs/components/aria/tooltip) | Ink bubble; delay 0 (from shadcn) | Opens on hover or focus, closes on press [TT] (focus checked in app) | Design page only |
| Progress (`progress.tsx`) | [ProgressBar](https://react-aria.adobe.com/ProgressBar) | [progress](https://ui.shadcn.com/docs/components/aria/progress) | Ink bar on a well | Determinate or indeterminate progress [PB] | Design page only |
| Separator (`separator.tsx`) | [Separator](https://react-aria.adobe.com/Separator) | [separator](https://ui.shadcn.com/docs/components/aria/separator) | `line` color | Divider between groups [SP] | Field, design page |
| Badge, Card, Skeleton (`badge.tsx`, `card.tsx`, `skeleton.tsx`) | None. Plain `span` and `div` | [badge](https://ui.shadcn.com/docs/components/aria/badge), [card](https://ui.shadcn.com/docs/components/aria/card), [skeleton](https://ui.shadcn.com/docs/components/aria/skeleton) | Token colors only | None needed | Design page only |
| Toaster (`sonner.tsx`) | None. [Sonner](https://sonner.emilkowal.ski/toaster) | [sonner](https://ui.shadcn.com/docs/components/aria/sonner) | No `next-themes`; fixed light theme, ink pill, bottom center, 3.4s, 96px mobile offset, red errors | Alt+T jumps to toasts; Sonner defaults are 4s and bottom-right [SO] | App |

### Sources

- [B] https://react-aria.adobe.com/Button: onPress vs onClick, isPending
- [TB] https://react-aria.adobe.com/ToggleButton: aria-pressed
- [TBG] https://react-aria.adobe.com/ToggleButtonGroup: selectionMode, disallowEmptySelection
- [APG] https://www.w3.org/WAI/ARIA/apg/patterns/button/: Space and Enter activate; toggle buttons use aria-pressed
- [CB] https://react-aria.adobe.com/Checkbox: isIndeterminate, validation, focus-visible
- [SW] https://react-aria.adobe.com/Switch: on/off
- [TF] https://react-aria.adobe.com/TextField: Input, TextArea, Label, validationBehavior
- [SE] https://react-aria.adobe.com/Select: validationBehavior native by default
- [PO] https://react-aria.adobe.com/Popover: isKeyboardDismissDisabled defaults to false
- [CO] https://react-aria.adobe.com/ComboBox: menuTrigger manual
- [GR] https://react-aria.adobe.com/Group: hover and focus-within states
- [ME] https://react-aria.adobe.com/Menu: Alt+Down, typeahead
- [MO] https://react-aria.adobe.com/Modal: Escape, isDismissable, restore focus, blocks outside interaction, role alertdialog
- [DI] https://react-aria.adobe.com/Modal/useDialog: focus moved in, outside hidden from assistive tech
- [FS] https://react-aria.adobe.com/FocusScope: focus is contained inside
- [TA] https://react-aria.adobe.com/Tabs: keyboardActivation automatic
- [TT] https://react-aria.adobe.com/Tooltip: hover or focus, delay 1500 default, shouldCloseOnPress
- [PB] https://react-aria.adobe.com/ProgressBar: determinate or indeterminate
- [SP] https://react-aria.adobe.com/Separator: visual divider
- [SO] https://sonner.emilkowal.ski/toaster: hotkey Alt+T, duration 4000, position bottom-right

"Checked in app" means a Playwright run on `#/design` in Chromium at 1440px: Escape closed the menu, the sheet and the confirm; a backdrop click left the confirm open; Tab stayed inside the sheet; focus returned to "Open sheet"; ArrowRight moved to the next tab; focusing the QR button showed its tooltip; the toggle carried `aria-pressed`.

### Doc notes

- The old `react-spectrum.adobe.com/react-aria/<Name>.html` links redirect to `react-aria.adobe.com/<Name>`. `Dialog.html` lands on the Modal page; Dialog has no page of its own.
- Label, Input and TextArea have no React Aria page (404). They are documented on TextField.
- `ui.shadcn.com/docs/components/<name>` now redirects to the Base UI version. The React Aria versions live under `/docs/components/aria/<name>`.
- The Modal page does not say focus is trapped; FocusScope does, and the app run confirms it.
- React Aria's tooltip delay defaults to 1500ms. shadcn sets 0 and we keep it.
- The dock in WorkshopNavigation.tsx uses a `<details>` menu, plain `<button onClick>` and CSS hover labels, not Button, Menu and Tooltip. Its labels show only on lg and are `aria-hidden`; each button has an accessible name.

## Utilities

- `pane`: glass fill rgba(255,255,255,.64), white inset ring, soft drop shadow, radius 22. Every page section, list and card sits in one.
- `glass`: glass fill with a 1px inset ring (outline buttons and toggles).
- `well`: inset track for segmented controls.

## Shell (WorkshopNavigation.tsx)

- **Top bar:** a 40px ink tile holding the paper Solid Stamp, with the name and subtitle, and pill tabs in a glass track (Filament with spool count, Locations, Printers with an overdue count in red). The active tab is an ink pill that slides. On phones the tabs sit in a full-width row under the logo.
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

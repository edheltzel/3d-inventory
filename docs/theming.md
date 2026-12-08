# Theming

How to build a skin for Layerhouse. A skin (theme) is one CSS file that sets the token contract below under `:root[data-theme="<name>"]`. Components never change; they read the tokens. The default skin is Corbel (`DESIGN.md`); `src/client/themes/blueprint.css` is a working example.

## How the token layer works

`src/client/index.css` has three layers:

1. **`@theme { ... }`**: Corbel tokens (`--color-canvas`, `--color-ink`, the remapped `zinc`/`emerald`/`amber`/`red` scales, radii, type, shadows, motion). Tailwind v4 turns each into a utility (`bg-canvas`, `rounded-2xl`, `shadow-pane`) and into a CSS variable on `:root`. Because this block is not `inline`, the utility references the variable (`.bg-canvas { background-color: var(--color-canvas) }`), so redefining the variable at runtime re-skins every use.
2. **`@theme inline { ... }` plus `:root { ... }`**: the shadcn roles. `@theme inline` maps `--color-primary` to `var(--primary)`; `:root` gives `--primary` its Corbel value. Library components use only these roles (`bg-primary`, `text-muted-foreground`, `border-input`).
3. **Page extras in `:root`**: `--canvas-glow-1`, `--canvas-glow-2`, `--canvas-glow-3` (the three drifting blobs on `body::before`) and `--selection-foreground` (text color of selected text).

A theme overrides variables from all three. It loads with `@import "./themes/<name>.css";` at the top of `index.css` and does nothing until `data-theme="<name>"` is on `<html>`.

Sources, checked December 2026:

- Tailwind CSS v4, [Theme variables](https://tailwindcss.com/docs/theme): `@theme` variables generate utilities and become plain CSS variables on `:root`; `@theme inline` makes the utility use the referenced value directly; only used variables are emitted unless `@theme static` is set.
- shadcn/ui, [Theming](https://ui.shadcn.com/docs/theming): semantic `background`/`foreground` pairs, the full token list (`card`, `popover`, `primary`, `secondary`, `muted`, `accent`, `destructive`, `border`, `input`, `ring`, `chart-*`, `sidebar-*`, `radius`), and themes as overrides of the same tokens under another selector (`.dark`).

## Token contract

Colors accept any CSS color (hex, `rgb()`, `oklch()`). The contrast checker below reads hex and `rgb()` only, so use those for anything it checks.

### Required: surfaces

| Variable | Corbel value | Used for |
|---|---|---|
| `--color-canvas` | `#efefed` | Page background behind everything; `bg-canvas` |
| `--color-subtle` | `#f6f6f4` | Soft fill, text on ink (`text-subtle`), toast text |
| `--color-surface` | `#fcfcfb` | Opaque white-ish panel (`bg-surface`) |
| `--color-raised` | `#ffffff` | Highest fill: switch thumb, Segmented pill, outline button and toggle hover |
| `--color-glass` | `rgb(255 255 255 / 0.64)` | Translucent pane fill (`pane`, `glass` utilities) |
| `--color-well` | `rgb(17 17 17 / 0.06)` | Inset track (`well` utility, `bg-well`) |
| `--color-well-hover` | `#e2e2de` | Hover fill of the default toggle, which sits on a well |
| `--color-tile-light` | `#e2e2de` | Light KPI tile |
| `--color-tile-mid` | `#d2d2cd` | Mid KPI tile |

### Required: text

| Variable | Corbel value | Used for |
|---|---|---|
| `--color-ink` | `#121212` | Main text, primary fill, focus outline, selection |
| `--color-faint` | `#636360` | Quiet text (`text-faint`) |
| `--color-on-ink-soft` | `#e9e9e6` | Text on ink tiles |
| `--color-on-ink-muted` | `#c9c9c5` | Secondary text on ink tiles |
| `--color-on-ink-up` | `#7fd8ad` | Success mark on ink, the toast's success icon |
| `--color-primary-hover` | `#2a2a28` | Hover fill of the ink button |
| `--color-secondary-hover` | `#d2d2cd` | Hover fill of the secondary button |
| `--color-destructive-hover` | `#873120` | Hover fill of the destructive button |

### Required: lines

| Variable | Corbel value | Used for |
|---|---|---|
| `--color-line` | `rgb(17 17 17 / 0.09)` | Hairlines (`border-line`) |
| `--color-line-strong` | `rgb(17 17 17 / 0.17)` | Input rings, glass edge |
| `--color-control` | `rgb(17 17 17 / 0.17)` | Control outlines |
| `--color-track` | `#d2d2cd` | Off state of the switch track |

### Required: status

Keep status hues recognisable (green good, amber warning, red bad); spool colors must stay the only other saturated color.

| Variable | Corbel value | Used for |
|---|---|---|
| `--color-up` | `#22735c` | Good, in stock, done |
| `--color-up-soft` | `#d5eee4` | Fill behind `up` |
| `--color-warn` | `#85580a` | Low stock, due soon, stale |
| `--color-warn-soft` | `#f5ead2` | Fill behind `warn` |
| `--color-down` | `#b1412a` | Overdue, errors |
| `--color-down-soft` | `#f8e1da` | Fill behind `down` |
| `--color-stock-low` | `#85580a` | Low-stock swatch |
| `--color-danger` | `#b1412a` | Destructive fills, error toast |
| `--color-danger-soft` | `#f8e1da` | Fill behind `danger` |

### Required: shadcn roles

| Variable | Corbel value | Used for |
|---|---|---|
| `--background` | `#efefed` | Page background (`bg-background` on `body`) |
| `--foreground` | `#121212` | Page text |
| `--card` | `#fcfcfb` | `Card` surface |
| `--card-foreground` | `#121212` | Text on `card` |
| `--popover` | `#fcfcfb` | Menus, select lists, tooltips |
| `--popover-foreground` | `#121212` | Text on `popover` |
| `--primary` | `#121212` | Default button, selected chips, progress |
| `--primary-foreground` | `#f6f6f4` | Text on `primary` |
| `--secondary` | `#e4e4e0` | Secondary button and badge |
| `--secondary-foreground` | `#121212` | Text on `secondary` |
| `--muted` | `#ececea` | Skeleton, progress track, footers |
| `--muted-foreground` | `#4f4f4c` | Helper text, descriptions |
| `--accent` | `#ececea` | Menu and list hover |
| `--accent-foreground` | `#121212` | Text on `accent` |
| `--destructive` | `#b1412a` | Destructive button, invalid ring |
| `--destructive-foreground` | `#ffffff` | Text on `destructive` and on the `danger` error toast |
| `--border` | `rgb(17 17 17 / 0.09)` | Default border on every element (`* { border-border }`) |
| `--input` | `rgb(17 17 17 / 0.17)` | Form control border |
| `--ring` | `#121212` | Focus ring (`outline-ring/50`) |
| `--chart-1` | `#121212` | Chart series 1 to 5 (`chart-1` ... `chart-5`) |
| `--chart-2` | `#4f4f4c` | See `chart-1` |
| `--chart-3` | `#8d8d88` | See `chart-1` |
| `--chart-4` | `#22735c` | See `chart-1` |
| `--chart-5` | `#b07a1c` | See `chart-1` |
| `--radius` | `14px` | shadcn base radius |
| `--sidebar` | `#f6f6f4` | Sidebar roles (not used yet; set them to match) |
| `--sidebar-foreground` | `#121212` | See `sidebar` |
| `--sidebar-primary` | `#121212` | See `sidebar` |
| `--sidebar-primary-foreground` | `#f6f6f4` | See `sidebar` |
| `--sidebar-accent` | `#ececea` | See `sidebar` |
| `--sidebar-accent-foreground` | `#121212` | See `sidebar` |
| `--sidebar-border` | `rgb(17 17 17 / 0.09)` | See `sidebar` |
| `--sidebar-ring` | `#121212` | See `sidebar` |

### Required: page extras

| Variable | Corbel value | Used for |
|---|---|---|
| `--canvas-glow-1` | `#e1e1de` | Top-left blob on `body::before` |
| `--canvas-glow-2` | `#f9f9f7` | Top-right blob |
| `--canvas-glow-3` | `#e6e6e3` | Bottom blob |
| `--selection-foreground` | `#f6f6f4` | Selected text, drawn on `--color-ink` |
| `color-scheme` (property) | `light` | Native scrollbars and form controls; set `dark` in a dark skin |

### Required: neutral scale

`--color-zinc-50` to `--color-zinc-950`. Older screens still use `text-zinc-500`, `border-zinc-200`, `bg-zinc-900` (about 190 uses), so a skin must remap this scale to its neutrals or those screens keep Corbel greys. Corbel: `50 #f6f6f4`, `100 #ececea`, `200 #e2e2de`, `300 #d2d2cd`, `400 #8d8d88`, `500 #636360`, `600 #575754`, `700 #4f4f4c`, `800 #2a2a28`, `900 #121212`, `950 #0b0b0b`.

### Optional: status scales

`--color-emerald-*`, `--color-amber-*`, `--color-red-*` (50 to 950) are Corbel's up, warn and down ramps under Tailwind's names. Override them only if you change the status hues.

### Optional: radii

| Variable | Corbel value | Used for |
|---|---|---|
| `--radius-sm` | `8px` | `rounded-sm` |
| `--radius-md` | `10px` | `rounded-md` |
| `--radius-lg` | `14px` | `rounded-lg` |
| `--radius-xl` | `16px` | `rounded-xl` |
| `--radius-2xl` | `22px` | `rounded-2xl` |
| `--radius-3xl` | `28px` | `rounded-3xl` |
| `--radius-4xl` | `32px` | `rounded-4xl` |
| `--radius-dock` | `18px` | `rounded-dock` |

### Optional: shadows

| Variable | Corbel value | Used for |
|---|---|---|
| `--shadow-pane` | `0 0 0 1px rgb(255 255 255 / 0.92) inset, 0 1px 0 rgb(255 255 255 / 0.8) inset, 0 22px 44px -30px rgb(0 0 0 / 0.22)` | `shadow-pane` |
| `--shadow-pill` | `0 1px 2px rgb(0 0 0 / 0.08), 0 6px 16px -10px rgb(0 0 0 / 0.35)` | `shadow-pill` |
| `--shadow-pill-ink` | `0 8px 18px -10px rgb(0 0 0 / 0.6)` | `shadow-pill-ink` |
| `--shadow-hairline` | `0 0 0 1px rgb(17 17 17 / 0.09) inset` | `shadow-hairline` |
| `--shadow-float` | `0 0 0 1px rgb(17 17 17 / 0.06), 0 24px 60px -28px rgb(0 0 0 / 0.35)` | `shadow-float` |

### Optional: type and motion

| Variable | Corbel value | Used for |
|---|---|---|
| `--font-sans` | `"Urbanist", "Avenir Next", "Avenir", ui-sans-serif, system-ui, sans-serif` | All text. Urbanist is loaded from Google Fonts in `index.html`; a skin that names another web font must load it too |
| `--font-heading` | `var(--font-sans)` | `font-heading` on card, dialog and alert-dialog titles |
| `--text-2xs`, `--text-label`, `--text-figure` (and their `--line-height`) | `0.6875rem`, `12.5px`, `26px` | Small print, labels, KPI figures |
| `--ease-expo` | `cubic-bezier(0.16, 1, 0.3, 1)` | All motion |

## Author a theme

1. Copy `src/client/themes/blueprint.css` to `src/client/themes/<name>.css` and rename the selector to `:root[data-theme="<name>"]`. Keep `:root` in the selector: it outranks the plain `:root` role block that comes later in `index.css`. `<html>` is the only supported place for `data-theme`, because `body` paints the page from these variables.
2. Set every Required variable. Start from the surfaces and ink, then derive lines from ink at the same alphas Corbel uses (`0.09`/`0.1`, `0.17`/`0.18`, `0.06`).
3. Import it in `src/client/index.css`, right after `@import "shadcn/tailwind.css";`:

   ```css
   @import "./themes/<name>.css";
   ```

4. Add the name to `THEMES` in `src/client/themes/index.ts`.
5. Run the contrast check and fix every `FAIL`.
6. Look at it: open `http://localhost:5173/?theme=<name>#/filaments` or pick it in the Theme control on `#/design`. Check 390 px and 1440 px, `#/filaments`, `#/locations`, `#/printers`, a sheet, a toast and `#/design`.

### Example: Blueprint

`src/client/themes/blueprint.css` keeps Corbel's shape and swaps warm greys for cool slate with a navy ink (`#16243a`), slightly deeper status colors, and its own glow blobs. It sets the whole Required contract and leaves radii, shadows, fonts and status ramps alone.

```css
:root[data-theme="blueprint"] {
  color-scheme: light;
  --color-canvas: #eceff3;
  --color-ink: #16243a;
  --primary: #16243a;
  --primary-foreground: #f4f6f9;
  --canvas-glow-1: #dbe1e9;
}
```

(Excerpt; the file sets every Required variable.)

## Switching themes

`src/client/themes/index.ts` exports:

| Export | What it does |
|---|---|
| `THEMES` | `['corbel', 'blueprint']` |
| `ThemeName`, `isThemeName(value)` | The union type and its guard |
| `applyTheme(name, root?)` | Sets `data-theme` on `<html>` (removes it for `corbel`) and saves the choice in `localStorage` under `workshop-theme` |
| `storedTheme()` | The saved theme, or `corbel` |
| `initTheme(search?)` | Applies `?theme=<name>` when present, otherwise the saved theme; returns the name |

`src/client/main.tsx` calls `initTheme()` before `createRoot(...)`, so `?theme=<name>` and the saved choice apply before React renders. The Theme control at the top of `#/design` (`DesignSystem.tsx`) lists `THEMES` and calls `applyTheme`; the choice survives a reload. An unknown `?theme=` value falls back to the saved theme.

## Contrast

Every skin must meet WCAG 2.2 AA:

- 4.5:1 for body text and small labels ([1.4.3 Contrast (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)).
- 3:1 for focus rings, control boundaries and icons that carry meaning ([1.4.11 Non-text Contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)).

Check it with the script, which reads `index.css` and every theme file, composites translucent colors over `--color-canvas`, and exits 1 on any failure:

```sh
node src/client/themes/check-contrast.mjs
```

Results today:

| Pair | Corbel | Blueprint | Needs |
|---|---|---|---|
| `color-ink` on `color-canvas` | 16.27 | 13.51 | 4.5 |
| `color-ink` on `color-surface` | 18.25 | 15.17 | 4.5 |
| `color-ink` on `color-subtle` | 17.31 | 14.39 | 4.5 |
| `color-ink` on `glass` | 17.82 | 14.82 | 4.5 |
| `color-faint` on `color-canvas` | 5.23 | 5.11 | 4.5 |
| `color-faint` on `color-surface` | 5.87 | 5.74 | 4.5 |
| `muted-foreground` on `color-canvas` | 7.14 | 7.05 | 4.5 |
| `muted-foreground` on `color-surface` | 8.01 | 7.91 | 4.5 |
| `muted-foreground` on `muted` | 6.95 | 6.91 | 4.5 |
| `foreground` on `background` | 16.27 | 13.51 | 4.5 |
| `card-foreground` on `card` | 18.25 | 15.17 | 4.5 |
| `popover-foreground` on `popover` | 18.25 | 15.17 | 4.5 |
| `primary-foreground` on `primary` | 17.31 | 14.39 | 4.5 |
| `secondary-foreground` on `secondary` | 14.69 | 12.29 | 4.5 |
| `accent-foreground` on `accent` | 15.84 | 13.25 | 4.5 |
| `color-subtle` on `color-ink` | 17.31 | 14.39 | 4.5 |
| `color-on-ink-soft` on `color-ink` | 15.40 | 13.01 | 4.5 |
| `color-on-ink-muted` on `color-ink` | 11.28 | 8.76 | 4.5 |
| `color-up` on `color-up-soft` | 4.67 | 4.85 | 4.5 |
| `color-warn` on `color-warn-soft` | 5.17 | 5.44 | 4.5 |
| `color-down` on `color-down-soft` | 4.58 | 4.74 | 4.5 |
| `color-danger` on `color-danger-soft` | 4.58 | 4.74 | 4.5 |
| `color-up` on `color-surface` | 5.57 | 5.88 | 4.5 |
| `color-warn` on `color-surface` | 6.02 | 6.44 | 4.5 |
| `color-down` on `color-surface` | 5.59 | 5.89 | 4.5 |
| `color-ink` on `color-raised` | 18.73 | 15.58 | 4.5 |
| `color-ink` on `color-well-hover` | 14.42 | 12.06 | 4.5 |
| `secondary-foreground` on `color-secondary-hover` | 12.35 | 10.52 | 4.5 |
| `destructive-foreground` on `destructive` | 5.74 | 6.05 | 4.5 |
| `destructive-foreground` on `color-destructive-hover` | 8.43 | 8.43 | 4.5 |
| `destructive-foreground` on `color-danger` | 5.74 | 6.05 | 4.5 |
| `color-on-ink-up` on `color-ink` | 11.00 | 9.15 | 3 |
| `ring` on `color-canvas` | 16.27 | 13.51 | 3 |
| `ring` on `color-surface` | 18.25 | 15.17 | 3 |

Spot-check anything the script does not cover in Chrome DevTools: inspect the text, open the color swatch in Styles, and read the contrast ratio line (AA and AAA marks). Glass panes are translucent, so check them over the real background, not over white.

Known gap, in both skins: `--color-line-strong` and `--input` (form control edges) are about 1.4:1 against the canvas. Inputs rely on their fill and label instead. A skin may raise them; the checker does not gate them.

## Dark skins

The kit components in `components/ui/` read only roles, except the `bg-black/10` overlays of the unused `dialog.tsx` and `alert-dialog.tsx` ([components-api.md](components-api.md#ranked-improvements) item 8), and the Toaster follows the skin's `color-scheme`, so a dark skin sets `--color-raised`, `--color-track`, the hover roles, `--destructive-foreground` and `--color-on-ink-up` instead of redefining Tailwind's `white`. `src/tests/themes.test.ts` fails if a kit component gains a palette literal. App screens still hardcode light values (`bg-white`, `bg-black/…`, the zinc scale in `MaintenancePanel.tsx`, `StockTiles.tsx` SVG strokes, `SpoolQrModal.tsx`). Move those onto roles first, then build the dark skin. For dark values: no pure black, lighter surfaces for higher elevation, `color-scheme: dark`.

## Proof that the default look did not change

The token layer change only replaced literals with variables of the same value. Full-page screenshots of `#/filaments` with seeded data, before and after the change, compared pixel by pixel:

| Width | Pixels | Different |
|---|---|---|
| 390 | 935,220 | 0 |
| 1440 | 1,792,800 | 0 |

With `data-theme="blueprint"` the same 1440 page differs in 1,708,110 pixels, so the override path is live.

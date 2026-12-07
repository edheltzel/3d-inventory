# Component API

The UI kit in `src/client/components/ui/`: shadcn/ui components on React Aria Components (style `aria-nova` in `components.json`), restyled onto the Corbel tokens in `src/client/index.css`. The live gallery is `#/design` (`src/client/components/DesignSystem.tsx`). Visual rules live in `DESIGN.md`; this file is the API reference. To build a skin for the app, read [theming.md](theming.md).

Every example below is copied from a real call site, named as `path:line`. Components used only in the gallery say so.

## Conventions

- **Import path.** `@/components/ui/<file>` (alias in `components.json` and `tsconfig.json`). App code also uses relative imports such as `./ui/button`.
- **React Aria props, not DOM props.** Interactive parts take `onPress`, `isDisabled`, `isSelected`, `onChange(value)`, `isInvalid`, `autoFocus`. `onClick` and `disabled` do not exist on `Button`, `Toggle`, `Checkbox` or `Switch`. Plain-DOM parts (`Input`, `Textarea`, `NativeSelect`, `Card`, the `*Header`/`*Footer` slots) take normal DOM props.
- **`className` merges.** Every part runs its classes through `cn` (`src/client/lib/utils.ts`), built with `createCn` from the `cn` package. It knows the custom token groups (`text-2xs`, `text-label`, `text-figure`, `shadow-pane`, `shadow-pill`, `shadow-pill-ink`, `shadow-hairline`, `shadow-float`, `rounded-dock`), so a caller class like `text-2xs` replaces `text-xs` instead of sitting beside it. On React Aria parts that render state (`Checkbox`, `Switch`, `Input`), `className` may also be a function of the render state; the part wraps it with `composeRenderProps`.
- **`data-slot` on every part.** Style a part from a parent with `*:data-[slot=card-title]:...` or `has-data-[slot=...]` instead of adding props.
- **State is in data attributes.** React Aria sets `data-selected`, `data-disabled`, `data-pressed`, `data-focus-visible`, `data-entering`, `data-exiting`, `data-placement`. Tailwind reads them as `data-selected:`, `pressed:` and so on (variants from `shadcn/tailwind.css`).
- **Variants are cva.** `buttonVariants`, `toggleVariants`, `badgeVariants`, `tabsListVariants` are exported so a link or a non-button element can look like the component.

## Actions

### Button

`button.tsx` exports `Button`, `LinkButton`, `buttonVariants`.

| Prop | Type | Default | Notes |
|---|---|---|---|
| `variant` | `default` `outline` `secondary` `ghost` `destructive` `link` | `default` | `default` is the ink pill for the one main action; `outline` is glass for the rest; `ghost` for icon buttons |
| `size` | `default` 40px, `xs` 32, `sm` 36, `lg` 44, `icon` 40, `icon-xs` 28, `icon-sm` 36, `icon-lg` 44 | `default` | `icon*` sizes are square |
| `onPress` | `(e: PressEvent) => void` | | Use instead of `onClick` |
| `isDisabled` | `boolean` | | Fades to 50% and drops pointer events |
| `type` | `button` `submit` `reset` | `button` | `submit` works inside a `<form>` |
| `slot` | `string` | | `close` inside dialogs, `remove` inside tags |
| `className` | `string` | | Merged last |

`LinkButton` takes the same `variant` and `size` plus React Aria `LinkProps` (`href`, `target`, `onPress`).

States: hover (per variant), pressed (`scale-[0.98]`), focus-visible (1.5px ink outline, 3px offset), disabled.

```tsx
// src/client/components/LocationManager.tsx:130
<Button isDisabled={busy || !name.trim()} onPress={() => void save()} size="lg">
```

```tsx
// src/client/components/BarcodeScanModal.tsx:136
<Button onPress={onClose} aria-label="Close" variant="ghost" size="icon-sm">
  <X className="h-4 w-4" />
</Button>
```

Do: one `default` button per view; give every icon-only button an `aria-label`.
Don't: `<Button onClick={...}>` (ignored by React Aria) or a bare `<button className="rounded-xl bg-zinc-900 ...">` that re-draws the primary look (`SpoolQrModal.tsx:93` does this today).

### Toggle

`toggle.tsx` exports `Toggle`, `toggleVariants`. A React Aria `ToggleButton`: a pill chip for one small choice.

| Prop | Type | Default |
|---|---|---|
| `variant` | `default` (on a well) `outline` (glass, on white) | `default` |
| `size` | `default` 36px, `sm` 32, `lg` 40 | `default` |
| `isSelected` / `defaultSelected` | `boolean` | |
| `onChange` | `(isSelected: boolean) => void` | |
| `isDisabled` | `boolean` | |

Selected is an ink pill (`data-selected`).

```tsx
// src/client/components/FilamentFormModal.tsx:412
<Toggle
  key={b}
  onChange={() => setBrand(b)}
  isSelected={brand.toLowerCase() === b.toLowerCase()} size="sm"
>
  {b}
</Toggle>
```

```tsx
// src/client/components/MaintenancePanel.tsx:209
<Toggle
  onChange={() => setShowHistory((v) => !v)}
  isSelected={showHistory} variant="outline" size="sm"
>
```

Do: drive a row of chips from one state value, as above.
Don't: use a row of `Toggle` for an exclusive choice that needs arrow-key navigation; use `ToggleGroup` with `selectionMode="single"`.

### ToggleGroup

`toggle-group.tsx` exports `ToggleGroup`, `ToggleGroupItem`. Installed, not used by the app yet.

| Part | Props |
|---|---|
| `ToggleGroup` | React Aria `ToggleButtonGroupProps` (`selectionMode` `single` or `multiple`, `selectedKeys`, `onSelectionChange`, `disallowEmptySelection`) plus `variant`, `size` (from `toggleVariants`), `spacing` (default `2`), `orientation` (`horizontal` default, `vertical`) |
| `ToggleGroupItem` | `ToggleButtonProps` (`id` is the key) plus `variant`, `size` |

Planned use: the material chips in `FilamentFormModal.tsx`.

### Segmented

`Segmented.tsx` exports `Segmented<T>`: the one custom control, a sliding white pill over a well.

| Prop | Type | Notes |
|---|---|---|
| `label` | `string` | Becomes `aria-label` on the group (required) |
| `value` | `T extends string` | Selected option |
| `options` | `{ value: T; label: ReactNode; name?: string }[]` | `name` is the `aria-label` for icon-only options |
| `onChange` | `(value: T) => void` | |
| `className` | `string` | Joined, not merged with `cn` |

```tsx
// src/client/components/FilamentList.tsx:261
<Segmented label="Layout" className="hidden shrink-0 sm:block" value={viewMode} onChange={setViewMode} options={[
  { value: 'list', name: 'List view', label: <List className="h-4 w-4" aria-hidden="true" /> },
  { value: 'grid', name: 'Grid view', label: <LayoutGrid className="h-4 w-4" aria-hidden="true" /> },
]} />
```

Do: give icon-only options a `name`.
Don't: pass a `className` that conflicts with `well rounded-full p-1`; it is concatenated, so both classes apply.

## Forms

### Input, Textarea

`input.tsx` exports `Input` (React Aria `Input`); `textarea.tsx` exports `Textarea` (React Aria `TextArea`). Both take every DOM input or textarea prop. 40px tall, radius 14 (`rounded-lg`), glass fill, 1px inset ring, ink ring on focus, red ring when `aria-invalid`.

```tsx
// src/client/components/FilamentFormModal.tsx:401
<Input
  id="filament-brand"
  type="text"
  required
  value={brand}
  onChange={(e) => setBrand(e.target.value)}
```

```tsx
// src/client/components/ImportListModal.tsx:75
<Textarea
  value={text}
  onChange={(e) => {
    setText(e.target.value);
    setColumnMap(null);
  }}
  rows={6}
```

Do: pair with a `<label htmlFor>` or `FieldLabel`; use `aria-label` only when there is no visible label (`BarcodeScanModal.tsx:155`).
Don't: use the placeholder as the label.

### NativeSelect

`native-select.tsx` exports `NativeSelect`, `NativeSelectOption`, `NativeSelectOptGroup`. A real `<select>` with a chevron; preferred in forms on phones.

| Prop | Type | Notes |
|---|---|---|
| `size` | `default` `sm` | |
| `className` | `string` | Goes on the wrapper `div` |
| `selectClassName` | `string` | Goes on the `<select>` |
| ...rest | `<select>` props | `value`, `onChange(event)`, `disabled`, `aria-invalid` |

```tsx
// src/client/components/BarcodeScanModal.tsx:168
<NativeSelect selectClassName="px-3 capitalize" value={cadence}
  onChange={(event) => {
    const selected = OFD_REFRESH_INTERVALS.find((interval) => interval === event.target.value);
```

Do: put padding and text classes on `selectClassName`, width and margin on `className`.
Don't: style options; `NativeSelectOption` uses the system `Canvas` colors on purpose.

### Select

`select.tsx` exports `Select`, `SelectTrigger`, `SelectValue`, `SelectContent`, `SelectPopover`, `SelectList`, `SelectItem`, `SelectGroup`, `SelectLabel`, `SelectSeparator`, `SelectInput`, `SelectEmpty`. A React Aria `Select` with a popover listbox. Gallery only.

| Part | Key props |
|---|---|
| `Select` | `selectedKey` / `defaultSelectedKey`, `onSelectionChange`, `isDisabled`, `isInvalid`, `selectionMode` |
| `SelectTrigger` | `size` `default` or `sm`; renders the chevron |
| `SelectContent` | `placement` (`bottom`), `offset` (4), `crossOffset` (0); wraps a list |
| `SelectItem` | `id` (the key), `textValue` when children are not a string |

```tsx
// src/client/components/DesignSystem.tsx:166
<Select className="flex w-full flex-col gap-2" defaultSelectedKey="petg">
  <Label>Material</Label>
  <SelectTrigger>
    <SelectValue />
  </SelectTrigger>
  <SelectContent>
    <SelectItem id="pla">PLA</SelectItem>
```

Don't: reach for `Select` in a phone form; `NativeSelect` gets the system picker.

### Combobox, InputGroup

`combobox.tsx` (React Aria `ComboBox`: `Combobox`, `ComboboxInput`, `ComboboxContent`, `ComboboxList`, `ComboboxItem`, `ComboboxGroup`, `ComboboxLabel`, `ComboboxCollection`, `ComboboxEmpty`, `ComboboxSeparator`, `ComboboxChips`, `ComboboxChip`, `ComboboxChipList`, `ComboboxChipsInput`, `ComboboxTrigger`, `ComboboxValue`, `useComboboxAnchor`) and `input-group.tsx` (`InputGroup`, `InputGroupAddon` with `align` `inline-start` `inline-end` `block-start` `block-end`, `InputGroupButton` with `size` `xs` `sm` `icon-xs` `icon-sm`, `InputGroupText`, `InputGroupInput`, `InputGroupTextarea`) are installed for new work and not used by the app or the gallery. `ComboboxInput` takes `showTrigger` (default `true`) and `showClear` (default `false`). Planned use: brand search in the spool form.

### Field, Label

`field.tsx` exports `Field`, `FieldLabel`, `FieldDescription`, `FieldError`, `FieldGroup`, `FieldLegend`, `FieldSeparator`, `FieldSet`, `FieldContent`, `FieldTitle`. `label.tsx` exports `Label` (React Aria `Label`).

| Part | Props |
|---|---|
| `Field` | `orientation` `vertical` (default) `horizontal` `responsive` |
| `FieldLegend` | `variant` `legend` (default) `label` |
| `FieldError` | `errors?: { message?: string }[]`; renders a list when there are several |
| `Label` | `htmlFor`; outside a React Aria field it clears the label context so it links by `htmlFor` |

```tsx
// src/client/components/DesignSystem.tsx:154
<Field>
  <FieldLabel htmlFor="ds-brand">Brand</FieldLabel>
  <Input id="ds-brand" placeholder="Bambu Lab" />
  <FieldDescription>As printed on the spool label.</FieldDescription>
</Field>
```

### Checkbox

`checkbox.tsx` exports `Checkbox` (React Aria `Checkbox`). Children are the label. Props: `isSelected` / `defaultSelected`, `onChange(isSelected)`, `isIndeterminate`, `isDisabled`, `isInvalid`. Fills ink when on; shows a minus when indeterminate.

```tsx
// src/client/components/FilamentFormModal.tsx:663
<Checkbox
  isSelected={confirmOccupiedPrinter}
  onChange={setConfirmOccupiedPrinter}
  className="items-start rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"
>
```

### Switch

`switch.tsx` exports `Switch` (React Aria `Switch`). Props: `size` `default` (24px track) or `sm` (20px), `isSelected` / `defaultSelected`, `onChange`, `isDisabled`. Children are the label. Gallery only.

```tsx
// src/client/components/DesignSystem.tsx:148
<Switch defaultSelected>Recurring task</Switch>
```

Do: use a switch for a setting that takes effect at once; use a checkbox inside a form that is saved later.

## Overlays

### Sheet

`sheet.tsx` exports `Sheet`, `SheetHeader`, `SheetFooter`, `SheetTitle`, `SheetDescription`, `type SheetProps`. The app's modal: a bottom sheet on phones, centered on larger screens, a right-hand side panel with `side`. Always open while mounted; the caller mounts it conditionally.

| Prop | Type | Default | Notes |
|---|---|---|---|
| `onClose` | `() => void` | required | Called on Escape and backdrop press |
| `label` | `string` | | `aria-label` when there is no visible title |
| `labelledBy` | `string` | | id of the visible title; prefer this |
| `role` | `dialog` `alertdialog` | `dialog` | `alertdialog` turns off backdrop and Escape dismiss |
| `side` | `boolean` | `false` | Right-hand panel from `sm` up |
| `className` | `string` | | Goes on the modal panel |

Slots: `SheetHeader` (bordered top row), `SheetTitle` (React Aria `Heading` with `slot="title"`, 22px semibold), `SheetDescription`, `SheetFooter` (bordered bottom row with safe-area padding).

```tsx
// src/client/components/BarcodeScanModal.tsx:131
<Sheet label="Scan a barcode or label" className="max-w-md rounded-t-2xl p-5 sm:rounded-2xl" onClose={onClose}>
```

```tsx
// src/client/components/DesignSystem.tsx:244
<Sheet side labelledBy="ds-sheet-title" onClose={() => setSheetOpen(false)}>
  <SheetHeader>
    <div>
      <SheetTitle id="ds-sheet-title">Edit spool</SheetTitle>
      <SheetDescription>Check the spool label for brand, color, and material.</SheetDescription>
    </div>
  </SheetHeader>
  <div className="flex-1 overflow-y-auto p-5 text-sm">Form content</div>
  <SheetFooter className="justify-end">
```

Do: give every sheet either `labelledBy` (with a visible `SheetTitle`) or `label`.
Don't: re-draw the header with a raw `<h2>` and border classes (`FilamentFormModal.tsx:351`, `CameraCaptureModal.tsx:214`); use `SheetHeader` and `SheetTitle`.

### useConfirm

`useConfirm.tsx` exports `useConfirm()`, which returns `{ confirm, dialog }`. `confirm(title, body, action = 'Delete')` resolves to `true` or `false`. Render `dialog` once in the component. It is an `alertdialog` sheet with Cancel focused first and a `destructive` action button.

```tsx
// src/client/App.tsx:31
const { confirm, dialog: confirmDialog } = useConfirm();
```

```tsx
// src/client/components/LocationManager.tsx:71
if (busy || !(await confirm(`Remove ${node.name}?`, `“${node.path}”${node.children.length ? ' and its sublocations' : ''} will be removed. No spools will be deleted.`, 'Remove'))) return;
```

Do: say what will be lost in `body`, and name the verb in `action`.
Don't: use it for a non-destructive question; the action is always red.

### Dialog, AlertDialog

`dialog.tsx` (`Dialog`, `DialogTrigger`, `DialogOverlay`, `DialogHeader`, `DialogFooter`, `DialogTitle`, `DialogDescription`, `DialogClose`) and `alert-dialog.tsx` (`AlertDialog`, `AlertDialogTrigger`, `AlertDialogContent`, `AlertDialogHeader`, `AlertDialogFooter`, `AlertDialogMedia`, `AlertDialogTitle`, `AlertDialogDescription`, `AlertDialogAction`, `AlertDialogCancel`, `AlertDialogOverlay`) are the stock shadcn modals. `Dialog` takes `showCloseButton` (default `true`) and `isDismissable` (default `true`); `AlertDialog` takes `size` `default` or `sm`. Not used by the app: `Sheet` and `useConfirm` cover both jobs.

### Toaster

`sonner.tsx` exports `Toaster`, mounted once in `App.tsx:396`. Callers import `toast` from `sonner` directly. Ink pill, bottom center (96px up on phones), 3.4 s; errors use the `danger` fill.

```tsx
// src/client/App.tsx:76
toast.success(message);
// src/client/App.tsx:79
toast.error(message, { duration: Infinity, closeButton: true });
```

Do: keep errors on screen (`duration: Infinity`) with a close button.
Don't: mount a second `Toaster`.

### Tooltip

`tooltip.tsx` exports `TooltipTrigger` (`delay`, default `0`) and `Tooltip` (`placement` `top`, `offset` 4, `crossOffset` 0). The first child of `TooltipTrigger` is the trigger, wrapped in React Aria `Focusable`; the second is the `Tooltip`.

```tsx
// src/client/components/DesignSystem.tsx:236
<TooltipTrigger>
  <Button variant="ghost" size="icon" aria-label="Spool QR label"><QrCode /></Button>
  <Tooltip>Spool QR label</Tooltip>
</TooltipTrigger>
```

Don't: put the only name of a control in a tooltip; the button still needs `aria-label`.

### DropdownMenu

`dropdown-menu.tsx` exports `DropdownMenuTrigger`, `DropdownMenu` (the popover and menu; `placement` `bottom start`, `offset` 4), `DropdownMenuItem` (`variant` `default` or `destructive`, `inset`, `onAction`), `DropdownMenuGroup`, `DropdownMenuLabel`, `DropdownMenuSeparator`, `DropdownMenuShortcut`, `DropdownMenuSub`, `DropdownMenuSubTrigger`, `DropdownMenuSubContent`. Menus with `selectionMode` `single` or `multiple` show a check.

```tsx
// src/client/components/DesignSystem.tsx:227
<DropdownMenuTrigger>
  <Button variant="outline">Spool actions</Button>
  <DropdownMenu>
    <DropdownMenuItem>Edit</DropdownMenuItem>
    <DropdownMenuItem>Print QR label</DropdownMenuItem>
    <DropdownMenuSeparator />
    <DropdownMenuItem variant="destructive">Delete</DropdownMenuItem>
  </DropdownMenu>
</DropdownMenuTrigger>
```

## Display

### Badge

`badge.tsx` exports `Badge`, `badgeVariants`. `variant`: `default` (ink), `secondary`, `destructive` (tinted red), `outline`, `ghost`, `link`. `render` lets a link carry the badge classes. Gallery only.

```tsx
// src/client/components/DesignSystem.tsx:186
<Badge>Loaded</Badge>
<Badge variant="secondary">PLA</Badge>
<Badge variant="outline">1.75 mm</Badge>
<Badge variant="destructive">Overdue</Badge>
```

### Card

`card.tsx` exports `Card` (`size` `default` or `sm`), `CardHeader`, `CardTitle`, `CardDescription`, `CardAction`, `CardContent`, `CardFooter`. Plain `div`s. App surfaces use the `pane` utility instead; `Card` is for new work.

```tsx
// src/client/components/DesignSystem.tsx:203
<Card>
  <CardHeader>
    <CardTitle>Bambu Lab Jade White</CardTitle>
    <CardDescription>PLA Basic · Garage › Shelf A</CardDescription>
  </CardHeader>
  <CardContent className="text-sm">820 g of 1 kg left</CardContent>
</Card>
```

### Tabs

`tabs.tsx` exports `Tabs`, `TabsList` (`variant` `default` pill track or `line`), `TabsTrigger`, `TabsContent`, `tabsListVariants`. React Aria `Tabs`: `selectedKey` / `defaultSelectedKey`, `onSelectionChange`; each `TabsTrigger` and `TabsContent` pair shares an `id`.

```tsx
// src/client/components/DesignSystem.tsx:210
<Tabs>
  <TabsList>
    <TabsTrigger id="tasks">Tasks</TabsTrigger>
    <TabsTrigger id="history">History</TabsTrigger>
  </TabsList>
  <TabsContent id="tasks" className="pt-3 text-sm">Clean the build plate in 3 days.</TabsContent>
```

### Progress, Skeleton, Separator

- `progress.tsx`: `Progress` (React Aria `ProgressBar`: `value`, `minValue`, `maxValue`, `isIndeterminate`, `valueLabel`, `aria-label`) draws its own track; put `ProgressLabel` and `ProgressValue` inside as children. `ProgressTrack` and `ProgressIndicator` are exported for custom bars.
- `skeleton.tsx`: `Skeleton`, a pulsing `muted` block; size it with classes.
- `separator.tsx`: `Separator` (React Aria), `orientation` `horizontal` (default) or `vertical`.

```tsx
// src/client/components/DesignSystem.tsx:191
<Progress aria-label="Remaining filament" value={63} className="mt-5 max-w-sm" />
<div className="mt-5 flex items-center gap-3">
  <Skeleton className="size-10 rounded-full" />
```

## Improving the library

### Adding a component

1. `npx shadcn@latest add <name>` from the repo root. `components.json` sets `style: aria-nova`, so the CLI fetches the React Aria version into `src/client/components/ui/<name>.tsx` and adds its packages.
2. Check the diff of `src/client/index.css`: the CLI can append tokens to `:root` and `@theme inline`. Keep only new roles, and give each a Corbel value (see [theming.md](theming.md)).
3. Restyle onto tokens: radius from the scale (`rounded-lg` inputs, `rounded-full` pills, `rounded-2xl` panes), `ink`, `glass`, `well`, `line`, the shadcn roles, `ease-expo`. No hex values, no `bg-white`, no new `zinc-*`.
4. Add it to `#/design` (`DesignSystem.tsx`) and to this file, with a real call site.
5. macOS trap: the file system is case-insensitive. `npx shadcn@latest add sheet` writes `sheet.tsx`, which is the same file as a custom `Sheet.tsx`, so the stock component silently replaces the app's modal. Before adding a name that may already exist (`sheet`, `toggle`, `select`), check `ls src/client/components/ui`, start from a clean `git status` for that file, and review `git diff` on it after the add. Pass `--dry-run` or `--diff` first to see what the CLI would write.

### Conventions

- File names are kebab-case like the shadcn originals. `Segmented.tsx` and `useConfirm.tsx` are the two exceptions.
- One file per component family; export the parts in a single `export { ... }` at the bottom.
- Props spread last so callers can override `data-slot` attributes only when they mean to.
- Use React Aria primitives for anything interactive; keep the DOM-only parts as plain elements.
- No comments, no em dashes in copy.

### Ranked improvements

1. **Literal colors inside kit components block themes.** `button.tsx:17` `hover:bg-white`, `button.tsx:18` `hover:bg-zinc-300`, `button.tsx:20` `text-white hover:bg-red-800`, `toggle.tsx:14` `hover:bg-white`, `switch.tsx:32` `bg-zinc-300`, `switch.tsx:36` `bg-white`, `Segmented.tsx:38` `bg-white`, `sonner.tsx:41` `!text-white`, `sonner.tsx:42` `text-emerald-400`. Map each to a role (`surface`, `secondary` hover, `destructive-foreground`, `up`). Until then a dark theme has to redefine `--color-white`.
2. **`font-heading` is not a token.** `card.tsx:40`, `dialog.tsx:148`, `alert-dialog.tsx:149` use `font-heading`, but no `--font-heading` exists in `index.css`, so the class does nothing. Add `--font-heading: var(--font-sans)` to `@theme` or drop the class.
3. **Toaster is pinned to light.** `sonner.tsx:7` sets `theme="light"`; read it from the active theme so toasts follow a dark skin.
4. **Sheet has no close part.** Every caller hand-rolls a ghost `X` button (`BarcodeScanModal.tsx:136`, `ImportListModal.tsx:70`, `FilamentFormModal.tsx:364`). Add `SheetClose` (a `Button slot="close"`), and use `SheetHeader`/`SheetTitle` in `FilamentFormModal.tsx:351` and `CameraCaptureModal.tsx:214`.
5. **Sheet has no exit animation.** `sheet.tsx` is always `isOpen` and callers unmount it, so `data-exiting` never runs. Let `Sheet` take `isOpen`/`onOpenChange` and stay mounted.
6. **Hand-rolled controls duplicate kit parts.** 20 raw `<button>` elements outside the kit, for example `SpoolQrModal.tsx:93` (a full primary button), `LocationDetail.tsx:48`, `LocationManager.tsx:98`. They miss `pressed` scale and the shared focus ring.
7. **Segmented is not a radio group.** `Segmented.tsx:36` uses `role="group"` with `aria-pressed` buttons, so arrow keys do nothing. Build it on React Aria `ToggleButtonGroup` with `selectionMode="single"` (or `RadioGroup`) and keep the sliding pill.
8. **No pending state on Button.** React Aria `Button` supports `isPending`; `button.tsx` has no `pending:` style, so callers swap labels by hand ("Saving…"). Add a spinner slot and `pending:` opacity.
9. **Missing invalid styles.** `switch.tsx` and `toggle.tsx` have no invalid state; `Checkbox` has one. Forms that need a required switch cannot show it.
10. **Progress animates width with `transition-all`.** `progress.tsx` `ProgressIndicator` sets `width` and `transition-all`. Use `transform: scaleX()` and list the property; indeterminate has no motion at all.
11. **Two modal systems.** `dialog.tsx` and `alert-dialog.tsx` overlap with `Sheet` and `useConfirm` and are unused; their overlays use `bg-black/10` (`dialog.tsx:53`, `alert-dialog.tsx:36`) where the sheet uses the blur backdrop. Remove them or make `Sheet` the base for both.
12. **Duplicate `no-scrollbar`.** `index.css:209-216` defines `.no-scrollbar`, which `shadcn/tailwind.css` already ships as `@utility no-scrollbar`. Remove the local copy.
13. **`body` sets its colors twice.** `index.css:145-146` set `background` and `color`, then `index.css:152` applies `bg-background text-foreground`. Keep the `@apply` line only.
14. **Dead `dark:` classes.** `index.css:6` declares the `dark` variant and `badge.tsx` uses `dark:` classes, but nothing sets `.dark`. Either drive `.dark` from the theme picker or drop the variant.

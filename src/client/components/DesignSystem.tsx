import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Package, Pencil, QrCode, Trash2 } from 'lucide-react';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Checkbox } from './ui/checkbox';
import { DropdownMenu, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from './ui/dropdown-menu';
import { Field, FieldDescription, FieldLabel } from './ui/field';
import { Input } from './ui/input';
import { NativeSelect, NativeSelectOption } from './ui/native-select';
import { Label } from './ui/label';
import { Progress } from './ui/progress';
import { Segmented } from './ui/Segmented';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Separator } from './ui/separator';
import { Sheet, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from './ui/sheet';
import { Skeleton } from './ui/skeleton';
import { Switch } from './ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';
import { Textarea } from './ui/textarea';
import { Toaster } from './ui/sonner';
import { Toggle } from './ui/toggle';
import { Tooltip, TooltipTrigger } from './ui/tooltip';
import { useConfirm } from './ui/useConfirm';
import { THEMES, applyTheme, storedTheme, type ThemeName } from '../themes';

const COLORS = [
  ['canvas', 'Page'],
  ['surface', 'Sheets, cards'],
  ['ink', 'Text, primary'],
  ['muted-foreground', 'Secondary text'],
  ['faint', 'Hints'],
  ['secondary', 'Quiet fill'],
  ['up', 'In stock, done'],
  ['warn', 'Low, due soon'],
  ['down', 'Overdue, delete'],
] as const;

const RADII = [
  ['sm', 'rounded-sm'],
  ['md', 'rounded-md'],
  ['lg', 'rounded-lg'],
  ['xl', 'rounded-xl'],
  ['2xl', 'rounded-2xl'],
  ['3xl', 'rounded-3xl'],
] as const;
const MATERIALS = ['PLA', 'PETG', 'ABS', 'TPU'] as const;

const RAC = 'https://react-aria.adobe.com/';
const SHADCN = 'https://ui.shadcn.com/docs/components/aria/';
const APG_BUTTON = 'https://www.w3.org/WAI/ARIA/apg/patterns/button/';

const PRIMITIVES: { name: string; file: string; parts: (readonly [string, string])[]; shadcn?: string; uses: string }[] = [
  { name: 'Button', file: 'button', parts: [['Button', `${RAC}Button`], ['Link', `${RAC}Link`]], shadcn: 'button', uses: 'Every screen' },
  { name: 'Toggle', file: 'toggle', parts: [['ToggleButton', `${RAC}ToggleButton`]], shadcn: 'toggle', uses: 'Spool and printer forms, maintenance' },
  { name: 'ToggleGroup', file: 'toggle-group', parts: [['ToggleButtonGroup', `${RAC}ToggleButtonGroup`]], shadcn: 'toggle-group', uses: 'Not used yet' },
  { name: 'Segmented', file: 'Segmented', parts: [['button + aria-pressed', APG_BUTTON]], uses: 'Filament filters' },
  { name: 'Checkbox', file: 'checkbox', parts: [['Checkbox', `${RAC}Checkbox`]], shadcn: 'checkbox', uses: 'Spool form' },
  { name: 'Switch', file: 'switch', parts: [['Switch', `${RAC}Switch`]], shadcn: 'switch', uses: 'This page' },
  { name: 'Input', file: 'input', parts: [['Input', `${RAC}TextField`]], shadcn: 'input', uses: 'Forms, search, scan, maintenance' },
  { name: 'Textarea', file: 'textarea', parts: [['TextArea', `${RAC}TextField`]], shadcn: 'textarea', uses: 'Spool and printer forms, import' },
  { name: 'Label', file: 'label', parts: [['Label', `${RAC}TextField`]], shadcn: 'label', uses: 'Field, this page' },
  { name: 'Field', file: 'field', parts: [], shadcn: 'field', uses: 'This page' },
  { name: 'NativeSelect', file: 'native-select', parts: [['<select>', 'https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/select']], shadcn: 'native-select', uses: 'Forms, filters, scan, import' },
  { name: 'Select', file: 'select', parts: [['Select', `${RAC}Select`], ['ListBox', `${RAC}ListBox`], ['Popover', `${RAC}Popover`]], shadcn: 'select', uses: 'This page' },
  { name: 'Combobox', file: 'combobox', parts: [['ComboBox', `${RAC}ComboBox`], ['TagGroup', `${RAC}TagGroup`]], shadcn: 'combobox', uses: 'Not used yet' },
  { name: 'InputGroup', file: 'input-group', parts: [['Group', `${RAC}Group`]], shadcn: 'input-group', uses: 'Select, Combobox' },
  { name: 'DropdownMenu', file: 'dropdown-menu', parts: [['Menu', `${RAC}Menu`], ['Popover', `${RAC}Popover`]], shadcn: 'dropdown-menu', uses: 'This page' },
  { name: 'Sheet', file: 'sheet', parts: [['ModalOverlay, Modal, Dialog', `${RAC}Modal`]], shadcn: 'sheet', uses: 'Every editor, scanner and QR sheet' },
  { name: 'useConfirm', file: 'useConfirm', parts: [['Dialog role alertdialog', `${RAC}Modal`]], uses: 'Delete in locations, maintenance, app' },
  { name: 'Dialog, AlertDialog', file: 'dialog', parts: [['DialogTrigger, Modal, Dialog', `${RAC}Modal`]], shadcn: 'dialog', uses: 'Not used yet' },
  { name: 'Tabs', file: 'tabs', parts: [['Tabs', `${RAC}Tabs`]], shadcn: 'tabs', uses: 'This page' },
  { name: 'Tooltip', file: 'tooltip', parts: [['TooltipTrigger, Tooltip', `${RAC}Tooltip`]], shadcn: 'tooltip', uses: 'This page' },
  { name: 'Progress', file: 'progress', parts: [['ProgressBar', `${RAC}ProgressBar`]], shadcn: 'progress', uses: 'This page' },
  { name: 'Separator', file: 'separator', parts: [['Separator', `${RAC}Separator`]], shadcn: 'separator', uses: 'Field, this page' },
  { name: 'Badge, Card, Skeleton', file: 'badge', parts: [], shadcn: 'badge', uses: 'This page' },
  { name: 'Toaster', file: 'sonner', parts: [['Sonner', 'https://sonner.emilkowal.ski/toaster']], shadcn: 'sonner', uses: 'App shell' },
];


function Section({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <section className="pane p-5 sm:p-6">
      <h2 className="text-lg font-semibold tracking-[-0.02em]">{title}</h2>
      <p className="mt-0.5 mb-5 text-xs text-muted-foreground">{note}</p>
      {children}
    </section>
  );
}

export function DesignSystem() {
  const [material, setMaterial] = useState<string>('PLA');
  const [view, setView] = useState<'all' | 'low' | 'empty'>('all');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeName>(storedTheme);
  const { confirm, dialog } = useConfirm();

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-5 px-4 py-8 sm:px-6">
      <header>
        <p className="text-2xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">3D Inventory</p>
        <h1 className="text-[34px] font-semibold tracking-[-0.035em]">Design system</h1>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">
          Corbel tokens on shadcn/ui components built with React Aria. Every control in the app comes from here.
        </p>
        <Segmented
          label="Theme"
          className="mt-4 w-fit"
          value={theme}
          onChange={(name) => {
            applyTheme(name);
            setTheme(name);
          }}
          options={THEMES.map((name) => ({ value: name, label: name.charAt(0).toUpperCase() + name.slice(1) }))}
        />
      </header>

      <Section title="Color" note="Mono ink on warm grey. Color only for stock and maintenance status.">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {COLORS.map(([token, use]) => (
            <div key={token} className="overflow-hidden rounded-xl bg-surface shadow-hairline">
              <div className="h-14" style={{ background: `var(--color-${token}, var(--${token}))` }} />
              <div className="px-3 py-2">
                <p className="text-xs font-semibold">{token}</p>
                <p className="text-2xs text-muted-foreground">{use}</p>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Type and shape" note="Urbanist, tabular numbers. Pills for actions, soft corners for surfaces.">
        <div className="flex flex-col gap-2">
          <p className="text-figure font-semibold tracking-[-0.03em]">1.2 kg left</p>
          <p className="text-[22px] font-semibold tracking-[-0.025em]">Edit spool</p>
          <p className="text-sm">Check the spool label for brand, color, and material.</p>
          <p className="text-label font-semibold text-muted-foreground">Storage location</p>
          <p className="text-2xs text-faint">Last confirmed 12 days ago</p>
        </div>
        <Separator className="my-5" />
        <div className="flex flex-wrap gap-3">
          {RADII.map(([radius, className]) => (
            <div key={radius} className={`grid size-16 place-items-center bg-secondary text-2xs font-semibold ${className}`}>
              {radius}
            </div>
          ))}
        </div>
      </Section>

      <Section title="Buttons" note="Ink for the one main action, outline for the rest, ghost for icons.">
        <div className="flex flex-wrap items-center gap-2">
          <Button>Save spool</Button>
          <Button variant="outline">Scan label</Button>
          <Button variant="secondary">Retake</Button>
          <Button variant="ghost">Cancel</Button>
          <Button variant="destructive">Delete</Button>
          <Button variant="link">Manage locations</Button>
          <Button isDisabled>Saving…</Button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="lg"><Package /> Add spool</Button>
          <Button size="sm" variant="outline"><QrCode /> QR</Button>
          <Button size="xs" variant="outline">50g</Button>
          <Button size="icon-lg" variant="ghost" aria-label="Edit"><Pencil /></Button>
          <Button size="icon" variant="ghost" aria-label="Edit"><Pencil /></Button>
          <Button size="icon-sm" variant="outline" aria-label="Delete"><Trash2 /></Button>
        </div>
      </Section>

      <Section title="Choices" note="Toggles for small sets, segmented control for filters.">
        <div className="flex flex-wrap gap-1.5">
          {MATERIALS.map((option) => (
            <Toggle key={option} variant="outline" size="sm" isSelected={material === option} onChange={() => setMaterial(option)}>
              {option}
            </Toggle>
          ))}
        </div>
        <Segmented
          label="Show"
          className="mt-4 w-fit"
          value={view}
          onChange={setView}
          options={[
            { value: 'all', label: 'All' },
            { value: 'low', label: 'Low' },
            { value: 'empty', label: 'Empty' },
          ]}
        />
        <div className="mt-4 flex flex-wrap gap-6">
          <Checkbox defaultSelected>Remember this location</Checkbox>
          <Switch defaultSelected>Recurring task</Switch>
        </div>
      </Section>

      <Section title="Fields" note="40 px tall, glass fill, ink focus ring.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="ds-brand">Brand</FieldLabel>
            <Input id="ds-brand" placeholder="Bambu Lab" />
            <FieldDescription>As printed on the spool label.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="ds-location">Storage location</FieldLabel>
            <NativeSelect id="ds-location" defaultValue="shelf">
              <NativeSelectOption value="shelf">Garage › Shelf A</NativeSelectOption>
              <NativeSelectOption value="drawer">Desk › Drawer 2</NativeSelectOption>
            </NativeSelect>
          </Field>
          <Select className="flex w-full flex-col gap-2" defaultSelectedKey="petg">
            <Label>Material</Label>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem id="pla">PLA</SelectItem>
              <SelectItem id="petg">PETG</SelectItem>
              <SelectItem id="abs">ABS</SelectItem>
            </SelectContent>
          </Select>
          <Field>
            <FieldLabel htmlFor="ds-notes">Notes</FieldLabel>
            <Textarea id="ds-notes" placeholder="Dry before use" />
          </Field>
        </div>
      </Section>

      <Section title="Status" note="Badges and stock bars carry the only color.">
        <div className="flex flex-wrap gap-2">
          <Badge>Loaded</Badge>
          <Badge variant="secondary">PLA</Badge>
          <Badge variant="outline">1.75 mm</Badge>
          <Badge variant="destructive">Overdue</Badge>
        </div>
        <Progress aria-label="Remaining filament" value={63} className="mt-5 max-w-sm" />
        <div className="mt-5 flex items-center gap-3">
          <Skeleton className="size-10 rounded-full" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-3 w-40" />
            <Skeleton className="h-3 w-24" />
          </div>
        </div>
      </Section>

      <Section title="Containers" note="Panes for sections, cards for items, tabs to switch views.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Bambu Lab Jade White</CardTitle>
              <CardDescription>PLA Basic · Garage › Shelf A</CardDescription>
            </CardHeader>
            <CardContent className="text-sm">820 g of 1 kg left</CardContent>
          </Card>
          <Tabs>
            <TabsList>
              <TabsTrigger id="tasks">Tasks</TabsTrigger>
              <TabsTrigger id="history">History</TabsTrigger>
            </TabsList>
            <TabsContent id="tasks" className="pt-3 text-sm">Clean the build plate in 3 days.</TabsContent>
            <TabsContent id="history" className="pt-3 text-sm">Nozzle swapped on Nov 2.</TabsContent>
          </Tabs>
        </div>
      </Section>

      <Section title="Overlays" note="Bottom sheet on phones, side sheet on desktop. Confirm before deleting.">
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onPress={() => setSheetOpen(true)}>Open sheet</Button>
          <Button variant="outline" onPress={() => void confirm('Delete spool?', 'This removes it from your inventory.')}>Confirm</Button>
          <Button variant="outline" onPress={() => toast.success('Bambu Lab Jade White: 770 g left')}>Toast</Button>
          <Button variant="outline" onPress={() => toast.error('Could not reach the server', { duration: Infinity, closeButton: true })}>Error toast</Button>
          <DropdownMenuTrigger>
            <Button variant="outline">Spool actions</Button>
            <DropdownMenu>
              <DropdownMenuItem>Edit</DropdownMenuItem>
              <DropdownMenuItem>Print QR label</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive">Delete</DropdownMenuItem>
            </DropdownMenu>
          </DropdownMenuTrigger>
          <TooltipTrigger>
            <Button variant="ghost" size="icon" aria-label="Spool QR label"><QrCode /></Button>
            <Tooltip>Spool QR label</Tooltip>
          </TooltipTrigger>
        </div>
      </Section>

      <Section title="Primitives" note="Each control, the React Aria primitive under it, and the shadcn aria-nova item it came from. Checked Dec 2026 against react-aria-components 1.23.0 and shadcn 4.24.1.">
        <ul className="flex flex-col divide-y divide-line text-sm">
          {PRIMITIVES.map((item) => (
            <li key={item.name} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2.5 sm:grid sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)_minmax(0,4rem)_minmax(0,12rem)] sm:gap-3">
              <p className="basis-full font-semibold">
                {item.name} <span className="text-2xs font-medium text-faint">{item.file}.tsx</span>
              </p>
              <p className="flex flex-wrap gap-x-2 text-muted-foreground">
                {item.parts.length === 0 && <span>Plain HTML, no React Aria</span>}
                {item.parts.map(([label, href]) => (
                  <a key={label} href={href} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-ink">{label}</a>
                ))}
              </p>
              <p className="text-muted-foreground">
                {item.shadcn ? (
                  <a href={`${SHADCN}${item.shadcn}`} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-ink">shadcn</a>
                ) : (
                  'Ours'
                )}
              </p>
              <p className="basis-full text-xs text-faint">{item.uses}</p>
            </li>
          ))}
        </ul>
      </Section>

      {sheetOpen && (
        <Sheet side labelledBy="ds-sheet-title" onClose={() => setSheetOpen(false)}>
          <SheetHeader>
            <div>
              <SheetTitle id="ds-sheet-title">Edit spool</SheetTitle>
              <SheetDescription>Check the spool label for brand, color, and material.</SheetDescription>
            </div>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto p-5 text-sm">Form content</div>
          <SheetFooter className="justify-end">
            <Button variant="outline" onPress={() => setSheetOpen(false)}>Cancel</Button>
            <Button onPress={() => setSheetOpen(false)}>Save</Button>
          </SheetFooter>
        </Sheet>
      )}
      {dialog}
      <Toaster />
    </main>
  );
}

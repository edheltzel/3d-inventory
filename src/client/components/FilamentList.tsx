import { useMemo, useState } from 'react';
import {
  Camera,
  Database,
  Edit3,
  LayoutGrid,
  List,
  MapPin,
  Minus,
  Plus,
  Printer,
  QrCode,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  COLOR_FAMILIES,
  COLOR_FAMILY_LABELS,
  FILAMENT_MATERIALS,
  type ColorFamily,
  type Filament,
  type PrinterWithDetails,
} from '../../shared/types';
import { isAwaitingPutAway, locationPathFor, type StorageLocation } from '../../shared/locations';
import { formatWeight, isLightHex, isLowStock, remainingFraction } from '../lib/format';
import { StockTiles } from './StockTiles';
import { Segmented } from './ui/Segmented';
import { Input } from './ui/input';
import { NativeSelect, NativeSelectOption } from './ui/native-select';
import { Button } from './ui/button';

const SORTS = {
  recent: 'Recently added',
  name: 'Brand and color',
  remaining: 'Least left first',
  location: 'Storage location',
} as const;
type SortKey = keyof typeof SORTS;

interface FilamentListProps {
  filaments: Filament[];
  printers: PrinterWithDetails[];
  loading: boolean;
  locations?: StorageLocation[];
  staleLocationIds?: Set<string>;
  onConfirmLocation?: (filament: Filament) => void;
  onPutAway?: (filament: Filament) => void;
  onScanNew: () => void;
  onAddManual: () => void;
  onEdit: (filament: Filament) => void;
  onDelete: (filament: Filament) => void;
  onQuickAdjustWeight: (filament: Filament, deltaG: number) => void;
  onShowQr: (filament: Filament) => void;
  onSeedSample?: () => void;
  seedingSample?: boolean;
}

export function FilamentList({
  filaments,
  printers,
  loading,
  locations = [],
  staleLocationIds,
  onConfirmLocation,
  onPutAway,
  onScanNew,
  onAddManual,
  onEdit,
  onDelete,
  onQuickAdjustWeight,
  onShowQr,
  onSeedSample,
  seedingSample,
}: FilamentListProps) {
  const [locationFilter, setLocationFilter] = useState('');
  const [search, setSearch] = useState('');
  const [materialFilter, setMaterialFilter] = useState<string>('all');
  const [brandFilter, setBrandFilter] = useState<string>('all');
  const [colorFamilyFilter, setColorFamilyFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
  const [sortKey, setSortKey] = useState<SortKey>('recent');
  const [lowOnly, setLowOnly] = useState(false);

  const putAwayTarget = (filament: Filament) => locationPathFor(locations, filament.lastLocationId);

  const printerNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of printers) map.set(p.id, p.name);
    return map;
  }, [printers]);

  const brands = useMemo(() => {
    const set = new Set<string>();
    for (const f of filaments) {
      if (f.brand.trim()) set.add(f.brand.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [filaments]);

  const places = [...new Set(filaments.map((spool) => spool.location).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const activeLocation = places.includes(locationFilter) ? locationFilter : '';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matches = filaments.filter((f) => {
      if (activeLocation && f.location !== activeLocation) return false;
      if (lowOnly && !isLowStock(f)) return false;
      if (materialFilter !== 'all' && f.material !== materialFilter) return false;
      if (brandFilter !== 'all' && f.brand.toLowerCase() !== brandFilter.toLowerCase()) {
        return false;
      }
      if (colorFamilyFilter !== 'all' && f.colorFamily !== colorFamilyFilter) return false;
      if (q) {
        const haystack = [f.brand, f.colorName, f.material, f.location, f.notes]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
    const byName = (a: Filament, b: Filament) => `${a.brand} ${a.colorName}`.localeCompare(`${b.brand} ${b.colorName}`);
    const compare: Record<SortKey, (a: Filament, b: Filament) => number> = {
      recent: (a, b) => b.createdAt.localeCompare(a.createdAt),
      name: byName,
      remaining: (a, b) => remainingFraction(a) - remainingFraction(b) || byName(a, b),
      location: (a, b) => (a.location || '\uffff').localeCompare(b.location || '\uffff') || byName(a, b),
    };
    return matches.sort(compare[sortKey]);
  }, [filaments, search, materialFilter, brandFilter, colorFamilyFilter, activeLocation, sortKey, lowOnly]);

  const hasActiveFilters =
    Boolean(search.trim() || activeLocation || lowOnly) ||
    materialFilter !== 'all' ||
    brandFilter !== 'all' ||
    colorFamilyFilter !== 'all';

  const resetFilters = () => {
    setSearch('');
    setLocationFilter('');
    setMaterialFilter('all');
    setBrandFilter('all');
    setColorFamilyFilter('all');
    setLowOnly(false);
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="pane h-44 animate-pulse"
          />
        ))}
      </div>
    );
  }

  if (filaments.length === 0) {
    return (
      <div className="pane animate-land px-5 py-8 sm:px-8 sm:py-10">
        <div className="mb-5 flex size-14 items-center justify-center rounded-2xl bg-ink text-subtle">
          <Camera className="h-6 w-6" />
        </div>
        <h2 className="text-[22px] font-semibold tracking-tight text-ink">Add your first spool</h2>
        <p className="mt-1.5 max-w-prose text-sm text-zinc-600">
          Grab a spool and check its label for the brand, color and material (such as PLA). Have a spreadsheet? Use the import button in the dock.
          </p>
        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          <Button
            onPress={onScanNew}
            variant="outline"
        >
            <Camera className="h-4 w-4" />
            Use a photo
          </Button>
          <Button
            onPress={onAddManual}
            
        >
            <Plus className="h-4 w-4" />
            Enter spool details
          </Button>
        </div>
        {onSeedSample && (
          <button
            type="button"
            onClick={onSeedSample}
            disabled={seedingSample}
            className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 disabled:opacity-50"
          >
            <Database className="h-3.5 w-3.5" />
            {seedingSample ? 'Loading sample workshop...' : 'Load sample workshop data'}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <StockTiles
        filaments={filaments}
        onShowAll={resetFilters}
        onShowLow={() => { resetFilters(); setLowOnly(true); }}
        onSortByRemaining={() => setSortKey('remaining')}
        onFilterMaterial={(material) => { resetFilters(); setMaterialFilter(material); }}
      />

      <div className="pane space-y-3 p-3 animate-land [animation-delay:280ms]">
        <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search spools"
                placeholder="Search spools…"
              className="w-full rounded-full pr-3.5 pl-10 text-sm placeholder:text-faint"
            />
          </div>

          <div className="flex items-center gap-2">
              <NativeSelect
              aria-label="Filter by brand"
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
              className="min-w-0 flex-1 sm:w-36 sm:flex-none" selectClassName="rounded-full px-3 text-[13px] font-semibold"
            >
              <NativeSelectOption value="all">All brands</NativeSelectOption>
              {brands.map((b) => (
                <NativeSelectOption key={b} value={b}>
                  {b}
                </NativeSelectOption>
              ))}
            </NativeSelect>

            <NativeSelect
              aria-label="Filter by color family"
              value={colorFamilyFilter}
              onChange={(e) => setColorFamilyFilter(e.target.value)}
              className="min-w-0 flex-1 sm:w-40 sm:flex-none" selectClassName="rounded-full px-3 text-[13px] font-semibold"
            >
              <NativeSelectOption value="all">All colors</NativeSelectOption>
              {COLOR_FAMILIES.map((family: ColorFamily) => (
                <NativeSelectOption key={family} value={family}>
                  {COLOR_FAMILY_LABELS[family]}
                </NativeSelectOption>
              ))}
            </NativeSelect>

            <NativeSelect
              aria-label="Sort spools"
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value as SortKey)}
              className="min-w-0 flex-1 sm:w-40 sm:flex-none" selectClassName="rounded-full px-3 text-[13px] font-semibold"
            >
              {Object.entries(SORTS).map(([key, label]) => (
                <NativeSelectOption key={key} value={key}>
                  {label}
                </NativeSelectOption>
              ))}
            </NativeSelect>

            <Segmented label="Layout" className="hidden shrink-0 sm:block" value={viewMode} onChange={setViewMode} options={[
              { value: 'list', name: 'List view', label: <List className="h-4 w-4" aria-hidden="true" /> },
              { value: 'grid', name: 'Grid view', label: <LayoutGrid className="h-4 w-4" aria-hidden="true" /> },
            ]} />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Segmented label="Material" className="min-w-0 flex-1" value={materialFilter} onChange={setMaterialFilter} options={[
            { value: 'all', label: <>All <span className="text-faint">{filaments.length}</span></> },
            ...FILAMENT_MATERIALS.filter((mat) => filaments.some((f) => f.material === mat)).map((mat) => ({
              value: mat as string,
              label: <>{mat} <span className="text-faint">{filaments.filter((f) => f.material === mat).length}</span></>,
            })),
          ]} />
          {hasActiveFilters && (
            <Button
              onPress={resetFilters}
              variant="outline" size="sm" className="shrink-0"
          >
              <X className="h-3 w-3" />
              Reset
            </Button>
          )}
        </div>
      </div>

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="pane p-8 text-center">
          <p className="text-sm font-semibold text-zinc-900">No spools match those filters</p>
          <p className="mt-1 text-xs text-zinc-500">
            Try clearing your search or choosing another material or color family.
          </p>
        </div>
      ) : (
        <div
          className={
            viewMode === 'grid'
              ? 'grid grid-cols-1 gap-3 animate-land [animation-delay:340ms] sm:grid-cols-2 lg:grid-cols-3'
              : 'pane flex flex-col overflow-hidden animate-land [animation-delay:340ms]'
          }
        >
          {filtered.map((filament) => {
            const pct =
              filament.freshWeightG > 0
                ? Math.min(100, Math.round((filament.remainingWeightG / filament.freshWeightG) * 100))
                : 0;
            const isLow = isLowStock(filament);
            const mountedPrinterName = filament.printerId
              ? printerNameMap.get(filament.printerId)
              : null;
            const lightSwatch = isLightHex(filament.colorHex);

            return (
              <article
                key={filament.id}
                className={`group overflow-hidden transition-colors duration-200 ${
                  viewMode === 'list' ? 'flex min-h-[52px] flex-col border-b border-line last:border-b-0 hover:bg-white/70 sm:flex-row sm:flex-wrap sm:items-center' : 'pane flex flex-col'
                }`}
              >
                {isAwaitingPutAway(filament) && onPutAway ? (
                  <button
                    type="button"
                    onClick={() => onPutAway(filament)}
                    className="flex min-h-11 w-full items-center gap-2 bg-warn-soft/70 px-4 py-2 text-left text-xs font-semibold text-warn hover:bg-warn-soft sm:basis-full"
                  >
                    <span className="size-1.5 shrink-0 rounded-full bg-warn" aria-hidden="true" />
                    {putAwayTarget(filament)
                      ? `Needs a home. Tap to put it back in ${putAwayTarget(filament)}.`
                      : 'Needs a home. Tap to choose where it goes.'}
                  </button>
                ) : staleLocationIds?.has(filament.id) && onConfirmLocation && (
                  <button
                    type="button"
                    onClick={() => onConfirmLocation(filament)}
                    className="flex w-full items-center gap-2 bg-warn-soft/70 px-4 py-2 text-left text-xs font-semibold text-warn hover:bg-warn-soft sm:basis-full"
                  >
                    <span className="size-1.5 shrink-0 rounded-full bg-warn" aria-hidden="true" />Still at {filament.location}? Tap to confirm. Last checked over a month ago.
                  </button>
                )}
                {/* Top/Left visual strip */}
                <div
                  className={
                    viewMode === 'list'
                      ? 'relative flex items-center gap-3.5 p-3.5 sm:w-72 sm:shrink-0'
                      : 'relative flex items-start gap-3.5 p-4 pb-3'
                  }
                >
                  {/* Thumbnail or styled spool avatar */}
                  <div className="relative size-12 shrink-0 overflow-hidden rounded-lg bg-subtle shadow-hairline">
                    {filament.photoUrl ? (
                      <img
                        src={filament.photoUrl}
                        alt={`${filament.brand} ${filament.colorName}`}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div
                        className="flex h-full w-full items-center justify-center"
                        style={{ backgroundColor: filament.colorHex }}
                      >
                        <div
                          className={`size-5 rounded-full border-3 ${
                            lightSwatch
                              ? 'border-zinc-900/20 bg-zinc-900/15'
                              : 'border-white/75 bg-black/25'
                          }`}
                        />
                      </div>
                    )}
                    {filament.quantity > 1 && (
                      <span className="absolute right-1 bottom-1 rounded-lg bg-zinc-900/85 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        &times;{filament.quantity}
                      </span>
                    )}
                  </div>

                  {/* Identity */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate text-xs font-medium text-muted-foreground">
                        {filament.brand}
                      </p>
                      <span className="shrink-0 rounded-full bg-well px-2 py-0.5 text-2xs font-semibold text-ink">
                        {filament.material}
                      </span>
                    </div>

                    <h3 className="mt-0.5 truncate text-base font-semibold text-ink">
                      <button
                        type="button"
                        onClick={() => onEdit(filament)}
                        className="max-w-full truncate text-left underline-offset-2 after:absolute after:inset-0 after:rounded-lg hover:underline focus-visible:outline-none focus-visible:after:outline-[1.5px] focus-visible:after:outline-ink focus-visible:after:outline-offset-[-3px] focus-visible:after:outline-solid"
                      >
                        <span className="sr-only">Edit {filament.brand} </span>
                        {filament.colorName}
                      </button>
                    </h3>

                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-well px-2 py-0.5 text-2xs font-semibold text-muted-foreground">
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-black/15"
                          style={{ backgroundColor: filament.colorHex }}
                        />
                        <span className="font-mono">{filament.colorHex}</span>
                      </span>
                      <span className="text-2xs text-muted-foreground">
                        {filament.diameterMm}mm
                      </span>
                      {filament.source === 'ai_vision' && (
                        <span
                          title="Detected via AI vision"
                          className="inline-flex items-center gap-0.5 rounded-full bg-up-soft px-1.5 py-0.5 text-2xs font-semibold text-up"
                        >
                          <Sparkles className="h-2.5 w-2.5" />
                          AI
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Middle: weight meter, location, notes */}
                <div
                  className={
                    viewMode === 'list'
                      ? 'flex flex-1 flex-col gap-2 px-3.5 pb-3.5 sm:py-3.5'
                      : 'flex flex-1 flex-col justify-between gap-2.5 px-4 pb-3.5'
                  }
                >
                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-zinc-800">
                        {formatWeight(filament.remainingWeightG)}{' '}
                        <span className="font-normal text-muted-foreground">
                          / {formatWeight(filament.freshWeightG)}
                        </span>
                      </span>
                      <span
                        className={`text-2xs font-semibold ${
                          isLow ? 'text-stock-low' : 'text-muted-foreground'
                        }`}
                      >
                        {pct}%{isLow ? ' · Low' : ''}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-well">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: isLow ? '#85580a' : filament.colorHex,
                          boxShadow: lightSwatch ? 'inset 0 0 0 1px rgba(0,0,0,0.18)' : undefined,
                        }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 text-xs text-zinc-600">
                    {mountedPrinterName ? (
                      <>
                        <span className="size-1.5 shrink-0 rounded-full bg-up" aria-hidden="true" />
                        <Printer className="h-3.5 w-3.5 shrink-0 text-ink" />
                        <span className="truncate font-semibold text-ink">
                          Loaded on {mountedPrinterName}
                        </span>
                      </>
                    ) : (
                      <>
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                        <span className="truncate">{filament.location}</span>
                      </>
                    )}
                  </div>

                  {filament.notes && (
                    <p className="line-clamp-2 text-xs text-zinc-500">{filament.notes}</p>
                  )}
                </div>

                {/* Footer actions */}
                <div
                  className={`flex items-center justify-between gap-1 border-t border-line px-3 py-2 ${
                    viewMode === 'list' ? 'sm:border-t-0 sm:px-3' : ''
                  }`}
                >
                  <div className="flex items-center gap-1">
                    <Button
                      onPress={() => onQuickAdjustWeight(filament, -50)}
                      isDisabled={filament.remainingWeightG <= 0}
                      variant="outline" size="sm"
                      aria-label="Log 50g used"
                    >
                      <Minus className="h-3 w-3" />
                      50g
                    </Button>
                    <Button
                      onPress={() => onShowQr(filament)}
                      variant="outline" size="sm"
                      aria-label="View spool QR label"
                  >
                      <QrCode className="h-3 w-3" />
                      QR
                    </Button>
                  </div>

                  <div className="flex items-center gap-1">
                    <Button
                      onPress={() => onEdit(filament)}
                      variant="ghost" size="icon"
                      aria-label={`Edit ${filament.brand} ${filament.colorName}`}>
                      <Edit3 className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      onPress={() => onDelete(filament)}
                      variant="ghost" size="icon" className="hover:bg-down-soft hover:text-down"
                      aria-label={`Delete ${filament.brand} ${filament.colorName}`}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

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
import { formatWeight, isLightHex, isLowStock, LOW_STOCK_FRACTION, remainingFraction } from '../lib/format';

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
  staleLocationIds?: Set<string>;
  onConfirmLocation?: (filament: Filament) => void;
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
  staleLocationIds,
  onConfirmLocation,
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
  }, [filaments, search, materialFilter, brandFilter, colorFamilyFilter, activeLocation, sortKey]);

  const stats = useMemo(() => {
    const totalSpools = filaments.reduce((sum, f) => sum + f.quantity, 0);
    const totalRemainingG = filaments.reduce(
      (sum, f) => sum + f.remainingWeightG * f.quantity,
      0
    );
    const lowStockCount = filaments.filter(isLowStock).length;
    const uniqueMaterials = new Set(filaments.map((f) => f.material)).size;
    return { totalSpools, totalRemainingG, lowStockCount, uniqueMaterials };
  }, [filaments]);

  const hasActiveFilters =
    Boolean(search.trim() || activeLocation) ||
    materialFilter !== 'all' ||
    brandFilter !== 'all' ||
    colorFamilyFilter !== 'all';

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-44 animate-pulse rounded-2xl border border-zinc-200 bg-white"
          />
        ))}
      </div>
    );
  }

  if (filaments.length === 0) {
    return (
      <div className="rounded-xl border border-zinc-200 bg-white px-5 py-8 sm:px-8">
        <div className="mb-4 flex size-11 items-center justify-center rounded-xl bg-accent-soft text-accent-strong">
          <Camera className="h-7 w-7" />
        </div>
        <h2 className="text-lg font-semibold text-zinc-900">Add your first spool</h2>
        <p className="mt-1.5 max-w-prose text-sm text-zinc-600">
          Grab a spool and check its label for the brand, color and material (such as PLA). If you have a spreadsheet, use Add spool → Import a list.
          </p>
        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={onScanNew}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-3 text-sm font-semibold text-zinc-800 hover:bg-zinc-50"
          >
            <Camera className="h-4 w-4" />
            Use a photo
          </button>
          <button
            type="button"
            onClick={onAddManual}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-hover"
          >
            <Plus className="h-4 w-4" />
            Enter spool details
          </button>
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
      {/* KPI strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-2xl border border-zinc-200/90 bg-white px-4 py-3 shadow-2xs">
          <p className="text-2xs font-medium text-zinc-500">Total Spools</p>
          <p className="mt-0.5 text-xl font-bold tracking-tight text-zinc-900">
            {stats.totalSpools}
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200/90 bg-white px-4 py-3 shadow-2xs">
          <p className="text-2xs font-medium text-zinc-500">Remaining Stock</p>
          <p className="mt-0.5 text-xl font-bold tracking-tight text-zinc-900">
            {formatWeight(stats.totalRemainingG)}
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200/90 bg-white px-4 py-3 shadow-2xs">
          <p className="text-2xs font-medium text-zinc-500">Low spools (≤{LOW_STOCK_FRACTION * 100}% left)</p>
          <p
            className={`mt-0.5 text-xl font-bold tracking-tight ${
              stats.lowStockCount > 0 ? 'text-amber-600' : 'text-zinc-900'
            }`}
          >
            {stats.lowStockCount}
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200/90 bg-white px-4 py-3 shadow-2xs">
          <p className="text-2xs font-medium text-zinc-500">Materials</p>
          <p className="mt-0.5 text-xl font-bold tracking-tight text-zinc-900">
            {stats.uniqueMaterials}
          </p>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="space-y-2.5 rounded-2xl border border-zinc-200/90 bg-white p-3.5 shadow-2xs">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search spools"
                placeholder="Search spools…"
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2.5 pr-3.5 pl-10 text-sm text-zinc-900 outline-none focus:border-accent focus:bg-white focus:ring-2 focus:ring-accent/15"
            />
          </div>

          <div className="flex items-center gap-2">
              <select
              aria-label="Filter by brand"
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
              className="min-w-0 flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-xs font-medium text-zinc-800 outline-none focus:border-accent sm:w-36 sm:flex-none"
            >
              <option value="all">All Brands</option>
              {brands.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by color family"
              value={colorFamilyFilter}
              onChange={(e) => setColorFamilyFilter(e.target.value)}
              className="min-w-0 flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-xs font-medium text-zinc-800 outline-none focus:border-accent sm:w-40 sm:flex-none"
            >
              <option value="all">All Colors</option>
              {COLOR_FAMILIES.map((family: ColorFamily) => (
                <option key={family} value={family}>
                  {COLOR_FAMILY_LABELS[family]}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort spools"
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value as SortKey)}
              className="min-w-0 flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-xs font-medium text-zinc-800 outline-none focus:border-accent sm:w-40 sm:flex-none"
            >
              {Object.entries(SORTS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>

            <div className="hidden items-center rounded-xl border border-zinc-200 bg-zinc-50 p-0.5 sm:flex">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`rounded-lg p-2 ${
                  viewMode === 'grid'
                    ? 'bg-white text-zinc-900 shadow-2xs'
                    : 'text-zinc-500 hover:text-zinc-800'
                }`}
                aria-label="Grid view"
                  aria-pressed={viewMode === 'grid'}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`rounded-lg p-2 ${
                  viewMode === 'list'
                    ? 'bg-white text-zinc-900 shadow-2xs'
                    : 'text-zinc-500 hover:text-zinc-800'
                }`}
                aria-label="List view"
                  aria-pressed={viewMode === 'list'}
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Material filter pills */}
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setMaterialFilter('all')}
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
              materialFilter === 'all'
                ? 'bg-zinc-900 text-white'
                : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
            }`}
          >
            All ({filaments.length})
          </button>
          {FILAMENT_MATERIALS.filter((mat) =>
            filaments.some((f) => f.material === mat)
          ).map((mat) => {
            const count = filaments.filter((f) => f.material === mat).length;
            return (
              <button
                key={mat}
                type="button"
                onClick={() => setMaterialFilter(mat)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  materialFilter === mat
                    ? 'bg-accent text-white'
                    : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                }`}
              >
                {mat} ({count})
              </button>
            );
          })}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                    setLocationFilter('');
                setMaterialFilter('all');
                setBrandFilter('all');
                setColorFamilyFilter('all');
              }}
              className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-accent hover:bg-accent-soft/60"
            >
              <X className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center">
          <p className="text-sm font-semibold text-zinc-900">No spools match those filters</p>
          <p className="mt-1 text-xs text-zinc-500">
            Try clearing your search or choosing another material or color family.
          </p>
        </div>
      ) : (
        <div
          className={
            viewMode === 'grid'
              ? 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3'
              : 'flex flex-col gap-2.5'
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
                className={`group overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-2xs transition-shadow hover:shadow-md ${
                  viewMode === 'list' ? 'flex flex-col sm:flex-row sm:flex-wrap sm:items-center' : 'flex flex-col'
                }`}
              >
                {staleLocationIds?.has(filament.id) && onConfirmLocation && (
                  <button
                    type="button"
                    onClick={() => onConfirmLocation(filament)}
                    className="w-full bg-amber-50 px-3.5 py-2 text-left text-2xs font-medium text-amber-900 hover:bg-amber-100 sm:basis-full"
                  >
                    Still at {filament.location}? Tap to confirm. Last checked over a month ago.
                  </button>
                )}
                {/* Top/Left visual strip */}
                <div
                  className={
                    viewMode === 'list'
                      ? 'flex items-center gap-3.5 p-3.5 sm:w-72 sm:shrink-0'
                      : 'flex items-start gap-3.5 p-4 pb-3'
                  }
                >
                  {/* Thumbnail or styled spool avatar */}
                  <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100">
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
                          className={`h-7 w-7 rounded-full border-4 ${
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
                      <p className="truncate text-xs font-semibold tracking-wide text-zinc-500 uppercase">
                        {filament.brand}
                      </p>
                      <span className="shrink-0 rounded-lg bg-zinc-900 px-2 py-0.5 text-2xs font-bold text-white">
                        {filament.material}
                      </span>
                    </div>

                    <h3 className="mt-0.5 truncate text-base font-bold text-zinc-900">
                      {filament.colorName}
                    </h3>

                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-2xs font-medium text-zinc-700">
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-black/15"
                          style={{ backgroundColor: filament.colorHex }}
                        />
                        <span className="font-mono">{filament.colorHex}</span>
                      </span>
                      <span className="text-2xs text-zinc-400">
                        {filament.diameterMm}mm
                      </span>
                      {filament.source === 'ai_vision' && (
                        <span
                          title="Detected via AI vision"
                          className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700"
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
                        <span className="font-normal text-zinc-400">
                          / {formatWeight(filament.freshWeightG)}
                        </span>
                      </span>
                      <span
                        className={`text-2xs font-semibold ${
                          isLow ? 'text-amber-600' : 'text-zinc-500'
                        }`}
                      >
                        {pct}%{isLow ? ' · Low' : ''}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-zinc-100">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: isLow ? '#D97706' : filament.colorHex,
                          boxShadow: lightSwatch ? 'inset 0 0 0 1px rgba(0,0,0,0.18)' : undefined,
                        }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 text-xs text-zinc-600">
                    {mountedPrinterName ? (
                      <>
                        <Printer className="h-3.5 w-3.5 shrink-0 text-accent" />
                        <span className="truncate font-medium text-accent">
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
                  className={`flex items-center justify-between gap-1 border-t border-zinc-100 bg-zinc-50/70 px-3 py-2 ${
                    viewMode === 'list' ? 'sm:border-t-0 sm:border-l sm:bg-transparent sm:px-3' : ''
                  }`}
                >
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onQuickAdjustWeight(filament, -50)}
                      disabled={filament.remainingWeightG <= 0}
                      className="inline-flex items-center gap-0.5 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-2xs font-semibold text-zinc-700 hover:bg-zinc-100 disabled:opacity-40"
                      title="Log 50g used"
                    >
                      <Minus className="h-3 w-3" />
                      50g
                    </button>
                    <button
                      type="button"
                      onClick={() => onShowQr(filament)}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-2xs font-semibold text-zinc-700 hover:bg-zinc-100"
                      title="View spool QR label"
                    >
                      <QrCode className="h-3 w-3" />
                      QR
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onEdit(filament)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900"
                      aria-label={`Edit ${filament.brand} ${filament.colorName}`}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(filament)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-red-50 hover:text-red-600"
                      aria-label={`Delete ${filament.brand} ${filament.colorName}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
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

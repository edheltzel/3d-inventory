export const OFD_REFRESH_INTERVALS = ['daily', 'weekly', 'monthly', 'quarterly'] as const;
export type OfdRefreshInterval = (typeof OFD_REFRESH_INTERVALS)[number];
export const OFD_REFRESH_DAYS: Record<OfdRefreshInterval, number> = {
  daily: 1,
  weekly: 7,
  monthly: 30,
  quarterly: 90,
};

export interface GtinIndexEntry {
  gtin?: string;
  brand_name?: string;
  material_slug?: string;
  filament_name?: string;
  variant_name?: string;
  filament_weight?: number | string | null;
  diameter?: number | string | null;
  href?: string;
}

export interface GtinIndex {
  version?: string;
  generated_at?: string;
  count?: number;
  codes: Record<string, GtinIndexEntry[]>;
}

export interface BarcodeMatch {
  gtin: string;
  brand: string;
  material: string | null;
  colorName: string;
  weightGrams: number | null;
  diameterMm: number | null;
  href: string | null;
}

const MATERIAL_SLUGS: Record<string, string> = {
  pla: 'PLA',
  'pla+': 'PLA+',
  petg: 'PETG',
  abs: 'ABS',
  asa: 'ASA',
  tpu: 'TPU',
  nylon: 'Nylon',
  pa: 'Nylon',
  pc: 'PC',
  pva: 'PVA',
  hips: 'HIPS',
};

export function normalizeGtin(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 14) return null;
  return digits.padStart(14, '0');
}

export function mapMaterialSlug(slug: string | undefined): string | null {
  if (!slug) return null;
  const key = slug.trim().toLowerCase();
  return MATERIAL_SLUGS[key] ?? null;
}

function toNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function matchFromIndexEntry(gtin: string, entry: GtinIndexEntry): BarcodeMatch {
  const variant = entry.variant_name?.trim() || '';
  const filament = entry.filament_name?.trim() || '';
  return {
    gtin,
    brand: entry.brand_name?.trim() || 'Unknown brand',
    material: mapMaterialSlug(entry.material_slug),
    colorName: variant || filament || 'Unknown color',
    weightGrams: toNumber(entry.filament_weight),
    diameterMm: toNumber(entry.diameter),
    href: entry.href?.trim() || null,
  };
}

export function lookupGtin(index: GtinIndex, rawCode: string): BarcodeMatch[] {
  const gtin = normalizeGtin(rawCode);
  if (!gtin) return [];
  const entries = index.codes[gtin] ?? [];
  return entries.map((entry) => matchFromIndexEntry(gtin, entry));
}

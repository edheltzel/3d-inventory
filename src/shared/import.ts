import { FILAMENT_MATERIALS, type FilamentInput, type FilamentMaterial } from './types';
import {
  DEFAULT_LOCATION_ROOT,
  MAX_LOCATION_LEVELS,
  splitLocationPath,
} from './locations';

export const IMPORT_FIELDS = [
  'brand',
  'colorName',
  'material',
  'weightGrams',
  'location',
  'quantity',
  'notes',
] as const;

export type ImportField = (typeof IMPORT_FIELDS)[number];

export const IMPORT_FIELD_LABELS: Record<ImportField, string> = {
  brand: 'Brand',
  colorName: 'Color',
  material: 'Material',
  weightGrams: 'Weight (g)',
  location: 'Location',
  quantity: 'Quantity',
  notes: 'Notes',
};

export interface ImportColumnMap {
  brand: number | null;
  colorName: number | null;
  material: number | null;
  weightGrams: number | null;
  location: number | null;
  quantity: number | null;
  notes: number | null;
}

export interface ParsedTable {
  headers: string[];
  rows: string[][];
}

export interface ImportDraftRow {
  rowNumber: number;
  input: FilamentInput | null;
  error: string | null;
}

const HEADER_ALIASES: Record<ImportField, string[]> = {
  brand: ['brand', 'manufacturer', 'maker', 'vendor'],
  colorName: ['color', 'colour', 'color name', 'colour name', 'variant'],
  material: ['material', 'type', 'filament', 'filament type'],
  weightGrams: ['weight', 'weight g', 'weight grams', 'grams', 'remaining', 'remaining g'],
  location: ['location', 'bin', 'shelf', 'storage', 'where'],
  quantity: ['quantity', 'qty', 'count', 'spools'],
  notes: ['notes', 'note', 'comment'],
};

function cell(row: string[], index: number | null): string {
  if (index === null || index < 0 || index >= row.length) return '';
  return (row[index] ?? '').trim();
}

export function parseDelimitedTable(text: string): ParsedTable {
  const trimmed = text.replace(/^\uFEFF/, '').trim();
  if (!trimmed) return { headers: [], rows: [] };
  const lines = trimmed.split(/\r?\n/).filter((line) => line.trim().length > 0);
  const delimiter = detectDelimiter(lines[0] ?? '');
  const parsed = lines.map((line) => splitDelimitedLine(line, delimiter));
  const [headers = [], ...rows] = parsed;
  return { headers: headers.map((header) => header.trim()), rows };
}

function detectDelimiter(headerLine: string): string {
  const counts = [',', '\t', ';', '|'].map((delimiter) => ({
    delimiter,
    count: splitDelimitedLine(headerLine, delimiter).length,
  }));
  counts.sort((a, b) => b.count - a.count);
  return counts[0] && counts[0].count > 1 ? counts[0].delimiter : ',';
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
      continue;
    }
    if (char === delimiter && !quoted) {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += char;
  }
  cells.push(current.trim());
  return cells;
}

export function suggestColumnMap(headers: string[]): ImportColumnMap {
  const map: ImportColumnMap = {
    brand: null,
    colorName: null,
    material: null,
    weightGrams: null,
    location: null,
    quantity: null,
    notes: null,
  };
  const used = new Set<number>();
  for (const field of IMPORT_FIELDS) {
    const aliases = HEADER_ALIASES[field];
    const index = headers.findIndex((header, headerIndex) => {
      if (used.has(headerIndex)) return false;
      const normalized = header.trim().toLowerCase();
      return aliases.includes(normalized);
    });
    if (index >= 0) {
      map[field] = index;
      used.add(index);
    }
  }
  return map;
}

function normalizeMaterial(raw: string): FilamentMaterial | null {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return 'PLA';
  const match = FILAMENT_MATERIALS.find((material) => material.toLowerCase() === cleaned);
  return match ?? null;
}

export function mapImportRows(table: ParsedTable, columnMap: ImportColumnMap): ImportDraftRow[] {
  return table.rows.map((row, index) => {
    const brand = cell(row, columnMap.brand);
    const colorName = cell(row, columnMap.colorName);
    const material = normalizeMaterial(cell(row, columnMap.material));
    const weightRaw = cell(row, columnMap.weightGrams);
    const weight = !weightRaw
      ? 1000
      : /^\d+(?:\.\d+)?(?:\s*g)?$/i.test(weightRaw)
        ? Number.parseFloat(weightRaw)
        : NaN;
    const quantityRaw = cell(row, columnMap.quantity);
    const quantity = !quantityRaw ? 1 : /^\d+$/.test(quantityRaw) ? Number(quantityRaw) : NaN;
    const notes = cell(row, columnMap.notes);
    const locationParts = splitLocationPath(cell(row, columnMap.location));
    const storedParts =
      locationParts.length === 1 ? [DEFAULT_LOCATION_ROOT, ...locationParts] : locationParts;
    const location = storedParts.join(' / ');

    if (!brand) return { rowNumber: index + 2, input: null, error: 'Brand is empty.' };
    if (!colorName) return { rowNumber: index + 2, input: null, error: 'Color is empty.' };
    if (!material) {
      return { rowNumber: index + 2, input: null, error: 'Material is not one this workshop tracks.' };
    }
    if (!Number.isFinite(weight) || weight < 0 || weight > 50_000) {
      return { rowNumber: index + 2, input: null, error: 'Weight must be between 0 and 50,000 g.' };
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999) {
      return { rowNumber: index + 2, input: null, error: 'Quantity must be a whole number between 1 and 999.' };
    }
    if (brand.length > 120 || colorName.length > 120 || location.length > 400 || notes.length > 2000) {
      return { rowNumber: index + 2, input: null, error: 'Brand, color, location, or notes is too long.' };
    }
    if (storedParts.length > MAX_LOCATION_LEVELS) {
      return { rowNumber: index + 2, input: null, error: 'Location has more than 6 levels.' };
    }

    return {
      rowNumber: index + 2,
      error: null,
      input: {
        brand,
        colorName,
        colorHex: '#6B7280',
        material,
        freshWeightG: Math.round(weight),
        remainingWeightG: Math.round(weight),
        quantity,
        location: location || undefined,
        notes,
        source: 'manual',
      },
    };
  });
}

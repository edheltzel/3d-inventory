import { parseRoute } from './route';

export type ScanResult =
  | { kind: 'location'; id: string }
  | { kind: 'spool'; id: string }
  | { kind: 'barcode'; code: string };

function readJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

export function parseScan(raw: string): ScanResult {
  const value = raw.trim();
  const parsed = readJson(value);
  if (parsed && typeof parsed === 'object' && 'id' in parsed && typeof parsed.id === 'string' && 'v' in parsed) {
    return { kind: 'spool', id: parsed.id };
  }
  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      const storage = url.searchParams.get('storage');
      if (storage) return { kind: 'location', id: storage };
      const route = parseRoute(url.hash);
      if (route.spoolId) return { kind: 'spool', id: route.spoolId };
      if (route.locationId) return { kind: 'location', id: route.locationId };
    } catch {
      return { kind: 'barcode', code: value };
    }
  }
  return { kind: 'barcode', code: value };
}

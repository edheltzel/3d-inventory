import { describe, expect, it } from 'vitest';
import {
  buildLocationTree,
  flattenLocationTree,
  locationNeedsConfirm,
  LOCATION_VALIDITY_DAYS,
  placementUnchanged,
  spoolsToPutAway,
  type StorageLocation,
} from '../shared/locations';
import { lookupGtin, normalizeGtin, type GtinIndex } from '../shared/barcode';
import { mapImportRows, parseDelimitedTable, suggestColumnMap } from '../shared/import';

const locations: StorageLocation[] = [
  { id: 'room', parentId: null, name: 'Workshop', position: 0, createdAt: '' },
  { id: 'shelf', parentId: 'room', name: 'Shelf 1', position: 0, createdAt: '' },
  { id: 'bin', parentId: 'shelf', name: 'Bin 2', position: 1, createdAt: '' },
];

describe('storage locations', () => {
  it('builds a path for nested locations', () => {
    const flat = flattenLocationTree(buildLocationTree(locations));
    const bin = flat.find((node) => node.id === 'bin');
    expect(bin?.path).toBe('Workshop / Shelf 1 / Bin 2');
    expect(bin?.depth).toBe(3);
    expect(flat[0]?.path).toBe('Workshop');
  });

  it('asks again once a location is a month old', () => {
    const now = new Date('2026-12-05T00:00:00Z');
    const fresh = new Date(now.getTime() - (LOCATION_VALIDITY_DAYS - 1) * 86_400_000).toISOString();
    const stale = new Date(now.getTime() - LOCATION_VALIDITY_DAYS * 86_400_000).toISOString();
    expect(locationNeedsConfirm(null, now)).toBe(true);
    expect(locationNeedsConfirm(fresh, now)).toBe(false);
    expect(locationNeedsConfirm(stale, now)).toBe(true);
  });
});

describe('barcode lookup', () => {
  const index: GtinIndex = {
    codes: {
      '00191314034277': [
        {
          brand_name: 'Hatchbox',
          material_slug: 'PLA',
          variant_name: 'Terracotta',
          filament_weight: 1000,
          diameter: 1.75,
        },
      ],
    },
  };

  it('pads a 12 digit UPC to the 14 digit index key', () => {
    expect(normalizeGtin('191314034277')).toBe('00191314034277');
    expect(normalizeGtin('123')).toBeNull();
    const [match] = lookupGtin(index, '191314034277');
    expect(match?.brand).toBe('Hatchbox');
    expect(match?.material).toBe('PLA');
    expect(match?.weightGrams).toBe(1000);
  });
});

describe('list import', () => {
  it('rejects bad numbers and over-depth paths instead of coercing or truncating them', () => {
    const table = parseDelimitedTable([
      'Brand,Color,Weight,Quantity,Location',
      'Acme,Red,-150,1,Bench',
      'Acme,Red,abc,1,Bench',
      'Acme,Red,50001,1,Bench',
      'Acme,Red,500,1.5,Bench',
      'Acme,Red,500,1000,Bench',
      'Acme,Red,500,1,A / B / C / D / E / F / G',
      'Acme,Red,750 g,2,Bench',
      'Acme,Red,,,',
    ].join('\n'));
    const drafts = mapImportRows(table, suggestColumnMap(table.headers));
    expect(drafts.map((draft) => draft.error?.split(' ')[0] ?? null)).toEqual([
      'Weight', 'Weight', 'Weight', 'Quantity', 'Quantity', 'Location', null, null,
    ]);
    expect(drafts[6]?.input).toMatchObject({ freshWeightG: 750, quantity: 2, location: 'Bench' });
    expect(drafts[7]?.input).toMatchObject({ freshWeightG: 1000, quantity: 1 });
  });
  it('maps columns by header and skips a row with an unknown material', () => {
    const table = parseDelimitedTable(
      'Brand,Color,Material,Weight,Location\nHatchbox,Black,PLA,1000,Workshop / Shelf 1\nAcme,Red,Wood,500,Bench\nOverture,Blue,PLA,750,Bin 3'
    );
    const map = suggestColumnMap(table.headers);
    expect(map.brand).toBe(0);
    expect(map.location).toBe(4);
    const drafts = mapImportRows(table, map);
    expect(drafts[0]?.input?.brand).toBe('Hatchbox');
    expect(drafts[0]?.input?.location).toBe('Workshop / Shelf 1');
    expect(drafts[1]?.error).toMatch(/Material/);
    expect(drafts[2]?.input?.location).toBe('Bin 3');
  });
});

describe('spoolsToPutAway', () => {
  const twin = { brand: 'Hatchbox', colorName: 'Cold White' };
  const mounted = [{ id: 'a', ...twin }, { id: 'b', ...twin }, { id: 'c', brand: 'eSUN', colorName: 'Cobalt Blue' }];

  it('keeps a twin of the deleted spool in the put-away list', () => {
    expect(spoolsToPutAway(mounted, 'a').map((spool) => spool.id)).toEqual(['b', 'c']);
  });

  it('puts every spool away when none is deleted', () => {
    expect(spoolsToPutAway(mounted, null).map((spool) => spool.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('placementUnchanged', () => {
  it('leaves placement out of a notes-only save on a printer, even after another tab swapped that printer', () => {
    const openedOnVoron = { printerId: 'voron', locationId: null };
    expect(placementUnchanged(openedOnVoron, { printerId: 'voron', locationId: null })).toBe(true);
  });

  it('sends placement when the printer or storage location changes', () => {
    expect(placementUnchanged({ printerId: 'voron', locationId: null }, { printerId: 'prusa', locationId: null })).toBe(false);
    expect(placementUnchanged({ printerId: 'voron', locationId: null }, { printerId: null, locationId: 'shelf' })).toBe(false);
    expect(placementUnchanged({ printerId: null, locationId: 'shelf' }, { printerId: 'voron', locationId: null })).toBe(false);
    expect(placementUnchanged({ printerId: null, locationId: 'shelf' }, { printerId: null, locationId: 'bin' })).toBe(false);
  });

  it('treats the same storage location as unchanged and a new spool or a typed location as changed', () => {
    expect(placementUnchanged({ printerId: null, locationId: 'shelf' }, { printerId: null, locationId: 'shelf' })).toBe(true);
    expect(placementUnchanged(null, { printerId: 'voron', locationId: null })).toBe(false);
    expect(placementUnchanged({ printerId: null, locationId: null }, { printerId: null, locationId: null })).toBe(false);
  });
});

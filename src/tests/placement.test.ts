import { describe, expect, it } from 'vitest';
import { PUT_AWAY_LOCATION_ID } from '../shared/locations';
import type { Filament } from '../shared/types';
import { placementFields } from '../client/lib/placement';

const spool = (overrides: Partial<Filament>): Filament => ({
  id: 'spool', brand: 'Acme', colorName: 'Red', colorHex: '#FF0000', colorFamily: 'red', material: 'PLA', diameterMm: 1.75,
  freshWeightG: 1000, remainingWeightG: 1000, quantity: 1, location: '', locationId: null, locationConfirmedAt: null,
  lastLocationId: null, printerId: null, photoUrl: null, notes: '', source: 'manual', sourced: null, createdAt: '', updatedAt: '',
  ...overrides,
} as Filament);
const choice = { printerId: null, locationId: null, location: undefined, mountedIds: [], loadAsAdditional: false, retireId: null };

describe('placementFields', () => {
  it('leaves placement out when the spool stays where the editor found it', () => {
    expect(placementFields(spool({ printerId: 'voron' }), { ...choice, printerId: 'voron' })).toEqual({});
  });

  it('sends a swap with the previewed spools and the used-up pick', () => {
    expect(placementFields(spool({ locationId: 'shelf' }), { ...choice, printerId: 'prusa', mountedIds: ['a', 'b'], retireId: 'a' })).toMatchObject({
      printerId: 'prusa', locationId: null, printerLoad: 'swap', retireFilamentId: 'a', expectedPrinterSpoolIds: ['a', 'b'],
    });
  });

  it('sends an empty preview for an empty printer so a spool loaded meanwhile is caught', () => {
    expect(placementFields(null, { ...choice, printerId: 'voron' })).toMatchObject({ printerLoad: 'swap', expectedPrinterSpoolIds: [] });
  });

  it('sends an additional load without a used-up pick or preview', () => {
    const fields = placementFields(null, { ...choice, printerId: 'prusa', mountedIds: ['a'], loadAsAdditional: true, retireId: 'a' });
    expect(fields).toMatchObject({ printerLoad: 'add', retireFilamentId: null });
    expect(fields).not.toHaveProperty('expectedPrinterSpoolIds');
  });

  it('requires the spool to still be in To put away when the editor puts a staged spool away', () => {
    const staged = spool({ locationId: PUT_AWAY_LOCATION_ID, lastLocationId: 'shelf' });
    expect(placementFields(staged, { ...choice, locationId: 'shelf' })).toMatchObject({ locationId: 'shelf', expectedLocationId: PUT_AWAY_LOCATION_ID });
    expect(placementFields(spool({ locationId: 'bin' }), { ...choice, locationId: 'shelf' })).not.toHaveProperty('expectedLocationId');
  });
});

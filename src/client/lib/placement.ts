import { isAwaitingPutAway, placementUnchanged, PUT_AWAY_LOCATION_ID } from '../../shared/locations';
import type { Filament, FilamentInput } from '../../shared/types';

export interface PlacementChoice {
  printerId: string | null;
  locationId: string | null;
  location: string | undefined;
  mountedIds: string[];
  loadAsAdditional: boolean;
  retireId: string | null;
}

export function placementFields(editing: Filament | null, choice: PlacementChoice): Partial<FilamentInput> {
  const placement = { printerId: choice.printerId, locationId: choice.locationId };
  if (placementUnchanged(editing, placement)) return {};
  const adding = choice.mountedIds.length > 0 && choice.loadAsAdditional;
  return {
    location: choice.location,
    ...placement,
    printerLoad: adding ? 'add' : 'swap',
    retireFilamentId: adding ? null : choice.retireId,
    ...(choice.printerId && !adding ? { expectedPrinterSpoolIds: choice.mountedIds } : {}),
    ...(editing && isAwaitingPutAway(editing) && !choice.printerId ? { expectedLocationId: PUT_AWAY_LOCATION_ID } : {}),
  };
}

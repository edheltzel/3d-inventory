import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PUT_AWAY_LOCATION_ID, PUT_AWAY_LOCATION_NAME } from '../shared/locations';
import { D1InventoryStore } from '../worker/db';
import { createTestD1Database } from './helpers/cfBindings';

describe('D1InventoryStore (Cloudflare D1 schema & CRUD)', () => {
  let store: D1InventoryStore;
  let db: D1Database;
  let closeDb: () => void;

  beforeEach(() => {
    const testDb = createTestD1Database();
    db = testDb.db;
    store = new D1InventoryStore(testDb.db);
    closeDb = testDb.close;
  });

  afterEach(() => {
    closeDb();
  });

  it('creates, filters, updates, and preserves sourced metadata on filaments', async () => {
    const created = await store.createFilament({
      brand: 'Bambu Lab',
      colorName: 'Matte Terracotta',
      colorHex: '#C65D3B',
      material: 'PLA',
      freshWeightG: 1000,
      remainingWeightG: 800,
      quantity: 2,
      source: 'ai_vision',
      sourced: {
        provider: 'openai',
        confidence: 'high',
        brand: 'Bambu Lab',
        material: 'PLA',
      },
    });

    expect(created.colorFamily).toBe('red-orange');
    expect(created.sourced?.provider).toBe('openai');

    const updated = await store.updateFilament(created.id, {
      remainingWeightG: 650,
      notes: 'Printed organizer tray',
    });

    expect(updated?.remainingWeightG).toBe(650);
    // Sourced metadata must never be clobbered by user edits
    expect(updated?.sourced?.provider).toBe('openai');
    expect(updated?.sourced?.brand).toBe('Bambu Lab');

    expect(await store.listFilaments({ material: 'PLA' })).toHaveLength(1);
    expect(await store.listFilaments({ material: 'PETG' })).toHaveLength(0);
    expect(await store.listFilaments({ search: 'terracotta' })).toHaveLength(1);
    expect(await store.listFilaments({ colorFamily: 'red-orange' })).toHaveLength(1);

    const deleted = await store.deleteFilament(created.id);
    expect(deleted?.id).toBe(created.id);
    expect(await store.listFilaments()).toHaveLength(0);
  });

  it('links filaments to printers without decrementing stock and preserves spools when printer deleted', async () => {
    const printer = await store.createPrinter({
      name: 'Prusa MK4S',
      brand: 'Prusa Research',
      model: 'MK4S',
      nozzleSizeMm: 0.4,
      status: 'active',
    });

    const spool = await store.createFilament({
      brand: 'Prusament',
      colorName: 'Prusa Orange',
      colorHex: '#F97316',
      material: 'PETG',
      remainingWeightG: 900,
      quantity: 1,
      location: printer.name,
      printerId: printer.id,
    });

    const loaded = await store.getPrinterById(printer.id);
    expect(loaded?.mountedFilaments).toHaveLength(1);
    expect(loaded?.mountedFilaments[0]?.id).toBe(spool.id);

    await store.deletePrinter(printer.id);
    const remainingSpool = await store.getFilamentById(spool.id);
    expect(remainingSpool).not.toBeNull();
    expect(remainingSpool?.printerId).toBeNull();
    expect(remainingSpool?.quantity).toBe(1);
  });

  it('swaps the loaded spool into To put away in one batch and keeps its last storage location', async () => {
    const printer = await store.createPrinter({ name: 'Prusa MK4S', brand: 'Prusa Research', model: 'MK4S' });
    const shelf = await store.ensureLocationPath('Workshop / Shelf 2');
    const loaded = await store.createFilament({
      brand: 'Prusament', colorName: 'Prusa Orange', colorHex: '#F97316', material: 'PETG', locationId: shelf?.id,
    });
    const onPrinter = await store.updateFilament(loaded.id, { printerId: printer.id, printerLoad: 'swap' });
    expect(onPrinter).toMatchObject({ printerId: printer.id, locationId: null, lastLocationId: shelf?.id });

    const incoming = await store.createFilament({ brand: 'Polymaker', colorName: 'Teal', colorHex: '#0D9488', material: 'PLA' });
    const batch = vi.spyOn(db, 'batch');
    const swapped = await store.updateFilament(incoming.id, { printerId: printer.id, printerLoad: 'swap' });
    expect(batch).toHaveBeenCalledTimes(1);
    expect(swapped).toMatchObject({ printerId: printer.id, location: 'Prusa MK4S' });

    const mounted = await store.getPrinterById(printer.id);
    expect(mounted?.mountedFilaments.map((spool) => spool.id)).toEqual([incoming.id]);
    const staged = await store.getFilamentById(loaded.id);
    expect(staged).toMatchObject({
      printerId: null,
      locationId: PUT_AWAY_LOCATION_ID,
      location: PUT_AWAY_LOCATION_NAME,
      lastLocationId: shelf?.id,
    });
    expect((await store.listLocations()).filter((location) => location.id === PUT_AWAY_LOCATION_ID)).toHaveLength(1);

    const putAway = await store.updateFilament(loaded.id, { locationId: shelf?.id });
    expect(putAway).toMatchObject({ locationId: shelf?.id, location: 'Workshop / Shelf 2', lastLocationId: shelf?.id });
  });

  it('deletes the selected outgoing spool in the same batch as the mount and leaves everything else alone on a stale pick', async () => {
    const printer = await store.createPrinter({ name: 'Prusa MK4S', brand: 'Prusa Research', model: 'MK4S' });
    const usedUp = await store.createFilament({ brand: 'Prusament', colorName: 'Empty', colorHex: '#F97316', material: 'PETG', printerId: printer.id, printerLoad: 'swap' });
    const incoming = await store.createFilament({ brand: 'Polymaker', colorName: 'Teal', colorHex: '#0D9488', material: 'PLA' });
    const stale = await store.createFilament({ brand: 'Polymaker', colorName: 'Stale', colorHex: '#0D9488', material: 'PLA' });

    await expect(store.updateFilament(incoming.id, { printerId: printer.id, printerLoad: 'swap', retireFilamentId: stale.id })).rejects.toThrow('no longer on this printer');
    expect(await store.getFilamentById(stale.id)).not.toBeNull();
    expect((await store.getFilamentById(incoming.id))?.printerId).toBeNull();

    const batch = vi.spyOn(db, 'batch');
    const swapped = await store.updateFilament(incoming.id, { printerId: printer.id, printerLoad: 'swap', retireFilamentId: usedUp.id });
    expect(batch).toHaveBeenCalledTimes(1);
    expect(swapped?.printerId).toBe(printer.id);
    expect(await store.getFilamentById(usedUp.id)).toBeNull();
    expect((await store.listLocations()).some((location) => location.id === PUT_AWAY_LOCATION_ID)).toBe(false);

    const created = await store.createFilament({
      brand: 'Bambu', colorName: 'Next', colorHex: '#FFFFFF', material: 'PLA', printerId: printer.id, printerLoad: 'swap', retireFilamentId: incoming.id,
    });
    expect(await store.getFilamentById(incoming.id)).toBeNull();
    expect((await store.getPrinterById(printer.id))?.mountedFilaments.map((spool) => spool.id)).toEqual([created.id]);
  });

  it('rejects a used-up delete when a competing swap took that spool off first, and changes nothing', async () => {
    const printer = await store.createPrinter({ name: 'Prusa MK4S', brand: 'Prusa Research', model: 'MK4S' });
    const usedUp = await store.createFilament({ brand: 'Prusament', colorName: 'Empty', colorHex: '#F97316', material: 'PETG', printerId: printer.id, printerLoad: 'swap' });
    const incoming = await store.createFilament({ brand: 'Polymaker', colorName: 'Teal', colorHex: '#0D9488', material: 'PLA' });
    const competitor = await store.createFilament({ brand: 'Hatchbox', colorName: 'White', colorHex: '#FFFFFF', material: 'PLA' });
    const read = store.getFilamentById.bind(store);
    let raced = false;
    vi.spyOn(store, 'getFilamentById').mockImplementation(async (id) => {
      const found = await read(id);
      if (id === usedUp.id && !raced) {
        raced = true;
        await store.updateFilament(competitor.id, { printerId: printer.id, printerLoad: 'swap' });
      }
      return found;
    });

    await expect(store.updateFilament(incoming.id, { printerId: printer.id, printerLoad: 'swap', retireFilamentId: usedUp.id })).rejects.toThrow('no longer on this printer');
    vi.restoreAllMocks();
    expect(await store.getFilamentById(usedUp.id)).toMatchObject({ printerId: null, locationId: PUT_AWAY_LOCATION_ID });
    expect((await store.getPrinterById(printer.id))?.mountedFilaments.map((spool) => spool.id)).toEqual([competitor.id]);
    expect((await store.getFilamentById(incoming.id))?.printerId).toBeNull();

    raced = false;
    const before = (await store.listFilaments()).length;
    vi.spyOn(store, 'getFilamentById').mockImplementation(async (id) => {
      const found = await read(id);
      if (id === competitor.id && !raced) {
        raced = true;
        await store.updateFilament(competitor.id, { printerId: null, location: 'Workshop / Shelf 3' });
      }
      return found;
    });
    await expect(store.createFilament({
      brand: 'Bambu', colorName: 'Next', colorHex: '#FFFFFF', material: 'PLA', printerId: printer.id, printerLoad: 'swap', retireFilamentId: competitor.id,
    })).rejects.toThrow('no longer on this printer');
    vi.restoreAllMocks();
    expect(await store.listFilaments()).toHaveLength(before);
    expect(await store.getFilamentById(competitor.id)).toMatchObject({ printerId: null, location: 'Workshop / Shelf 3' });
  });

  const raceOn = (trigger: string, competing: () => Promise<unknown>) => {
    const read = store.getFilamentById.bind(store);
    let raced = false;
    vi.spyOn(store, 'getFilamentById').mockImplementation(async (id) => {
      const found = await read(id);
      if (id === trigger && !raced) {
        raced = true;
        await competing();
      }
      return found;
    });
  };

  it('rolls back the whole swap when the incoming spool is deleted mid-request', async () => {
    const printer = await store.createPrinter({ name: 'Prusa MK4S', brand: 'Prusa Research', model: 'MK4S' });
    const usedUp = await store.createFilament({ brand: 'Prusament', colorName: 'Empty', colorHex: '#F97316', material: 'PETG', printerId: printer.id, printerLoad: 'swap' });
    const other = await store.createFilament({
      brand: 'Prusament', colorName: 'Other', colorHex: '#F97316', material: 'PETG', printerId: printer.id, printerLoad: 'add',
    });
    const incoming = await store.createFilament({ brand: 'Polymaker', colorName: 'Teal', colorHex: '#0D9488', material: 'PLA' });
    const mounted = async () => (await store.getPrinterById(printer.id))?.mountedFilaments.map((spool) => spool.id).sort();

    raceOn(usedUp.id, () => store.deleteFilament(incoming.id));
    await expect(store.updateFilament(incoming.id, { printerId: printer.id, printerLoad: 'swap', retireFilamentId: usedUp.id })).rejects.toThrow('Refresh and try again');
    vi.restoreAllMocks();
    expect(await store.getFilamentById(usedUp.id)).toMatchObject({ printerId: printer.id });
    expect(await mounted()).toEqual([usedUp.id, other.id].sort());
    expect((await store.listLocations()).some((location) => location.id === PUT_AWAY_LOCATION_ID)).toBe(false);
  });

  it('rolls back the whole swap when the used-up spool is deleted mid-request', async () => {
    const printer = await store.createPrinter({ name: 'Prusa MK4S', brand: 'Prusa Research', model: 'MK4S' });
    const usedUp = await store.createFilament({ brand: 'Prusament', colorName: 'Empty', colorHex: '#F97316', material: 'PETG', printerId: printer.id, printerLoad: 'swap' });
    const other = await store.createFilament({
      brand: 'Prusament', colorName: 'Other', colorHex: '#F97316', material: 'PETG', printerId: printer.id, printerLoad: 'add',
    });
    const incoming = await store.createFilament({ brand: 'Polymaker', colorName: 'Teal', colorHex: '#0D9488', material: 'PLA' });
    const mounted = async () => (await store.getPrinterById(printer.id))?.mountedFilaments.map((spool) => spool.id).sort();

    raceOn(usedUp.id, () => store.deleteFilament(usedUp.id));
    await expect(store.updateFilament(incoming.id, { printerId: printer.id, printerLoad: 'swap', retireFilamentId: usedUp.id })).rejects.toThrow('no longer on this printer');
    vi.restoreAllMocks();
    expect(await mounted()).toEqual([other.id]);
    expect((await store.getFilamentById(incoming.id))?.printerId).toBeNull();

    raceOn(other.id, () => store.deleteFilament(other.id));
    await expect(store.createFilament({
      brand: 'Bambu', colorName: 'Fresh', colorHex: '#FFFFFF', material: 'PLA', printerId: printer.id, printerLoad: 'swap', retireFilamentId: other.id,
    })).rejects.toThrow('no longer on this printer');
    vi.restoreAllMocks();
    expect((await store.listFilaments()).map((spool) => spool.id)).toEqual([incoming.id]);
  });

  it('keeps the loaded spool when a request leaves out printerLoad, as an older app does', async () => {
    const printer = await store.createPrinter({ name: 'Bambu X1C', brand: 'Bambu Lab', model: 'X1C' });
    const loaded = await store.createFilament({ brand: 'Bambu', colorName: 'Black', colorHex: '#000000', material: 'PLA', printerId: printer.id });
    const created = await store.createFilament({ brand: 'Bambu', colorName: 'White', colorHex: '#FFFFFF', material: 'PLA', printerId: printer.id });
    const moved = await store.createFilament({ brand: 'Bambu', colorName: 'Red', colorHex: '#FF0000', material: 'PLA' });
    await store.updateFilament(moved.id, { printerId: printer.id });
    expect((await store.getPrinterById(printer.id))?.mountedFilaments.map((spool) => spool.id).sort()).toEqual([loaded.id, created.id, moved.id].sort());
    expect((await store.listLocations()).some((location) => location.id === PUT_AWAY_LOCATION_ID)).toBe(false);
  });

  it('keeps the placement a concurrent swap wrote when a notes-only edit lands after it', async () => {
    const printer = await store.createPrinter({ name: 'Prusa MK4S', brand: 'Prusa Research', model: 'MK4S' });
    const loaded = await store.createFilament({ brand: 'Prusament', colorName: 'Orange', colorHex: '#F97316', material: 'PETG', printerId: printer.id });
    const replacement = await store.createFilament({ brand: 'Polymaker', colorName: 'Teal', colorHex: '#0D9488', material: 'PLA' });
    raceOn(loaded.id, () => store.updateFilament(replacement.id, { printerId: printer.id, printerLoad: 'swap' }));

    const edited = await store.updateFilament(loaded.id, { notes: 'Dried 4h' });
    vi.restoreAllMocks();
    expect(edited).toMatchObject({ notes: 'Dried 4h', printerId: null, locationId: PUT_AWAY_LOCATION_ID });
    expect((await store.getPrinterById(printer.id))?.mountedFilaments.map((spool) => spool.id)).toEqual([replacement.id]);
  });

  it('rejects a swap when another spool went on the printer after the preview, and changes nothing', async () => {
    const printer = await store.createPrinter({ name: 'Prusa MK4S', brand: 'Prusa Research', model: 'MK4S' });
    const previewed = await store.createFilament({ brand: 'Prusament', colorName: 'Orange', colorHex: '#F97316', material: 'PETG', printerId: printer.id });
    const incoming = await store.createFilament({ brand: 'Polymaker', colorName: 'Teal', colorHex: '#0D9488', material: 'PLA' });
    const unseen = await store.createFilament({
      brand: 'Hatchbox', colorName: 'White', colorHex: '#FFFFFF', material: 'PLA', printerId: printer.id, printerLoad: 'add',
    });

    await expect(store.updateFilament(incoming.id, {
      printerId: printer.id, printerLoad: 'swap', expectedPrinterSpoolIds: [previewed.id],
    })).rejects.toThrow('The spools on that printer changed');
    expect((await store.getPrinterById(printer.id))?.mountedFilaments.map((spool) => spool.id).sort()).toEqual([previewed.id, unseen.id].sort());
    expect((await store.getFilamentById(incoming.id))?.printerId).toBeNull();

    await expect(store.createFilament({
      brand: 'Bambu', colorName: 'Fresh', colorHex: '#FFFFFF', material: 'PLA', printerId: printer.id, printerLoad: 'swap', expectedPrinterSpoolIds: [unseen.id],
    })).rejects.toThrow('The spools on that printer changed');

    const shelf = await store.ensureLocationPath('Workshop / Shelf 2');
    await expect(store.updateFilament(incoming.id, {
      printerId: printer.id, printerLoad: 'swap', expectedPrinterSpoolIds: [previewed.id, unseen.id, shelf?.id ?? ''],
    })).rejects.toThrow('The spools on that printer changed');
    await store.updateFilament(unseen.id, { printerId: null, locationId: shelf?.id });
    await expect(store.updateFilament(incoming.id, {
      printerId: printer.id, printerLoad: 'swap', expectedPrinterSpoolIds: [previewed.id, unseen.id],
    })).rejects.toThrow('The spools on that printer changed');
    expect(await store.getFilamentById(unseen.id)).toMatchObject({ printerId: null, locationId: shelf?.id });
    expect((await store.getFilamentById(previewed.id))?.printerId).toBe(printer.id);

    const swapped = await store.updateFilament(incoming.id, {
      printerId: printer.id, printerLoad: 'swap', expectedPrinterSpoolIds: [previewed.id],
    });
    expect(swapped?.printerId).toBe(printer.id);
    expect((await store.getPrinterById(printer.id))?.mountedFilaments.map((spool) => spool.id)).toEqual([incoming.id]);
  });

  it('refuses a put back once the spool has left To put away', async () => {
    const printer = await store.createPrinter({ name: 'Prusa MK4S', brand: 'Prusa Research', model: 'MK4S' });
    const shelf = await store.ensureLocationPath('Workshop / Shelf 2');
    const spool = await store.createFilament({ brand: 'Prusament', colorName: 'Orange', colorHex: '#F97316', material: 'PETG', locationId: shelf?.id });
    await store.updateFilament(spool.id, { printerId: printer.id, printerLoad: 'swap' });
    const incoming = await store.createFilament({ brand: 'Polymaker', colorName: 'Teal', colorHex: '#0D9488', material: 'PLA' });
    await store.updateFilament(incoming.id, { printerId: printer.id, printerLoad: 'swap' });
    expect((await store.getFilamentById(spool.id))?.locationId).toBe(PUT_AWAY_LOCATION_ID);

    await store.updateFilament(spool.id, { printerId: printer.id, printerLoad: 'add' });
    await expect(store.updateFilament(spool.id, { locationId: shelf?.id, expectedLocationId: PUT_AWAY_LOCATION_ID })).rejects.toThrow('has moved');
    expect(await store.getFilamentById(spool.id)).toMatchObject({ printerId: printer.id, locationId: null });

    await store.updateFilament(spool.id, { printerId: null, location: 'Garage' });
    await expect(store.updateFilament(spool.id, { locationId: shelf?.id, expectedLocationId: PUT_AWAY_LOCATION_ID })).rejects.toThrow('has moved');
    expect((await store.getFilamentById(spool.id))?.location).toBe('Garage');
  });

  it('loads an additional spool when asked and swaps on create', async () => {
    const printer = await store.createPrinter({ name: 'Bambu X1C', brand: 'Bambu Lab', model: 'X1C' });
    const first = await store.createFilament({ brand: 'Bambu', colorName: 'Black', colorHex: '#000000', material: 'PLA', printerId: printer.id, printerLoad: 'swap' });
    const second = await store.createFilament({
      brand: 'Bambu', colorName: 'White', colorHex: '#FFFFFF', material: 'PLA', printerId: printer.id, printerLoad: 'add',
    });
    expect((await store.getPrinterById(printer.id))?.mountedFilaments.map((spool) => spool.id).sort()).toEqual([first.id, second.id].sort());

    const third = await store.createFilament({ brand: 'Bambu', colorName: 'Red', colorHex: '#FF0000', material: 'PLA', printerId: printer.id, printerLoad: 'swap' });
    expect((await store.getPrinterById(printer.id))?.mountedFilaments.map((spool) => spool.id)).toEqual([third.id]);
    expect(await store.getFilamentById(first.id)).toMatchObject({ locationId: PUT_AWAY_LOCATION_ID, lastLocationId: null });
    expect(await store.getFilamentById(second.id)).toMatchObject({ locationId: PUT_AWAY_LOCATION_ID });

    const edited = await store.updateFilament(third.id, { printerId: printer.id, notes: 'Same printer' });
    expect(edited?.printerId).toBe(printer.id);
    expect((await store.getFilamentById(first.id))?.locationId).toBe(PUT_AWAY_LOCATION_ID);
  });

  it('logs maintenance history atomically and advances recurring tasks while completing one-off tasks', async () => {
    const printer = await store.createPrinter({
      name: 'Bambu X1C',
      brand: 'Bambu Lab',
      model: 'X1-Carbon',
    });

    const recurring = await store.createMaintenanceTask(
      printer.id,
      {
        title: 'Lubricate Z lead screws',
        intervalDays: 30,
        dueDate: '2026-11-20',
      },
      '2026-11-22'
    );
    expect(recurring?.urgency).toBe('overdue');

    const oneOff = await store.createMaintenanceTask(
      printer.id,
      {
        title: 'Replace carbon filter',
        intervalDays: null,
        dueDate: '2026-11-24',
      },
      '2026-11-22'
    );
    expect(oneOff?.urgency).toBe('due_soon');

    const completedRecurring = await store.completeMaintenanceTask(
      recurring!.id,
      { notes: 'Used PTFE grease', completedDate: '2026-11-22' },
      '2026-11-22'
    );
    expect(completedRecurring?.task.status).toBe('pending');
    expect(completedRecurring?.task.dueDate).toBe('2026-12-22');
    expect(completedRecurring?.task.urgency).toBe('upcoming');
    expect(completedRecurring?.historyEntry.notes).toBe('Used PTFE grease');

    const completedOneOff = await store.completeMaintenanceTask(
      oneOff!.id,
      { notes: 'Installed fresh pellets', completedDate: '2026-11-22' },
      '2026-11-22'
    );
    expect(completedOneOff?.task.status).toBe('completed');
    expect(completedOneOff?.task.urgency).toBe('completed');

    const hydrated = await store.getPrinterById(printer.id, '2026-11-22');
    expect(hydrated?.history).toHaveLength(2);
    expect(hydrated?.overdueCount).toBe(0);
    expect(hydrated?.dueSoonCount).toBe(0);
  });

  it('stores a spool under a location path and rewrites that path on rename', async () => {
    const room = await store.createLocation({ name: 'Workshop' });
    const shelf = await store.createLocation({ name: 'Shelf 1', parentId: room.id });

    await expect(store.createLocation({ name: 'Too deep', parentId: shelf.id })
      .then((bin) => store.createLocation({ name: 'a', parentId: bin.id }))
      .then((level4) => store.createLocation({ name: 'b', parentId: level4.id }))
      .then((level5) => store.createLocation({ name: 'c', parentId: level5.id }))
      .then((level6) => store.createLocation({ name: 'past the limit', parentId: level6.id }))
    ).rejects.toThrow(/6 levels/);

    const spool = await store.createFilament({
      brand: 'Hatchbox',
      colorName: 'Black',
      colorHex: '#18181B',
      material: 'PLA',
      locationId: shelf.id,
    });
    expect(spool.location).toBe('Workshop / Shelf 1');
    expect(spool.locationConfirmedAt).toBeTruthy();

    await store.renameLocation(room.id, 'Garage');
    const renamed = await store.getFilamentById(spool.id);
    expect(renamed?.location).toBe('Garage / Shelf 1');

    const typed = await store.createFilament({
      brand: 'Polymaker',
      colorName: 'Green',
      colorHex: '#16A34A',
      material: 'PETG',
      location: 'Loft / Rack 2',
    });
    expect(typed.location).toBe('Loft / Rack 2');
    expect(typed.locationId).toBeTruthy();

    const movedToRoom = await store.updateFilament(spool.id, { locationId: room.id });
    expect(movedToRoom).toMatchObject({ locationId: room.id, location: 'Garage' });
    const movedByName = await store.updateFilament(spool.id, { location: 'Garage' });
    expect(movedByName).toMatchObject({ locationId: room.id, location: 'Garage' });
  });


  it('assigns the default location and honors a text-only move without refreshing unchanged locations', async () => {
    const spool = await store.createFilament({ brand: 'Hatchbox', colorName: 'Black', colorHex: '#18181B', material: 'PLA' });
    expect(spool.location).toBe('Workshop / Shelf 1 / Bin 1');
    expect(spool.locationId).toBeTruthy();

    await store.confirmFilamentLocation(spool.id, '2026-01-01T00:00:00Z');
    const unchanged = await store.updateFilament(spool.id, { location: spool.location, locationId: spool.locationId, notes: 'Edited' });
    expect(unchanged?.locationConfirmedAt).toBe('2026-01-01T00:00:00Z');

    const moved = await store.updateFilament(spool.id, { location: 'Garage / Shelf 2' });
    expect(moved?.location).toBe('Garage / Shelf 2');
    expect(moved?.locationId).toBeTruthy();
    expect(moved?.locationId).not.toBe(spool.locationId);
    expect(moved?.locationConfirmedAt).not.toBe(unchanged?.locationConfirmedAt);
  });

  it('links an existing plain-text location into the tree on first read', async () => {
    const opened = createTestD1Database();
    opened.raw
      .prepare(
        `INSERT INTO filaments (
          id, brand, color_name, color_hex, color_family, material, location, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        'legacy-1',
        'Hatchbox',
        'Black',
        '#18181B',
        'black-gray',
        'PLA',
        'Workshop / Shelf 1 / Bin 1',
        '2026-11-01T00:00:00Z',
        '2026-11-01T00:00:00Z'
      );
    try {
      const legacy = new D1InventoryStore(opened.db);
      await legacy.createLocation({ name: 'Garage' });
      const locations = await legacy.listLocations();
      expect(locations.map((location) => location.name).sort()).toEqual(['Bin 1', 'Garage', 'Shelf 1', 'Workshop']);

      const spool = await legacy.getFilamentById('legacy-1');
      expect(spool?.locationId).toBe(locations.find((location) => location.name === 'Bin 1')?.id);
      expect(spool?.location).toBe('Workshop / Shelf 1 / Bin 1');
      expect(spool?.locationConfirmedAt).toBeNull();
      const confirmed = await legacy.confirmFilamentLocation('legacy-1', '2026-12-05T00:00:00Z');
      expect(confirmed?.locationConfirmedAt).toBe('2026-12-05T00:00:00Z');
    } finally {
      opened.close();
    }
  });
});

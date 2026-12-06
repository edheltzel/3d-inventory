import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { D1InventoryStore } from '../worker/db';
import { createTestD1Database } from './helpers/cfBindings';

describe('D1InventoryStore (Cloudflare D1 schema & CRUD)', () => {
  let store: D1InventoryStore;
  let closeDb: () => void;

  beforeEach(() => {
    const testDb = createTestD1Database();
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

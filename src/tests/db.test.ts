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
});

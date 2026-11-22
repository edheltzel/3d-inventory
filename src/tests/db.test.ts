import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { InventoryStore } from '../server/db.js';

describe('InventoryStore (SQLite persistence)', () => {
  let store: InventoryStore;

  beforeEach(() => {
    store = new InventoryStore(':memory:');
  });

  afterEach(() => {
    store.close();
  });

  it('creates, filters, updates, and preserves sourced metadata on filaments', () => {
    const created = store.createFilament({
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

    const updated = store.updateFilament(created.id, {
      remainingWeightG: 650,
      notes: 'Printed organizer tray',
    });

    expect(updated?.remainingWeightG).toBe(650);
    // Sourced metadata must never be clobbered by user edits
    expect(updated?.sourced?.provider).toBe('openai');
    expect(updated?.sourced?.brand).toBe('Bambu Lab');

    expect(store.listFilaments({ material: 'PLA' })).toHaveLength(1);
    expect(store.listFilaments({ material: 'PETG' })).toHaveLength(0);
    expect(store.listFilaments({ search: 'terracotta' })).toHaveLength(1);
    expect(store.listFilaments({ colorFamily: 'red-orange' })).toHaveLength(1);

    const deleted = store.deleteFilament(created.id);
    expect(deleted?.id).toBe(created.id);
    expect(store.listFilaments()).toHaveLength(0);
  });

  it('links filaments to printers without decrementing stock and preserves spools when printer deleted', () => {
    const printer = store.createPrinter({
      name: 'Prusa MK4S',
      brand: 'Prusa Research',
      model: 'MK4S',
      nozzleSizeMm: 0.4,
      status: 'active',
    });

    const spool = store.createFilament({
      brand: 'Prusament',
      colorName: 'Prusa Orange',
      colorHex: '#F97316',
      material: 'PETG',
      remainingWeightG: 900,
      quantity: 1,
      location: printer.name,
      printerId: printer.id,
    });

    const loaded = store.getPrinterById(printer.id);
    expect(loaded?.mountedFilaments).toHaveLength(1);
    expect(loaded?.mountedFilaments[0]?.id).toBe(spool.id);

    // Deleting printer keeps the filament spool in inventory
    store.deletePrinter(printer.id);
    const remainingSpool = store.getFilamentById(spool.id);
    expect(remainingSpool).not.toBeNull();
    expect(remainingSpool?.printerId).toBeNull();
    expect(remainingSpool?.quantity).toBe(1);
  });

  it('logs maintenance history and advances recurring tasks while completing one-off tasks', () => {
    const printer = store.createPrinter({
      name: 'Bambu X1C',
      brand: 'Bambu Lab',
      model: 'X1-Carbon',
    });

    const recurring = store.createMaintenanceTask(
      printer.id,
      {
        title: 'Lubricate Z lead screws',
        intervalDays: 30,
        dueDate: '2026-11-20',
      },
      '2026-11-22'
    );
    expect(recurring?.urgency).toBe('overdue');

    const oneOff = store.createMaintenanceTask(
      printer.id,
      {
        title: 'Replace carbon filter',
        intervalDays: null,
        dueDate: '2026-11-24',
      },
      '2026-11-22'
    );
    expect(oneOff?.urgency).toBe('due_soon');

    const completedRecurring = store.completeMaintenanceTask(
      recurring!.id,
      { notes: 'Used PTFE grease', completedDate: '2026-11-22' },
      '2026-11-22'
    );
    expect(completedRecurring?.task.status).toBe('pending');
    expect(completedRecurring?.task.dueDate).toBe('2026-12-22');
    expect(completedRecurring?.task.urgency).toBe('upcoming');
    expect(completedRecurring?.historyEntry.notes).toBe('Used PTFE grease');

    const completedOneOff = store.completeMaintenanceTask(
      oneOff!.id,
      { notes: 'Installed fresh pellets', completedDate: '2026-11-22' },
      '2026-11-22'
    );
    expect(completedOneOff?.task.status).toBe('completed');
    expect(completedOneOff?.task.urgency).toBe('completed');

    const hydrated = store.getPrinterById(printer.id, '2026-11-22');
    expect(hydrated?.history).toHaveLength(2);
    expect(hydrated?.overdueCount).toBe(0);
    expect(hydrated?.dueSoonCount).toBe(0);
  });
});

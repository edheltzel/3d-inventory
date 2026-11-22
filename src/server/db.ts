import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  type Filament,
  type FilamentInput,
  type FilamentMaterial,
  type FilamentSource,
  type FilamentSourcedData,
  type MaintenanceHistoryEntry,
  type MaintenanceTask,
  type MaintenanceTaskInput,
  type Printer,
  type PrinterInput,
  type PrinterStatus,
  type PrinterWithDetails,
} from '../shared/types.js';
import { classifyColorFamily, normalizeHexColor } from '../shared/colors.js';
import {
  computeMaintenanceUrgency,
  computeNextTaskStateOnComplete,
  todayIsoDate,
} from './maintenance.js';

export const DEFAULT_FILAMENT_LOCATION = 'Workshop / Shelf 1 / Bin 1';

interface FilamentRow {
  id: string;
  brand: string;
  color_name: string;
  color_hex: string;
  color_family: string;
  material: string;
  diameter_mm: number;
  fresh_weight_g: number;
  remaining_weight_g: number;
  quantity: number;
  location: string;
  printer_id: string | null;
  photo_url: string | null;
  notes: string;
  source: string;
  sourced_json: string | null;
  created_at: string;
  updated_at: string;
}

interface PrinterRow {
  id: string;
  name: string;
  brand: string;
  model: string;
  nozzle_size_mm: number;
  status: string;
  photo_url: string | null;
  notes: string;
  created_at: string;
  updated_at: string;
}

interface MaintenanceTaskRow {
  id: string;
  printer_id: string;
  title: string;
  category: string;
  interval_days: number | null;
  due_date: string;
  status: string;
  last_completed_at: string | null;
  notes: string;
  created_at: string;
  updated_at: string;
}

interface MaintenanceHistoryRow {
  id: string;
  task_id: string | null;
  printer_id: string;
  task_title: string;
  completed_at: string;
  notes: string;
}

export class InventoryStore {
  private readonly db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS printers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        brand TEXT NOT NULL DEFAULT '',
        model TEXT NOT NULL DEFAULT '',
        nozzle_size_mm REAL NOT NULL DEFAULT 0.4,
        status TEXT NOT NULL DEFAULT 'idle',
        photo_url TEXT,
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS filaments (
        id TEXT PRIMARY KEY,
        brand TEXT NOT NULL,
        color_name TEXT NOT NULL,
        color_hex TEXT NOT NULL,
        color_family TEXT NOT NULL,
        material TEXT NOT NULL,
        diameter_mm REAL NOT NULL DEFAULT 1.75,
        fresh_weight_g INTEGER NOT NULL DEFAULT 1000,
        remaining_weight_g INTEGER NOT NULL DEFAULT 1000,
        quantity INTEGER NOT NULL DEFAULT 1,
        location TEXT NOT NULL DEFAULT '${DEFAULT_FILAMENT_LOCATION}',
        printer_id TEXT REFERENCES printers(id) ON DELETE SET NULL,
        photo_url TEXT,
        notes TEXT NOT NULL DEFAULT '',
        source TEXT NOT NULL DEFAULT 'manual',
        sourced_json TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS maintenance_tasks (
        id TEXT PRIMARY KEY,
        printer_id TEXT NOT NULL REFERENCES printers(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'general',
        interval_days INTEGER,
        due_date TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        last_completed_at TEXT,
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS maintenance_history (
        id TEXT PRIMARY KEY,
        task_id TEXT REFERENCES maintenance_tasks(id) ON DELETE SET NULL,
        printer_id TEXT NOT NULL REFERENCES printers(id) ON DELETE CASCADE,
        task_title TEXT NOT NULL,
        completed_at TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT ''
      );

      CREATE INDEX IF NOT EXISTS idx_filaments_material ON filaments(material);
      CREATE INDEX IF NOT EXISTS idx_filaments_brand ON filaments(brand);
      CREATE INDEX IF NOT EXISTS idx_filaments_color_family ON filaments(color_family);
      CREATE INDEX IF NOT EXISTS idx_filaments_printer ON filaments(printer_id);
      CREATE INDEX IF NOT EXISTS idx_maintenance_printer ON maintenance_tasks(printer_id);
      CREATE INDEX IF NOT EXISTS idx_maintenance_history_printer ON maintenance_history(printer_id);
    `);
  }

  close(): void {
    this.db.close();
  }

  private mapFilamentRow(row: FilamentRow): Filament {
    let sourced: FilamentSourcedData | null = null;
    if (row.sourced_json) {
      try {
        sourced = JSON.parse(row.sourced_json) as FilamentSourcedData;
      } catch {
        sourced = null;
      }
    }

    return {
      id: row.id,
      brand: row.brand,
      colorName: row.color_name,
      colorHex: row.color_hex,
      colorFamily: row.color_family as Filament['colorFamily'],
      material: row.material as FilamentMaterial,
      diameterMm: row.diameter_mm,
      freshWeightG: row.fresh_weight_g,
      remainingWeightG: row.remaining_weight_g,
      quantity: row.quantity,
      location: row.location,
      printerId: row.printer_id,
      photoUrl: row.photo_url,
      notes: row.notes,
      source: row.source as FilamentSource,
      sourced,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private mapPrinterRow(row: PrinterRow): Printer {
    return {
      id: row.id,
      name: row.name,
      brand: row.brand,
      model: row.model,
      nozzleSizeMm: row.nozzle_size_mm,
      status: row.status as PrinterStatus,
      photoUrl: row.photo_url,
      notes: row.notes,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private mapMaintenanceTaskRow(row: MaintenanceTaskRow, referenceDate?: string): MaintenanceTask {
    const status = row.status === 'completed' ? 'completed' : 'pending';
    const { urgency, daysUntilDue } = computeMaintenanceUrgency(
      status,
      row.due_date,
      referenceDate
    );

    return {
      id: row.id,
      printerId: row.printer_id,
      title: row.title,
      category: row.category,
      intervalDays: row.interval_days,
      dueDate: row.due_date,
      status,
      urgency,
      daysUntilDue,
      lastCompletedAt: row.last_completed_at,
      notes: row.notes,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private mapHistoryRow(row: MaintenanceHistoryRow): MaintenanceHistoryEntry {
    return {
      id: row.id,
      taskId: row.task_id,
      printerId: row.printer_id,
      taskTitle: row.task_title,
      completedAt: row.completed_at,
      notes: row.notes,
    };
  }

  // ---- Filaments ----

  listFilaments(filters?: {
    search?: string;
    material?: string;
    brand?: string;
    colorFamily?: string;
  }): Filament[] {
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (filters?.material && filters.material !== 'all') {
      conditions.push('material = ?');
      params.push(filters.material);
    }
    if (filters?.brand && filters.brand !== 'all') {
      conditions.push('LOWER(brand) = LOWER(?)');
      params.push(filters.brand);
    }
    if (filters?.colorFamily && filters.colorFamily !== 'all') {
      conditions.push('color_family = ?');
      params.push(filters.colorFamily);
    }
    if (filters?.search?.trim()) {
      const q = `%${filters.search.trim().toLowerCase()}%`;
      conditions.push(
        '(LOWER(brand) LIKE ? OR LOWER(color_name) LIKE ? OR LOWER(material) LIKE ? OR LOWER(location) LIKE ? OR LOWER(notes) LIKE ?)'
      );
      params.push(q, q, q, q, q);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const stmt = this.db.prepare(
      `SELECT * FROM filaments ${whereClause} ORDER BY updated_at DESC, created_at DESC`
    );
    const rows = stmt.all(...params) as unknown as FilamentRow[];
    return rows.map((row) => this.mapFilamentRow(row));
  }

  getFilamentById(id: string): Filament | null {
    const row = this.db
      .prepare('SELECT * FROM filaments WHERE id = ?')
      .get(id) as unknown as FilamentRow | undefined;
    return row ? this.mapFilamentRow(row) : null;
  }

  createFilament(input: FilamentInput): Filament {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const colorHex = normalizeHexColor(input.colorHex, '#6B7280');
    const colorFamily = classifyColorFamily(colorHex);
    const freshWeightG = Math.max(0, Math.round(input.freshWeightG ?? 1000));
    const remainingWeightG = Math.max(
      0,
      Math.round(input.remainingWeightG ?? freshWeightG)
    );
    const quantity = Math.max(1, Math.round(input.quantity ?? 1));
    const diameterMm = Number((input.diameterMm ?? 1.75).toFixed(2));
    const location = input.location?.trim() || DEFAULT_FILAMENT_LOCATION;
    const printerId = input.printerId || null;
    const source: FilamentSource = input.source ?? 'manual';
    const sourcedJson = input.sourced ? JSON.stringify(input.sourced) : null;

    this.db
      .prepare(
        `INSERT INTO filaments (
          id, brand, color_name, color_hex, color_family, material,
          diameter_mm, fresh_weight_g, remaining_weight_g, quantity,
          location, printer_id, photo_url, notes, source, sourced_json,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.brand.trim() || 'Generic',
        input.colorName.trim() || 'Unknown Color',
        colorHex,
        colorFamily,
        input.material,
        diameterMm,
        freshWeightG,
        remainingWeightG,
        quantity,
        location,
        printerId,
        input.photoUrl ?? null,
        input.notes?.trim() ?? '',
        source,
        sourcedJson,
        now,
        now
      );

    return this.getFilamentById(id)!;
  }

  updateFilament(id: string, patch: Partial<FilamentInput>): Filament | null {
    const existing = this.getFilamentById(id);
    if (!existing) return null;

    const now = new Date().toISOString();
    const colorHex =
      patch.colorHex !== undefined
        ? normalizeHexColor(patch.colorHex, existing.colorHex)
        : existing.colorHex;
    const colorFamily = classifyColorFamily(colorHex);
    const brand = patch.brand !== undefined ? patch.brand.trim() || 'Generic' : existing.brand;
    const colorName =
      patch.colorName !== undefined ? patch.colorName.trim() || 'Unknown Color' : existing.colorName;
    const material = patch.material ?? existing.material;
    const diameterMm =
      patch.diameterMm !== undefined ? Number(patch.diameterMm.toFixed(2)) : existing.diameterMm;
    const freshWeightG =
      patch.freshWeightG !== undefined ? Math.max(0, Math.round(patch.freshWeightG)) : existing.freshWeightG;
    const remainingWeightG =
      patch.remainingWeightG !== undefined
        ? Math.max(0, Math.round(patch.remainingWeightG))
        : existing.remainingWeightG;
    const quantity =
      patch.quantity !== undefined ? Math.max(1, Math.round(patch.quantity)) : existing.quantity;
    const location =
      patch.location !== undefined
        ? patch.location.trim() || DEFAULT_FILAMENT_LOCATION
        : existing.location;
    const printerId = patch.printerId !== undefined ? patch.printerId : existing.printerId;
    const photoUrl = patch.photoUrl !== undefined ? patch.photoUrl : existing.photoUrl;
    const notes = patch.notes !== undefined ? patch.notes.trim() : existing.notes;
    // Preserve sourced metadata — user edits never overwrite sourced_json
    const sourcedJson = existing.sourced ? JSON.stringify(existing.sourced) : null;

    this.db
      .prepare(
        `UPDATE filaments SET
          brand = ?, color_name = ?, color_hex = ?, color_family = ?, material = ?,
          diameter_mm = ?, fresh_weight_g = ?, remaining_weight_g = ?, quantity = ?,
          location = ?, printer_id = ?, photo_url = ?, notes = ?, sourced_json = ?,
          updated_at = ?
        WHERE id = ?`
      )
      .run(
        brand,
        colorName,
        colorHex,
        colorFamily,
        material,
        diameterMm,
        freshWeightG,
        remainingWeightG,
        quantity,
        location,
        printerId,
        photoUrl,
        notes,
        sourcedJson,
        now,
        id
      );

    return this.getFilamentById(id);
  }

  deleteFilament(id: string): Filament | null {
    const existing = this.getFilamentById(id);
    if (!existing) return null;
    this.db.prepare('DELETE FROM filaments WHERE id = ?').run(id);
    return existing;
  }

  // ---- Printers ----

  listPrinters(referenceDate?: string): PrinterWithDetails[] {
    const printerRows = this.db
      .prepare('SELECT * FROM printers ORDER BY created_at ASC')
      .all() as unknown as PrinterRow[];

    return printerRows.map((row) => this.hydratePrinter(this.mapPrinterRow(row), referenceDate));
  }

  getPrinterById(id: string, referenceDate?: string): PrinterWithDetails | null {
    const row = this.db
      .prepare('SELECT * FROM printers WHERE id = ?')
      .get(id) as unknown as PrinterRow | undefined;
    if (!row) return null;
    return this.hydratePrinter(this.mapPrinterRow(row), referenceDate);
  }

  private hydratePrinter(printer: Printer, referenceDate?: string): PrinterWithDetails {
    const taskRows = this.db
      .prepare(
        `SELECT * FROM maintenance_tasks
         WHERE printer_id = ?
         ORDER BY
           CASE WHEN status = 'completed' THEN 1 ELSE 0 END ASC,
           due_date ASC,
           created_at ASC`
      )
      .all(printer.id) as unknown as MaintenanceTaskRow[];

    const tasks = taskRows.map((r) => this.mapMaintenanceTaskRow(r, referenceDate));

    const historyRows = this.db
      .prepare(
        `SELECT * FROM maintenance_history
         WHERE printer_id = ?
         ORDER BY completed_at DESC
         LIMIT 50`
      )
      .all(printer.id) as unknown as MaintenanceHistoryRow[];

    const history = historyRows.map((r) => this.mapHistoryRow(r));

    const mountedRows = this.db
      .prepare(
        `SELECT id, brand, color_name, color_hex, material, remaining_weight_g
         FROM filaments
         WHERE printer_id = ?
         ORDER BY updated_at DESC`
      )
      .all(printer.id) as unknown as Array<{
      id: string;
      brand: string;
      color_name: string;
      color_hex: string;
      material: string;
      remaining_weight_g: number;
    }>;

    const mountedFilaments = mountedRows.map((f) => ({
      id: f.id,
      brand: f.brand,
      colorName: f.color_name,
      colorHex: f.color_hex,
      material: f.material as FilamentMaterial,
      remainingWeightG: f.remaining_weight_g,
    }));

    const overdueCount = tasks.filter((t) => t.urgency === 'overdue').length;
    const dueSoonCount = tasks.filter((t) => t.urgency === 'due_soon').length;

    return {
      ...printer,
      tasks,
      history,
      mountedFilaments,
      overdueCount,
      dueSoonCount,
    };
  }

  createPrinter(input: PrinterInput): PrinterWithDetails {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const nozzleSizeMm = Number((input.nozzleSizeMm ?? 0.4).toFixed(2));
    const status: PrinterStatus = input.status ?? 'idle';

    this.db
      .prepare(
        `INSERT INTO printers (
          id, name, brand, model, nozzle_size_mm, status, photo_url, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.name.trim(),
        input.brand.trim(),
        input.model.trim(),
        nozzleSizeMm,
        status,
        input.photoUrl ?? null,
        input.notes?.trim() ?? '',
        now,
        now
      );

    return this.getPrinterById(id)!;
  }

  updatePrinter(id: string, patch: Partial<PrinterInput>): PrinterWithDetails | null {
    const existing = this.getPrinterById(id);
    if (!existing) return null;

    const now = new Date().toISOString();
    const name = patch.name !== undefined ? patch.name.trim() || existing.name : existing.name;
    const brand = patch.brand !== undefined ? patch.brand.trim() : existing.brand;
    const model = patch.model !== undefined ? patch.model.trim() : existing.model;
    const nozzleSizeMm =
      patch.nozzleSizeMm !== undefined
        ? Number(patch.nozzleSizeMm.toFixed(2))
        : existing.nozzleSizeMm;
    const status = patch.status ?? existing.status;
    const photoUrl = patch.photoUrl !== undefined ? patch.photoUrl : existing.photoUrl;
    const notes = patch.notes !== undefined ? patch.notes.trim() : existing.notes;

    this.db
      .prepare(
        `UPDATE printers SET
          name = ?, brand = ?, model = ?, nozzle_size_mm = ?, status = ?,
          photo_url = ?, notes = ?, updated_at = ?
        WHERE id = ?`
      )
      .run(name, brand, model, nozzleSizeMm, status, photoUrl, notes, now, id);

    return this.getPrinterById(id);
  }

  deletePrinter(id: string): PrinterWithDetails | null {
    const existing = this.getPrinterById(id);
    if (!existing) return null;
    this.db.prepare('DELETE FROM printers WHERE id = ?').run(id);
    return existing;
  }

  // ---- Maintenance Tasks ----

  getMaintenanceTaskById(taskId: string, referenceDate?: string): MaintenanceTask | null {
    const row = this.db
      .prepare('SELECT * FROM maintenance_tasks WHERE id = ?')
      .get(taskId) as unknown as MaintenanceTaskRow | undefined;
    return row ? this.mapMaintenanceTaskRow(row, referenceDate) : null;
  }

  createMaintenanceTask(
    printerId: string,
    input: MaintenanceTaskInput,
    referenceDate?: string
  ): MaintenanceTask | null {
    const printerExists = this.db
      .prepare('SELECT id FROM printers WHERE id = ?')
      .get(printerId);
    if (!printerExists) return null;

    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const intervalDays =
      input.intervalDays && input.intervalDays > 0 ? Math.round(input.intervalDays) : null;

    this.db
      .prepare(
        `INSERT INTO maintenance_tasks (
          id, printer_id, title, category, interval_days, due_date,
          status, last_completed_at, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'pending', NULL, ?, ?, ?)`
      )
      .run(
        id,
        printerId,
        input.title.trim(),
        input.category?.trim() || 'general',
        intervalDays,
        input.dueDate,
        input.notes?.trim() ?? '',
        now,
        now
      );

    return this.getMaintenanceTaskById(id, referenceDate);
  }

  updateMaintenanceTask(
    taskId: string,
    patch: Partial<MaintenanceTaskInput & { status: 'pending' | 'completed' }>,
    referenceDate?: string
  ): MaintenanceTask | null {
    const existing = this.getMaintenanceTaskById(taskId, referenceDate);
    if (!existing) return null;

    const now = new Date().toISOString();
    const title = patch.title !== undefined ? patch.title.trim() || existing.title : existing.title;
    const category =
      patch.category !== undefined ? patch.category.trim() || 'general' : existing.category;
    const intervalDays =
      patch.intervalDays !== undefined
        ? patch.intervalDays && patch.intervalDays > 0
          ? Math.round(patch.intervalDays)
          : null
        : existing.intervalDays;
    const dueDate = patch.dueDate ?? existing.dueDate;
    const status = patch.status ?? existing.status;
    const notes = patch.notes !== undefined ? patch.notes.trim() : existing.notes;

    this.db
      .prepare(
        `UPDATE maintenance_tasks SET
          title = ?, category = ?, interval_days = ?, due_date = ?,
          status = ?, notes = ?, updated_at = ?
        WHERE id = ?`
      )
      .run(title, category, intervalDays, dueDate, status, notes, now, taskId);

    return this.getMaintenanceTaskById(taskId, referenceDate);
  }

  completeMaintenanceTask(
    taskId: string,
    options?: { notes?: string; completedDate?: string },
    referenceDate?: string
  ): { task: MaintenanceTask; historyEntry: MaintenanceHistoryEntry } | null {
    const existing = this.getMaintenanceTaskById(taskId, referenceDate);
    if (!existing) return null;

    const completedDate = options?.completedDate || referenceDate || todayIsoDate();
    const completedAt = new Date().toISOString();
    const nextState = computeNextTaskStateOnComplete(
      { intervalDays: existing.intervalDays, dueDate: existing.dueDate },
      completedDate
    );

    const historyId = crypto.randomUUID();
    const historyNotes = options?.notes?.trim() ?? '';

    this.db.exec('BEGIN');
    try {
      this.db
        .prepare(
          `UPDATE maintenance_tasks SET
            status = ?, due_date = ?, last_completed_at = ?, updated_at = ?
          WHERE id = ?`
        )
        .run(nextState.status, nextState.dueDate, completedAt, completedAt, taskId);

      this.db
        .prepare(
          `INSERT INTO maintenance_history (
            id, task_id, printer_id, task_title, completed_at, notes
          ) VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(historyId, taskId, existing.printerId, existing.title, completedAt, historyNotes);

      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }

    const updatedTask = this.getMaintenanceTaskById(taskId, referenceDate)!;
    const historyRow = this.db
      .prepare('SELECT * FROM maintenance_history WHERE id = ?')
      .get(historyId) as unknown as MaintenanceHistoryRow;

    return {
      task: updatedTask,
      historyEntry: this.mapHistoryRow(historyRow),
    };
  }

  deleteMaintenanceTask(taskId: string): boolean {
    const result = this.db.prepare('DELETE FROM maintenance_tasks WHERE id = ?').run(taskId);
    return Number(result.changes) > 0;
  }

  // ---- Stats ----

  isEmpty(): boolean {
    const f = this.db.prepare('SELECT COUNT(*) as c FROM filaments').get() as unknown as {
      c: number;
    };
    const p = this.db.prepare('SELECT COUNT(*) as c FROM printers').get() as unknown as {
      c: number;
    };
    return f.c === 0 && p.c === 0;
  }
}

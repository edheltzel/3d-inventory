import {
  DEFAULT_FILAMENT_LOCATION,
  locationDepth,
  locationPathFor,
  MAX_LOCATION_LEVELS,
  nextLastLocationId,
  PUT_AWAY_LOCATION_ID,
  PUT_AWAY_LOCATION_NAME,
  type StorageLocation,
  type StorageLocationInput,
} from '../shared/locations';

export class LocationError extends Error {}
export class SpoolSwapError extends Error {}

const STALE_MESSAGE = 'That spool is no longer on this printer. Refresh and try again.';
const MOVED_MESSAGE = 'That spool has moved since you loaded it. Refresh and try again.';
const GUARD_MESSAGES = {
  stale: STALE_MESSAGE,
  moved: MOVED_MESSAGE,
  crowded: 'The spools on that printer changed since you opened this. Check the update and save again.',
} as const;
type GuardReason = keyof typeof GUARD_MESSAGES;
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
} from '../shared/types';
import { classifyColorFamily, normalizeHexColor } from '../shared/colors';
import {
  computeMaintenanceUrgency,
  computeNextTaskStateOnComplete,
  todayIsoDate,
} from './maintenance';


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
  location_id: string | null;
  location_confirmed_at: string | null;
  last_location_id: string | null;
  printer_id: string | null;
  photo_url: string | null;
  notes: string;
  source: string;
  sourced_json: string | null;
  created_at: string;
  updated_at: string;
}

interface LocationRow {
  id: string;
  parent_id: string | null;
  name: string;
  position: number;
  created_at: string;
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

interface MountedFilamentRow {
  id: string;
  printer_id: string;
  brand: string;
  color_name: string;
  color_hex: string;
  material: string;
  remaining_weight_g: number;
}

export class D1InventoryStore {
  constructor(private readonly db: D1Database) {}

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
      locationId: row.location_id,
      locationConfirmedAt: row.location_confirmed_at,
      lastLocationId: row.last_location_id,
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

  private mapMaintenanceTaskRow(
    row: MaintenanceTaskRow,
    referenceDate?: string
  ): MaintenanceTask {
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

  async listFilaments(filters?: {
    search?: string;
    material?: string;
    brand?: string;
    colorFamily?: string;
  }): Promise<Filament[]> {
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
    const sql = `SELECT * FROM filaments ${whereClause} ORDER BY updated_at DESC, created_at DESC`;
    const stmt = params.length ? this.db.prepare(sql).bind(...params) : this.db.prepare(sql);
    const { results } = await stmt.all<FilamentRow>();
    return results.map((row) => this.mapFilamentRow(row));
  }

  async getFilamentById(id: string): Promise<Filament | null> {
    const row = await this.db
      .prepare('SELECT * FROM filaments WHERE id = ?')
      .bind(id)
      .first<FilamentRow>();
    return row ? this.mapFilamentRow(row) : null;
  }

  async createFilament(input: FilamentInput): Promise<Filament> {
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
    const printerId = input.printerId || null;
    const resolved = await this.resolveFilamentLocation(input.location, input.locationId, printerId);
    const location = resolved.location;
    const locationId = resolved.locationId;
    const locationConfirmedAt = new Date().toISOString();
    const source: FilamentSource = input.source ?? 'manual';
    const sourcedJson = input.sourced ? JSON.stringify(input.sourced) : null;
    const putAway = await this.unloadStatements(printerId, null, id, input, now);

    await this.guardedBatch([
      ...putAway,
      this.db
        .prepare(
          `INSERT INTO filaments (
            id, brand, color_name, color_hex, color_family, material,
            diameter_mm, fresh_weight_g, remaining_weight_g, quantity,
            location, location_id, location_confirmed_at, printer_id, photo_url, notes, source, sourced_json,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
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
          locationId,
          locationConfirmedAt,
          printerId,
          input.photoUrl ?? null,
          input.notes?.trim() ?? '',
          source,
          sourcedJson,
          now,
          now
        ),
    ]);

    const created = await this.getFilamentById(id);
    if (!created) {
      throw new Error('Failed to load newly created filament');
    }
    return created;
  }

  async updateFilament(id: string, patch: Partial<FilamentInput>): Promise<Filament | null> {
    const existing = await this.getFilamentById(id);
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
    const printerId = patch.printerId !== undefined ? patch.printerId : existing.printerId;
    const locationSupplied = patch.location !== undefined || patch.locationId !== undefined;
    const resolved = locationSupplied || printerId !== existing.printerId
      ? await this.resolveFilamentLocation(patch.location, patch.locationId, printerId)
      : { location: existing.location, locationId: existing.locationId };
    const location = resolved.location;
    const locationId = resolved.locationId;
    const locationChanged = location !== existing.location || locationId !== existing.locationId ||
      printerId !== existing.printerId;
    const locationConfirmedAt = locationChanged ? new Date().toISOString() : existing.locationConfirmedAt;
    const photoUrl = patch.photoUrl !== undefined ? patch.photoUrl : existing.photoUrl;
    const notes = patch.notes !== undefined ? patch.notes.trim() : existing.notes;
    // Preserve sourced metadata — user edits never overwrite sourced_json
    const sourcedJson = existing.sourced ? JSON.stringify(existing.sourced) : null;
    const lastLocationId = nextLastLocationId(existing.locationId, locationId, existing.lastLocationId);
    const expectedLocationId = patch.expectedLocationId ?? null;
    if (expectedLocationId && (existing.locationId !== expectedLocationId || existing.printerId)) {
      throw new SpoolSwapError(MOVED_MESSAGE);
    }
    const putAway = await this.unloadStatements(printerId, existing.printerId, id, patch, now);
    const guarded = putAway.length > 0 || Boolean(expectedLocationId);
    const placementSupplied = patch.printerId !== undefined || locationSupplied;
    const placementColumns = placementSupplied
      ? 'location = ?, location_id = ?, location_confirmed_at = ?, last_location_id = ?, printer_id = ?,'
      : '';
    const placementValues = placementSupplied
      ? [location, locationId, locationConfirmedAt, lastLocationId, printerId]
      : [];

    await this.guardedBatch([
      ...(guarded
        ? [
            this.guardStatement(
              'moved',
              'NOT EXISTS (SELECT 1 FROM filaments WHERE id = ? AND printer_id IS ? AND location_id IS ?)',
              id,
              existing.printerId,
              existing.locationId
            ),
          ]
        : []),
      ...putAway,
      this.db
        .prepare(
          `UPDATE filaments SET
            brand = ?, color_name = ?, color_hex = ?, color_family = ?, material = ?,
            diameter_mm = ?, fresh_weight_g = ?, remaining_weight_g = ?, quantity = ?,
            ${placementColumns} photo_url = ?, notes = ?, sourced_json = ?,
            updated_at = ?
          WHERE id = ?`
        )
        .bind(
          brand,
          colorName,
          colorHex,
          colorFamily,
          material,
          diameterMm,
          freshWeightG,
          remainingWeightG,
          quantity,
          ...placementValues,
          photoUrl,
          notes,
          sourcedJson,
          now,
          id
        ),
    ]);

    return this.getFilamentById(id);
  }

  private async unloadStatements(
    printerId: string | null,
    previousPrinterId: string | null,
    keepId: string,
    input: Pick<FilamentInput, 'printerLoad' | 'retireFilamentId' | 'expectedPrinterSpoolIds'>,
    now: string
  ): Promise<D1PreparedStatement[]> {
    const retireId = input.retireFilamentId ?? null;
    const swapping = Boolean(printerId) && printerId !== previousPrinterId && input.printerLoad === 'swap';
    const crowdGuard =
      swapping && printerId && input.expectedPrinterSpoolIds
        ? [
            this.guardStatement(
              'crowded',
              `EXISTS (SELECT 1 FROM filaments WHERE printer_id = ? AND id != ? AND id NOT IN (SELECT value FROM json_each(?)))
               OR EXISTS (SELECT 1 FROM json_each(?) WHERE value NOT IN (SELECT id FROM filaments WHERE printer_id = ?))`,
              printerId,
              keepId,
              JSON.stringify(input.expectedPrinterSpoolIds),
              JSON.stringify(input.expectedPrinterSpoolIds),
              printerId
            ),
          ]
        : [];
    if (!retireId) return swapping && printerId ? [...crowdGuard, ...(await this.putAwayStatements(printerId, keepId, now))] : [];
    if (!swapping || !printerId || retireId === keepId) {
      throw new SpoolSwapError('Only a spool coming off the printer can be deleted.');
    }
    const retiring = await this.getFilamentById(retireId);
    if (retiring?.printerId !== printerId) {
      throw new SpoolSwapError(STALE_MESSAGE);
    }
    return [
      ...crowdGuard,
      this.guardStatement('stale', 'NOT EXISTS (SELECT 1 FROM filaments WHERE id = ? AND printer_id = ?)', retireId, printerId),
      this.db.prepare('DELETE FROM filaments WHERE id = ?').bind(retireId),
      ...(await this.putAwayStatements(printerId, keepId, now)),
    ];
  }

  private guardStatement(reason: GuardReason, failsWhen: string, ...values: Array<string | null>): D1PreparedStatement {
    return this.db
      .prepare(`INSERT INTO spool_write_guards (reason) SELECT ? WHERE ${failsWhen}`)
      .bind(reason, ...values);
  }

  private async guardedBatch(statements: D1PreparedStatement[]): Promise<void> {
    try {
      await this.db.batch(statements);
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      const reason = (Object.keys(GUARD_MESSAGES) as GuardReason[]).find((key) => message.includes(`spool_write_guard:${key}`));
      if (reason) throw new SpoolSwapError(GUARD_MESSAGES[reason]);
      throw err;
    }
  }

  private async putAwayStatements(printerId: string, keepId: string, now: string): Promise<D1PreparedStatement[]> {
    const path = locationPathFor(await this.readLocations(), PUT_AWAY_LOCATION_ID) ?? PUT_AWAY_LOCATION_NAME;
    return [
      this.db
        .prepare(
          `INSERT OR IGNORE INTO locations (id, parent_id, name, position, created_at)
           SELECT ?, NULL, ?, (SELECT COUNT(*) FROM locations WHERE parent_id IS NULL), ?
           WHERE EXISTS (SELECT 1 FROM filaments WHERE printer_id = ? AND id != ?)`
        )
        .bind(PUT_AWAY_LOCATION_ID, PUT_AWAY_LOCATION_NAME, now, printerId, keepId),
      this.db
        .prepare(
          `UPDATE filaments SET
            printer_id = NULL, location = ?, location_id = ?, location_confirmed_at = ?, updated_at = ?
          WHERE printer_id = ? AND id != ?`
        )
        .bind(path, PUT_AWAY_LOCATION_ID, now, now, printerId, keepId),
    ];
  }

  async deleteFilament(id: string): Promise<Filament | null> {
    const existing = await this.getFilamentById(id);
    if (!existing) return null;
    await this.db.prepare('DELETE FROM filaments WHERE id = ?').bind(id).run();
    return existing;
  }

  private async resolveFilamentLocation(
    location: string | undefined,
    locationId: string | null | undefined,
    printerId: string | null
  ): Promise<{ location: string; locationId: string | null }> {
    if (printerId) {
      const printer = await this.getPrinterById(printerId);
      return { location: printer?.name ?? (location?.trim() || DEFAULT_FILAMENT_LOCATION), locationId: null };
    }
    if (locationId) {
      const locations = await this.readLocations();
      const path = locationPathFor(locations, locationId);
      if (!path) throw new LocationError('That storage location no longer exists.');
      return { location: path, locationId };
    }
    const typed = location?.trim() || DEFAULT_FILAMENT_LOCATION;
    if (typed.split('/').filter((name) => name.trim()).length > MAX_LOCATION_LEVELS) {
      throw new LocationError('A location can be at most 6 levels deep.');
    }
    const ensured = await this.ensureLocationPath(typed);
    if (!ensured) return { location: typed, locationId: null };
    return { location: ensured.path, locationId: ensured.id };
  }

  async confirmFilamentLocation(id: string, confirmedAt: string): Promise<Filament | null> {
    const existing = await this.getFilamentById(id);
    if (!existing) return null;
    await this.db
      .prepare('UPDATE filaments SET location_confirmed_at = ?, updated_at = ? WHERE id = ?')
      .bind(confirmedAt, new Date().toISOString(), id)
      .run();
    return this.getFilamentById(id);
  }

  // ---- Locations ----

  async listLocations(): Promise<StorageLocation[]> {
    await this.backfillLocationsFromFilaments();
    return this.readLocations();
  }

  private async readLocations(): Promise<StorageLocation[]> {
    const { results } = await this.db
      .prepare('SELECT * FROM locations ORDER BY position ASC, name ASC')
      .all<LocationRow>();
    return results.map((row) => this.mapLocationRow(row));
  }

  private async backfillLocationsFromFilaments(): Promise<void> {
    const { results } = await this.db
      .prepare(
        `SELECT id, location, printer_id FROM filaments
         WHERE location_id IS NULL AND printer_id IS NULL AND TRIM(location) != ''`
      )
      .all<{ id: string; location: string; printer_id: string | null }>();
    for (const row of results) {
      const ensured = await this.ensureLocationPath(row.location);
      if (!ensured) continue;
      await this.db
        .prepare(
          `UPDATE filaments SET location = ?, location_id = ?
           WHERE id = ? AND location_id IS NULL AND printer_id IS NULL AND location = ?`
        )
        .bind(ensured.path, ensured.id, row.id, row.location)
        .run();
    }
  }

  private mapLocationRow(row: LocationRow): StorageLocation {
    return {
      id: row.id,
      parentId: row.parent_id,
      name: row.name,
      position: row.position,
      createdAt: row.created_at,
    };
  }

  async createLocation(input: StorageLocationInput): Promise<StorageLocation> {
    const locations = await this.readLocations();
    const parentId = input.parentId ?? null;
    if (parentId && !locations.some((location) => location.id === parentId)) {
      throw new LocationError('Parent location does not exist.');
    }
    const depth = locationDepth(locations, parentId) + 1;
    if (depth > MAX_LOCATION_LEVELS) {
      throw new LocationError('A location can be at most 6 levels deep.');
    }
    const name = input.name.trim();
    if (!name) throw new LocationError('A location needs a name.');
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const position =
      input.position ??
      locations.filter((location) => location.parentId === parentId).length;
    await this.db
      .prepare(
        'INSERT INTO locations (id, parent_id, name, position, created_at) VALUES (?, ?, ?, ?, ?)'
      )
      .bind(id, parentId, name, position, now)
      .run();
    return { id, parentId, name, position, createdAt: now };
  }

  async renameLocation(id: string, name: string): Promise<StorageLocation | null> {
    const trimmed = name.trim();
    if (!trimmed) throw new LocationError('A location needs a name.');
    const locations = await this.readLocations();
    if (!locations.some((location) => location.id === id)) return null;
    await this.db.prepare('UPDATE locations SET name = ? WHERE id = ?').bind(trimmed, id).run();
    await this.rewriteFilamentLocationPaths();
    const updated = (await this.readLocations()).find((location) => location.id === id);
    return updated ?? null;
  }

  async deleteLocation(id: string): Promise<boolean> {
    const locations = await this.readLocations();
    if (!locations.some((location) => location.id === id)) return false;
    const result = await this.db.prepare(`
      WITH RECURSIVE branch(id) AS (
        SELECT id FROM locations WHERE id = ?
        UNION ALL
        SELECT locations.id FROM locations JOIN branch ON locations.parent_id = branch.id
      )
      DELETE FROM locations WHERE id = ?
      AND NOT EXISTS (SELECT 1 FROM filaments JOIN branch ON filaments.location_id = branch.id)
    `).bind(id, id).run();
    if (!result.meta.changes) throw new LocationError('Move the spools in this location and its sublocations before removing it.');
    return true;
  }

  async ensureLocationPath(path: string): Promise<{ id: string; path: string } | null> {
    const names = path.split('/').map((part) => part.trim()).filter(Boolean);
    if (!names.length) return null;
    let parentId: string | null = null;
    for (const name of names.slice(0, MAX_LOCATION_LEVELS)) {
      const locations = await this.readLocations();
      const existing = locations.find(
        (location) =>
          location.parentId === parentId && location.name.toLowerCase() === name.toLowerCase()
      );
      if (existing) {
        parentId = existing.id;
        continue;
      }
      const created = await this.createLocation({ name, parentId });
      parentId = created.id;
    }
    const full = locationPathFor(await this.readLocations(), parentId);
    return parentId && full ? { id: parentId, path: full } : null;
  }

  private async rewriteFilamentLocationPaths(): Promise<void> {
    const locations = await this.readLocations();
    const { results } = await this.db
      .prepare('SELECT id, location_id FROM filaments WHERE location_id IS NOT NULL')
      .all<{ id: string; location_id: string }>();
    for (const row of results) {
      const path = locationPathFor(locations, row.location_id);
      await this.db
        .prepare('UPDATE filaments SET location = ?, location_id = ? WHERE id = ?')
        .bind(path ?? DEFAULT_FILAMENT_LOCATION, path ? row.location_id : null, row.id)
        .run();
    }
  }

  // ---- Printers ----

  async listPrinters(referenceDate?: string): Promise<PrinterWithDetails[]> {
    const [printersRes, tasksRes, historyRes, mountedRes] = await Promise.all([
      this.db.prepare('SELECT * FROM printers ORDER BY created_at ASC').all<PrinterRow>(),
      this.db
        .prepare(
          `SELECT * FROM maintenance_tasks
           ORDER BY
             CASE WHEN status = 'completed' THEN 1 ELSE 0 END ASC,
             due_date ASC,
             created_at ASC`
        )
        .all<MaintenanceTaskRow>(),
      this.db
        .prepare('SELECT * FROM maintenance_history ORDER BY completed_at DESC')
        .all<MaintenanceHistoryRow>(),
      this.db
        .prepare(
          `SELECT id, printer_id, brand, color_name, color_hex, material, remaining_weight_g
           FROM filaments
           WHERE printer_id IS NOT NULL
           ORDER BY updated_at DESC`
        )
        .all<MountedFilamentRow>(),
    ]);

    const tasksByPrinter = new Map<string, MaintenanceTask[]>();
    for (const row of tasksRes.results) {
      const list = tasksByPrinter.get(row.printer_id) ?? [];
      list.push(this.mapMaintenanceTaskRow(row, referenceDate));
      tasksByPrinter.set(row.printer_id, list);
    }

    const historyByPrinter = new Map<string, MaintenanceHistoryEntry[]>();
    for (const row of historyRes.results) {
      const list = historyByPrinter.get(row.printer_id) ?? [];
      if (list.length < 50) {
        list.push(this.mapHistoryRow(row));
        historyByPrinter.set(row.printer_id, list);
      }
    }

    const mountedByPrinter = new Map<string, PrinterWithDetails['mountedFilaments']>();
    for (const row of mountedRes.results) {
      const list = mountedByPrinter.get(row.printer_id) ?? [];
      list.push({
        id: row.id,
        brand: row.brand,
        colorName: row.color_name,
        colorHex: row.color_hex,
        material: row.material as FilamentMaterial,
        remainingWeightG: row.remaining_weight_g,
      });
      mountedByPrinter.set(row.printer_id, list);
    }

    return printersRes.results.map((row) => {
      const printer = this.mapPrinterRow(row);
      const tasks = tasksByPrinter.get(printer.id) ?? [];
      const history = historyByPrinter.get(printer.id) ?? [];
      const mountedFilaments = mountedByPrinter.get(printer.id) ?? [];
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
    });
  }

  async getPrinterById(id: string, referenceDate?: string): Promise<PrinterWithDetails | null> {
    const row = await this.db
      .prepare('SELECT * FROM printers WHERE id = ?')
      .bind(id)
      .first<PrinterRow>();
    if (!row) return null;

    const printer = this.mapPrinterRow(row);

    const [taskRes, historyRes, mountedRes] = await Promise.all([
      this.db
        .prepare(
          `SELECT * FROM maintenance_tasks
           WHERE printer_id = ?
           ORDER BY
             CASE WHEN status = 'completed' THEN 1 ELSE 0 END ASC,
             due_date ASC,
             created_at ASC`
        )
        .bind(printer.id)
        .all<MaintenanceTaskRow>(),
      this.db
        .prepare(
          `SELECT * FROM maintenance_history
           WHERE printer_id = ?
           ORDER BY completed_at DESC
           LIMIT 50`
        )
        .bind(printer.id)
        .all<MaintenanceHistoryRow>(),
      this.db
        .prepare(
          `SELECT id, printer_id, brand, color_name, color_hex, material, remaining_weight_g
           FROM filaments
           WHERE printer_id = ?
           ORDER BY updated_at DESC`
        )
        .bind(printer.id)
        .all<MountedFilamentRow>(),
    ]);

    const tasks = taskRes.results.map((r) => this.mapMaintenanceTaskRow(r, referenceDate));
    const history = historyRes.results.map((r) => this.mapHistoryRow(r));
    const mountedFilaments = mountedRes.results.map((f) => ({
      id: f.id,
      brand: f.brand,
      colorName: f.color_name,
      colorHex: f.color_hex,
      material: f.material as FilamentMaterial,
      remainingWeightG: f.remaining_weight_g,
    }));

    return {
      ...printer,
      tasks,
      history,
      mountedFilaments,
      overdueCount: tasks.filter((t) => t.urgency === 'overdue').length,
      dueSoonCount: tasks.filter((t) => t.urgency === 'due_soon').length,
    };
  }

  async createPrinter(input: PrinterInput): Promise<PrinterWithDetails> {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const nozzleSizeMm = Number((input.nozzleSizeMm ?? 0.4).toFixed(2));
    const status: PrinterStatus = input.status ?? 'idle';

    await this.db
      .prepare(
        `INSERT INTO printers (
          id, name, brand, model, nozzle_size_mm, status, photo_url, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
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
      )
      .run();

    const created = await this.getPrinterById(id);
    if (!created) {
      throw new Error('Failed to load newly created printer');
    }
    return created;
  }

  async updatePrinter(
    id: string,
    patch: Partial<PrinterInput>
  ): Promise<PrinterWithDetails | null> {
    const existing = await this.getPrinterById(id);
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

    await this.db
      .prepare(
        `UPDATE printers SET
          name = ?, brand = ?, model = ?, nozzle_size_mm = ?, status = ?,
          photo_url = ?, notes = ?, updated_at = ?
        WHERE id = ?`
      )
      .bind(name, brand, model, nozzleSizeMm, status, photoUrl, notes, now, id)
      .run();

    return this.getPrinterById(id);
  }

  async deletePrinter(id: string): Promise<PrinterWithDetails | null> {
    const existing = await this.getPrinterById(id);
    if (!existing) return null;
    await this.db.prepare('DELETE FROM printers WHERE id = ?').bind(id).run();
    return existing;
  }

  // ---- Maintenance Tasks ----

  async getMaintenanceTaskById(
    taskId: string,
    referenceDate?: string
  ): Promise<MaintenanceTask | null> {
    const row = await this.db
      .prepare('SELECT * FROM maintenance_tasks WHERE id = ?')
      .bind(taskId)
      .first<MaintenanceTaskRow>();
    return row ? this.mapMaintenanceTaskRow(row, referenceDate) : null;
  }

  async createMaintenanceTask(
    printerId: string,
    input: MaintenanceTaskInput,
    referenceDate?: string
  ): Promise<MaintenanceTask | null> {
    const printerExists = await this.db
      .prepare('SELECT id FROM printers WHERE id = ?')
      .bind(printerId)
      .first<{ id: string }>();
    if (!printerExists) return null;

    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const intervalDays =
      input.intervalDays && input.intervalDays > 0 ? Math.round(input.intervalDays) : null;

    await this.db
      .prepare(
        `INSERT INTO maintenance_tasks (
          id, printer_id, title, category, interval_days, due_date,
          status, last_completed_at, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'pending', NULL, ?, ?, ?)`
      )
      .bind(
        id,
        printerId,
        input.title.trim(),
        input.category?.trim() || 'general',
        intervalDays,
        input.dueDate,
        input.notes?.trim() ?? '',
        now,
        now
      )
      .run();

    return this.getMaintenanceTaskById(id, referenceDate);
  }

  async updateMaintenanceTask(
    taskId: string,
    patch: Partial<MaintenanceTaskInput & { status: 'pending' | 'completed' }>,
    referenceDate?: string
  ): Promise<MaintenanceTask | null> {
    const existing = await this.getMaintenanceTaskById(taskId, referenceDate);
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

    await this.db
      .prepare(
        `UPDATE maintenance_tasks SET
          title = ?, category = ?, interval_days = ?, due_date = ?,
          status = ?, notes = ?, updated_at = ?
        WHERE id = ?`
      )
      .bind(title, category, intervalDays, dueDate, status, notes, now, taskId)
      .run();

    return this.getMaintenanceTaskById(taskId, referenceDate);
  }

  async completeMaintenanceTask(
    taskId: string,
    options?: { notes?: string; completedDate?: string },
    referenceDate?: string
  ): Promise<{ task: MaintenanceTask; historyEntry: MaintenanceHistoryEntry } | null> {
    const existing = await this.getMaintenanceTaskById(taskId, referenceDate);
    if (!existing) return null;

    const completedDate = options?.completedDate || referenceDate || todayIsoDate();
    const completedAt = new Date().toISOString();
    const nextState = computeNextTaskStateOnComplete(
      { intervalDays: existing.intervalDays, dueDate: existing.dueDate },
      completedDate
    );

    const historyId = crypto.randomUUID();
    const historyNotes = options?.notes?.trim() ?? '';

    await this.db.batch([
      this.db
        .prepare(
          `UPDATE maintenance_tasks SET
            status = ?, due_date = ?, last_completed_at = ?, updated_at = ?
          WHERE id = ?`
        )
        .bind(nextState.status, nextState.dueDate, completedAt, completedAt, taskId),
      this.db
        .prepare(
          `INSERT INTO maintenance_history (
            id, task_id, printer_id, task_title, completed_at, notes
          ) VALUES (?, ?, ?, ?, ?, ?)`
        )
        .bind(historyId, taskId, existing.printerId, existing.title, completedAt, historyNotes),
    ]);

    const [updatedTask, historyRow] = await Promise.all([
      this.getMaintenanceTaskById(taskId, referenceDate),
      this.db
        .prepare('SELECT * FROM maintenance_history WHERE id = ?')
        .bind(historyId)
        .first<MaintenanceHistoryRow>(),
    ]);

    if (!updatedTask || !historyRow) {
      throw new Error('Failed to load updated maintenance state');
    }

    return {
      task: updatedTask,
      historyEntry: this.mapHistoryRow(historyRow),
    };
  }

  async deleteMaintenanceTask(taskId: string): Promise<boolean> {
    const result = await this.db
      .prepare('DELETE FROM maintenance_tasks WHERE id = ?')
      .bind(taskId)
      .run();
    return Number(result.meta.changes ?? 0) > 0;
  }

  // ---- Stats ----

  async isEmpty(): Promise<boolean> {
    const [f, p] = await Promise.all([
      this.db.prepare('SELECT COUNT(*) as c FROM filaments').first<{ c: number }>(),
      this.db.prepare('SELECT COUNT(*) as c FROM printers').first<{ c: number }>(),
    ]);
    return (f?.c ?? 0) === 0 && (p?.c ?? 0) === 0;
  }
}

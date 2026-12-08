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
} from '../../shared/locations';
import { classifyColorFamily, normalizeHexColor } from '../../shared/colors';
import {
  computeMaintenanceUrgency,
  computeNextTaskStateOnComplete,
  todayIsoDate,
} from '../../shared/maintenance';
import { seedSampleWorkshop } from '../../shared/seed';
import type {
  Filament,
  FilamentInput,
  MaintenanceHistoryEntry,
  MaintenanceTask,
  MaintenanceTaskInput,
  Printer,
  PrinterInput,
  PrinterWithDetails,
} from '../../shared/types';

export const DEMO_SCHEMA_VERSION = 1;

export type StoredTask = Omit<MaintenanceTask, 'urgency' | 'daysUntilDue'>;

export interface DemoState {
  version: number;
  filaments: Filament[];
  locations: StorageLocation[];
  printers: Printer[];
  tasks: StoredTask[];
  history: MaintenanceHistoryEntry[];
}

export class DemoError extends Error {}

export function emptyDemoState(): DemoState {
  return { version: DEMO_SCHEMA_VERSION, filaments: [], locations: [], printers: [], tasks: [], history: [] };
}

export async function seededDemoState(): Promise<DemoState> {
  const inventory = new DemoInventory(emptyDemoState());
  await seedSampleWorkshop(inventory);
  return inventory.state;
}

function byNewest(a: { updatedAt: string; createdAt: string }, b: { updatedAt: string; createdAt: string }) {
  return b.updatedAt.localeCompare(a.updatedAt) || b.createdAt.localeCompare(a.createdAt);
}

export class DemoInventory {
  constructor(
    public state: DemoState,
    private readonly now: () => Date = () => new Date()
  ) {}

  private stamp(): string {
    return this.now().toISOString();
  }

  private withUrgency(task: StoredTask): MaintenanceTask {
    const { urgency, daysUntilDue } = computeMaintenanceUrgency(task.status, task.dueDate, todayIsoDate(this.now()));
    return { ...task, urgency, daysUntilDue };
  }

  isEmpty(): boolean {
    return this.state.filaments.length === 0 && this.state.printers.length === 0;
  }

  listFilaments(filters?: { search?: string; material?: string; brand?: string; colorFamily?: string }): Filament[] {
    const search = filters?.search?.trim().toLowerCase();
    return this.state.filaments
      .filter((f) => !filters?.material || filters.material === 'all' || f.material === filters.material)
      .filter((f) => !filters?.brand || filters.brand === 'all' || f.brand.toLowerCase() === filters.brand.toLowerCase())
      .filter((f) => !filters?.colorFamily || filters.colorFamily === 'all' || f.colorFamily === filters.colorFamily)
      .filter(
        (f) =>
          !search ||
          [f.brand, f.colorName, f.material, f.location, f.notes].some((value) => value.toLowerCase().includes(search))
      )
      .sort(byNewest)
      .map((f) => ({ ...f, lastLocationId: f.lastLocationId ?? null }));
  }

  getFilament(id: string): Filament | null {
    const found = this.state.filaments.find((f) => f.id === id);
    return found ? { ...found, lastLocationId: found.lastLocationId ?? null } : null;
  }

  createFilament(input: FilamentInput): Filament {
    const printerId = input.printerId || null;
    if (printerId && !this.state.printers.some((p) => p.id === printerId)) {
      throw new DemoError('Referenced printer does not exist');
    }
    const now = this.stamp();
    const id = crypto.randomUUID();
    const colorHex = normalizeHexColor(input.colorHex, '#6B7280');
    const freshWeightG = Math.max(0, Math.round(input.freshWeightG ?? 1000));
    const resolved = this.resolveFilamentLocation(input.location, input.locationId, printerId);
    this.unload(printerId, null, id, input, now);
    const filament: Filament = {
      id,
      brand: input.brand.trim() || 'Generic',
      colorName: input.colorName.trim() || 'Unknown Color',
      colorHex,
      colorFamily: classifyColorFamily(colorHex),
      material: input.material,
      diameterMm: Number((input.diameterMm ?? 1.75).toFixed(2)),
      freshWeightG,
      remainingWeightG: Math.max(0, Math.round(input.remainingWeightG ?? freshWeightG)),
      quantity: Math.max(1, Math.round(input.quantity ?? 1)),
      location: resolved.location,
      locationId: resolved.locationId,
      locationConfirmedAt: now,
      lastLocationId: null,
      printerId,
      photoUrl: input.photoUrl ?? null,
      notes: input.notes?.trim() ?? '',
      source: input.source ?? 'manual',
      sourced: input.sourced ?? null,
      createdAt: now,
      updatedAt: now,
    };
    this.state.filaments.push(filament);
    return { ...filament };
  }

  updateFilament(id: string, patch: Partial<FilamentInput>): Filament {
    const existing = this.state.filaments.find((f) => f.id === id);
    if (!existing) throw new DemoError('Filament not found');
    if (patch.expectedLocationId && (existing.locationId !== patch.expectedLocationId || existing.printerId)) {
      throw new DemoError('That spool has moved since you loaded it. Refresh and try again.');
    }
    if (patch.printerId && !this.state.printers.some((p) => p.id === patch.printerId)) {
      throw new DemoError('Referenced printer does not exist');
    }
    const colorHex = patch.colorHex !== undefined ? normalizeHexColor(patch.colorHex, existing.colorHex) : existing.colorHex;
    const printerId = patch.printerId !== undefined ? patch.printerId || null : existing.printerId;
    const locationSupplied = patch.location !== undefined || patch.locationId !== undefined;
    const resolved =
      locationSupplied || printerId !== existing.printerId
        ? this.resolveFilamentLocation(patch.location, patch.locationId, printerId)
        : { location: existing.location, locationId: existing.locationId };
    const locationChanged =
      resolved.location !== existing.location || resolved.locationId !== existing.locationId || printerId !== existing.printerId;
    const now = this.stamp();
    this.unload(printerId, existing.printerId, id, patch, now);
    Object.assign(existing, {
      brand: patch.brand !== undefined ? patch.brand.trim() || 'Generic' : existing.brand,
      colorName: patch.colorName !== undefined ? patch.colorName.trim() || 'Unknown Color' : existing.colorName,
      colorHex,
      colorFamily: classifyColorFamily(colorHex),
      material: patch.material ?? existing.material,
      diameterMm: patch.diameterMm !== undefined ? Number(patch.diameterMm.toFixed(2)) : existing.diameterMm,
      freshWeightG: patch.freshWeightG !== undefined ? Math.max(0, Math.round(patch.freshWeightG)) : existing.freshWeightG,
      remainingWeightG:
        patch.remainingWeightG !== undefined ? Math.max(0, Math.round(patch.remainingWeightG)) : existing.remainingWeightG,
      quantity: patch.quantity !== undefined ? Math.max(1, Math.round(patch.quantity)) : existing.quantity,
      location: resolved.location,
      locationId: resolved.locationId,
      locationConfirmedAt: locationChanged ? now : existing.locationConfirmedAt,
      lastLocationId: nextLastLocationId(existing.locationId, resolved.locationId, existing.lastLocationId ?? null),
      printerId,
      photoUrl: patch.photoUrl !== undefined ? patch.photoUrl : existing.photoUrl,
      notes: patch.notes !== undefined ? patch.notes.trim() : existing.notes,
      updatedAt: now,
    } satisfies Partial<Filament>);
    return { ...existing };
  }

  private unload(
    printerId: string | null,
    previousPrinterId: string | null,
    keepId: string,
    input: Pick<FilamentInput, 'printerLoad' | 'retireFilamentId' | 'expectedPrinterSpoolIds'>,
    now: string
  ): void {
    const retireId = input.retireFilamentId ?? null;
    const swapping = Boolean(printerId) && printerId !== previousPrinterId && input.printerLoad === 'swap';
    const expected = input.expectedPrinterSpoolIds;
    const onPrinter = this.state.filaments.filter((f) => f.printerId === printerId && f.id !== keepId).map((f) => f.id);
    if (swapping && expected && (onPrinter.some((id) => !expected.includes(id)) || expected.some((id) => !onPrinter.includes(id)))) {
      throw new DemoError('The spools on that printer changed since you opened this. Check the update and save again.');
    }
    if (retireId && (!swapping || retireId === keepId)) {
      throw new DemoError('Only a spool coming off the printer can be deleted.');
    }
    if (retireId && !this.state.filaments.some((f) => f.id === retireId && f.printerId === printerId)) {
      throw new DemoError('That spool is no longer on this printer. Refresh and try again.');
    }
    if (!swapping || !printerId) return;
    if (retireId) this.state.filaments = this.state.filaments.filter((f) => f.id !== retireId);
    this.putAwayFrom(printerId, keepId, now);
  }

  private putAwayFrom(printerId: string, keepId: string, now: string): void {
    const displaced = this.state.filaments.filter((f) => f.printerId === printerId && f.id !== keepId);
    if (!displaced.length) return;
    if (!this.state.locations.some((l) => l.id === PUT_AWAY_LOCATION_ID)) {
      this.state.locations.push({
        id: PUT_AWAY_LOCATION_ID,
        parentId: null,
        name: PUT_AWAY_LOCATION_NAME,
        position: this.state.locations.filter((l) => l.parentId === null).length,
        createdAt: now,
      });
    }
    const location = locationPathFor(this.state.locations, PUT_AWAY_LOCATION_ID) ?? PUT_AWAY_LOCATION_NAME;
    for (const f of displaced) {
      Object.assign(f, { printerId: null, location, locationId: PUT_AWAY_LOCATION_ID, locationConfirmedAt: now, updatedAt: now });
    }
  }

  deleteFilament(id: string): Filament {
    const existing = this.getFilament(id);
    if (!existing) throw new DemoError('Filament not found');
    this.state.filaments = this.state.filaments.filter((f) => f.id !== id);
    return existing;
  }

  confirmFilamentLocation(id: string): Filament {
    const existing = this.state.filaments.find((f) => f.id === id);
    if (!existing) throw new DemoError('Filament not found');
    const now = this.stamp();
    existing.locationConfirmedAt = now;
    existing.updatedAt = now;
    return { ...existing };
  }

  private resolveFilamentLocation(
    location: string | undefined,
    locationId: string | null | undefined,
    printerId: string | null
  ): { location: string; locationId: string | null } {
    if (printerId) {
      const printer = this.state.printers.find((p) => p.id === printerId);
      return { location: printer?.name ?? (location?.trim() || DEFAULT_FILAMENT_LOCATION), locationId: null };
    }
    if (locationId) {
      const path = locationPathFor(this.state.locations, locationId);
      if (!path) throw new DemoError('That storage location no longer exists.');
      return { location: path, locationId };
    }
    const typed = location?.trim() || DEFAULT_FILAMENT_LOCATION;
    if (typed.split('/').filter((name) => name.trim()).length > MAX_LOCATION_LEVELS) {
      throw new DemoError('A location can be at most 6 levels deep.');
    }
    const ensured = this.ensureLocationPath(typed);
    return ensured ? { location: ensured.path, locationId: ensured.id } : { location: typed, locationId: null };
  }

  listLocations(): StorageLocation[] {
    for (const f of this.state.filaments) {
      if (f.locationId || f.printerId || !f.location.trim()) continue;
      const ensured = this.ensureLocationPath(f.location);
      if (ensured) {
        f.location = ensured.path;
        f.locationId = ensured.id;
      }
    }
    return [...this.state.locations]
      .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name))
      .map((l) => ({ ...l }));
  }

  createLocation(input: StorageLocationInput): StorageLocation {
    const parentId = input.parentId ?? null;
    if (parentId && !this.state.locations.some((l) => l.id === parentId)) {
      throw new DemoError('Parent location does not exist.');
    }
    if (locationDepth(this.state.locations, parentId) + 1 > MAX_LOCATION_LEVELS) {
      throw new DemoError('A location can be at most 6 levels deep.');
    }
    const name = input.name.trim();
    if (!name) throw new DemoError('A location needs a name.');
    const location: StorageLocation = {
      id: crypto.randomUUID(),
      parentId,
      name,
      position: input.position ?? this.state.locations.filter((l) => l.parentId === parentId).length,
      createdAt: this.stamp(),
    };
    this.state.locations.push(location);
    return { ...location };
  }

  renameLocation(id: string, name: string): StorageLocation {
    const trimmed = name.trim();
    if (!trimmed) throw new DemoError('A location needs a name.');
    if (trimmed.length > 60) throw new DemoError('A location name can be at most 60 characters.');
    const location = this.state.locations.find((l) => l.id === id);
    if (!location) throw new DemoError('Location not found');
    location.name = trimmed;
    for (const f of this.state.filaments) {
      if (!f.locationId) continue;
      const path = locationPathFor(this.state.locations, f.locationId);
      f.location = path ?? DEFAULT_FILAMENT_LOCATION;
      f.locationId = path ? f.locationId : null;
    }
    return { ...location };
  }

  deleteLocation(id: string): void {
    if (!this.state.locations.some((l) => l.id === id)) throw new DemoError('Location not found');
    const branch = new Set([id]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const l of this.state.locations) {
        if (l.parentId && branch.has(l.parentId) && !branch.has(l.id)) {
          branch.add(l.id);
          grew = true;
        }
      }
    }
    if (this.state.filaments.some((f) => f.locationId && branch.has(f.locationId))) {
      throw new DemoError('Move the spools in this location and its sublocations before removing it.');
    }
    this.state.locations = this.state.locations.filter((l) => !branch.has(l.id));
  }

  private ensureLocationPath(path: string): { id: string; path: string } | null {
    const names = path.split('/').map((part) => part.trim()).filter(Boolean);
    if (!names.length) return null;
    let parentId: string | null = null;
    for (const name of names.slice(0, MAX_LOCATION_LEVELS)) {
      const existing = this.state.locations.find(
        (l) => l.parentId === parentId && l.name.toLowerCase() === name.toLowerCase()
      );
      parentId = existing ? existing.id : this.createLocation({ name, parentId }).id;
    }
    const full = locationPathFor(this.state.locations, parentId);
    return parentId && full ? { id: parentId, path: full } : null;
  }

  private printerDetails(printer: Printer): PrinterWithDetails {
    const tasks = this.state.tasks
      .filter((t) => t.printerId === printer.id)
      .sort(
        (a, b) =>
          Number(a.status === 'completed') - Number(b.status === 'completed') ||
          a.dueDate.localeCompare(b.dueDate) ||
          a.createdAt.localeCompare(b.createdAt)
      )
      .map((t) => this.withUrgency(t));
    const history = this.state.history
      .filter((h) => h.printerId === printer.id)
      .sort((a, b) => b.completedAt.localeCompare(a.completedAt))
      .slice(0, 50)
      .map((h) => ({ ...h }));
    const mountedFilaments = this.state.filaments
      .filter((f) => f.printerId === printer.id)
      .sort(byNewest)
      .map(({ id, brand, colorName, colorHex, material, remainingWeightG }) => ({
        id,
        brand,
        colorName,
        colorHex,
        material,
        remainingWeightG,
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

  listPrinters(): PrinterWithDetails[] {
    return [...this.state.printers]
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((p) => this.printerDetails(p));
  }

  getPrinter(id: string): PrinterWithDetails | null {
    const printer = this.state.printers.find((p) => p.id === id);
    return printer ? this.printerDetails(printer) : null;
  }

  createPrinter(input: PrinterInput): PrinterWithDetails {
    const name = input.name.trim();
    if (!name) throw new DemoError('Printer name is required');
    const now = this.stamp();
    const printer: Printer = {
      id: crypto.randomUUID(),
      name,
      brand: input.brand.trim(),
      model: input.model.trim(),
      nozzleSizeMm: Number((input.nozzleSizeMm ?? 0.4).toFixed(2)),
      status: input.status ?? 'idle',
      photoUrl: input.photoUrl ?? null,
      notes: input.notes?.trim() ?? '',
      createdAt: now,
      updatedAt: now,
    };
    this.state.printers.push(printer);
    return this.printerDetails(printer);
  }

  updatePrinter(id: string, patch: Partial<PrinterInput>): PrinterWithDetails {
    const existing = this.state.printers.find((p) => p.id === id);
    if (!existing) throw new DemoError('Printer not found');
    Object.assign(existing, {
      name: patch.name !== undefined ? patch.name.trim() || existing.name : existing.name,
      brand: patch.brand !== undefined ? patch.brand.trim() : existing.brand,
      model: patch.model !== undefined ? patch.model.trim() : existing.model,
      nozzleSizeMm: patch.nozzleSizeMm !== undefined ? Number(patch.nozzleSizeMm.toFixed(2)) : existing.nozzleSizeMm,
      status: patch.status ?? existing.status,
      photoUrl: patch.photoUrl !== undefined ? patch.photoUrl : existing.photoUrl,
      notes: patch.notes !== undefined ? patch.notes.trim() : existing.notes,
      updatedAt: this.stamp(),
    } satisfies Partial<Printer>);
    return this.printerDetails(existing);
  }

  deletePrinter(id: string): PrinterWithDetails {
    const existing = this.getPrinter(id);
    if (!existing) throw new DemoError('Printer not found');
    this.state.printers = this.state.printers.filter((p) => p.id !== id);
    this.state.tasks = this.state.tasks.filter((t) => t.printerId !== id);
    this.state.history = this.state.history.filter((h) => h.printerId !== id);
    for (const f of this.state.filaments) {
      if (f.printerId === id) f.printerId = null;
    }
    return existing;
  }

  createMaintenanceTask(printerId: string, input: MaintenanceTaskInput): MaintenanceTask {
    if (!this.state.printers.some((p) => p.id === printerId)) throw new DemoError('Printer not found');
    const title = input.title.trim();
    if (!title) throw new DemoError('Task title is required');
    const now = this.stamp();
    const task: StoredTask = {
      id: crypto.randomUUID(),
      printerId,
      title,
      category: input.category?.trim() || 'general',
      intervalDays: input.intervalDays && input.intervalDays > 0 ? Math.round(input.intervalDays) : null,
      dueDate: input.dueDate,
      status: 'pending',
      lastCompletedAt: null,
      notes: input.notes?.trim() ?? '',
      createdAt: now,
      updatedAt: now,
    };
    this.state.tasks.push(task);
    return this.withUrgency(task);
  }

  updateMaintenanceTask(
    taskId: string,
    patch: Partial<MaintenanceTaskInput & { status: 'pending' | 'completed' }>
  ): MaintenanceTask {
    const existing = this.state.tasks.find((t) => t.id === taskId);
    if (!existing) throw new DemoError('Maintenance task not found');
    Object.assign(existing, {
      title: patch.title !== undefined ? patch.title.trim() || existing.title : existing.title,
      category: patch.category !== undefined ? patch.category.trim() || 'general' : existing.category,
      intervalDays:
        patch.intervalDays !== undefined
          ? patch.intervalDays && patch.intervalDays > 0
            ? Math.round(patch.intervalDays)
            : null
          : existing.intervalDays,
      dueDate: patch.dueDate ?? existing.dueDate,
      status: patch.status ?? existing.status,
      notes: patch.notes !== undefined ? patch.notes.trim() : existing.notes,
      updatedAt: this.stamp(),
    } satisfies Partial<StoredTask>);
    return this.withUrgency(existing);
  }

  completeMaintenanceTask(
    taskId: string,
    options?: { notes?: string; completedDate?: string }
  ): { task: MaintenanceTask; historyEntry: MaintenanceHistoryEntry } {
    const existing = this.state.tasks.find((t) => t.id === taskId);
    if (!existing) throw new DemoError('Maintenance task not found');
    const completedAt = this.stamp();
    const next = computeNextTaskStateOnComplete(existing, options?.completedDate || todayIsoDate(this.now()));
    Object.assign(existing, {
      status: next.status,
      dueDate: next.dueDate,
      lastCompletedAt: completedAt,
      updatedAt: completedAt,
    });
    const historyEntry: MaintenanceHistoryEntry = {
      id: crypto.randomUUID(),
      taskId,
      printerId: existing.printerId,
      taskTitle: existing.title,
      completedAt,
      notes: options?.notes?.trim() ?? '',
    };
    this.state.history.push(historyEntry);
    return { task: this.withUrgency(existing), historyEntry: { ...historyEntry } };
  }

  deleteMaintenanceTask(taskId: string): void {
    if (!this.state.tasks.some((t) => t.id === taskId)) throw new DemoError('Maintenance task not found');
    this.state.tasks = this.state.tasks.filter((t) => t.id !== taskId);
    for (const h of this.state.history) {
      if (h.taskId === taskId) h.taskId = null;
    }
  }
}

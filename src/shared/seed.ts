import type {
  FilamentInput,
  MaintenanceTaskInput,
  PrinterInput,
} from './types';
import { addDaysToIsoDate, todayIsoDate } from './maintenance';

type MaybePromise<T> = T | Promise<T>;

export interface SeedStore {
  createPrinter(input: PrinterInput): MaybePromise<{ id: string; name: string }>;
  createFilament(input: FilamentInput): MaybePromise<unknown>;
  createMaintenanceTask(
    printerId: string,
    input: MaintenanceTaskInput
  ): MaybePromise<{ id: string } | null>;
  completeMaintenanceTask(
    taskId: string,
    options?: { notes?: string; completedDate?: string }
  ): MaybePromise<unknown>;
}

export async function seedSampleWorkshop(store: SeedStore): Promise<{
  printersCreated: number;
  filamentsCreated: number;
  tasksCreated: number;
}> {
  const today = todayIsoDate();

  const x1c = await store.createPrinter({
    name: 'Bambu X1C — Workbench',
    brand: 'Bambu Lab',
    model: 'X1-Carbon',
    nozzleSizeMm: 0.4,
    status: 'active',
    notes: 'Hardened steel 0.4mm nozzle installed. Textured PEI plate.',
  });

  const mk4s = await store.createPrinter({
    name: 'Prusa MK4S — Shelf Bay',
    brand: 'Prusa Research',
    model: 'MK4S',
    nozzleSizeMm: 0.6,
    status: 'idle',
    notes: 'High-flow 0.6mm brass nozzle for structural PETG & functional parts.',
  });

  const voron = await store.createPrinter({
    name: 'Voron 0.2 — Mini Enclosure',
    brand: 'Voron Design',
    model: 'V0.2 R1',
    nozzleSizeMm: 0.4,
    status: 'maintenance',
    notes: 'Dedicated ABS/ASA small-parts rig. Needs belt tension check.',
  });

  const sampleFilaments = [
    {
      brand: 'Bambu Lab',
      colorName: 'Matte Terracotta',
      colorHex: '#C65D3B',
      material: 'PLA' as const,
      diameterMm: 1.75,
      freshWeightG: 1000,
      remainingWeightG: 740,
      quantity: 1,
      location: x1c.name,
      printerId: x1c.id,
      notes: 'Loaded in AMS Slot 1 — 210°C nozzle, 55°C bed',
      source: 'ai_vision' as const,
      sourced: {
        provider: 'openai' as const,
        confidence: 'high' as const,
        brand: 'Bambu Lab',
        colorName: 'Matte Terracotta',
        colorHex: '#C65D3B',
        material: 'PLA' as const,
        weightGrams: 1000,
        diameterMm: 1.75,
      },
    },
    {
      brand: 'Prusament',
      colorName: 'Prusa Orange',
      colorHex: '#F97316',
      material: 'PETG' as const,
      diameterMm: 1.75,
      freshWeightG: 1000,
      remainingWeightG: 620,
      quantity: 2,
      location: mk4s.name,
      printerId: mk4s.id,
      notes: 'Stored in dry box after printing. Great layer adhesion.',
      source: 'manual' as const,
    },
    {
      brand: 'Polymaker',
      colorName: 'Galaxy Charcoal',
      colorHex: '#2E323A',
      material: 'ASA' as const,
      diameterMm: 1.75,
      freshWeightG: 1000,
      remainingWeightG: 890,
      quantity: 1,
      location: 'Dry Cabinet / Row 1 / Bin 2',
      printerId: null,
      notes: 'Outdoor enclosures & brackets — print at 255°C / 100°C bed',
      source: 'color_fallback' as const,
      sourced: {
        provider: 'local_color' as const,
        confidence: 'low' as const,
        colorHex: '#2E323A',
        colorName: 'Matte Charcoal',
      },
    },
    {
      brand: 'eSUN',
      colorName: 'Cobalt Blue',
      colorHex: '#2563EB',
      material: 'PLA+' as const,
      diameterMm: 1.75,
      freshWeightG: 1000,
      remainingWeightG: 165,
      quantity: 1,
      location: 'Workshop / Shelf 1 / Bin 3',
      printerId: null,
      notes: 'Low spool — good for small jigs and calibration prints.',
      source: 'manual' as const,
    },
    {
      brand: 'Overture',
      colorName: 'Mint Teal',
      colorHex: '#14B8A6',
      material: 'TPU' as const,
      diameterMm: 1.75,
      freshWeightG: 1000,
      remainingWeightG: 940,
      quantity: 1,
      location: 'Dry Cabinet / Row 2 / Bin 1',
      printerId: null,
      notes: '95A shore hardness. Dry 4h at 55°C before printing.',
      source: 'manual' as const,
    },
    {
      brand: 'Hatchbox',
      colorName: 'Cold White',
      colorHex: '#F4F4F5',
      material: 'PLA' as const,
      diameterMm: 1.75,
      freshWeightG: 1000,
      remainingWeightG: 1000,
      quantity: 2,
      location: 'Workshop / Shelf 2 / Bin 1',
      printerId: null,
      notes: 'Sealed backup spools for lithophanes and organizer bins.',
      source: 'manual' as const,
    },
  ];

  for (const f of sampleFilaments) {
    await store.createFilament(f);
  }

  let tasksCreated = 0;

  const x1cCarbon = await store.createMaintenanceTask(x1c.id, {
    title: 'Clean carbon rods & Z-lead screws',
    category: 'lubrication',
    intervalDays: 30,
    dueDate: addDaysToIsoDate(today, -3),
    notes: 'Wipe X-axis carbon rods with IPA only (no grease). Light PTFE lube on Z screws.',
  });
  if (x1cCarbon) tasksCreated++;

  const x1cNozzle = await store.createMaintenanceTask(x1c.id, {
    title: 'Inspect & swap 0.4mm nozzle',
    category: 'nozzle',
    intervalDays: 90,
    dueDate: addDaysToIsoDate(today, 4),
    notes: 'Check tip wear after matte/CF spools.',
  });
  if (x1cNozzle) tasksCreated++;

  const x1cPtfe = await store.createMaintenanceTask(x1c.id, {
    title: 'PTFE tube wear check (AMS to toolhead)',
    category: 'ptfe',
    intervalDays: 60,
    dueDate: addDaysToIsoDate(today, 22),
    notes: 'Check bend radius at toolhead entry for abrasion.',
  });
  if (x1cPtfe) tasksCreated++;

  const x1cWash = await store.createMaintenanceTask(x1c.id, {
    title: 'Wash textured PEI build plate',
    category: 'bed',
    intervalDays: 14,
    dueDate: addDaysToIsoDate(today, -1),
    notes: 'Warm water and fragrance-free dish soap.',
  });
  if (x1cWash) {
    tasksCreated++;
    await store.completeMaintenanceTask(x1cWash.id, {
      notes: 'Scrubbed both sides with warm soapy water, dried lint-free.',
      completedDate: addDaysToIsoDate(today, -2),
    });
  }

  const mk4Bed = await store.createMaintenanceTask(mk4s.id, {
    title: 'Bed leveling & loadcell calibration check',
    category: 'calibration',
    intervalDays: 30,
    dueDate: addDaysToIsoDate(today, 2),
    notes: 'Verify first-layer consistency across full sheet.',
  });
  if (mk4Bed) tasksCreated++;

  const mk4Rods = await store.createMaintenanceTask(mk4s.id, {
    title: 'Lubricate X/Y smooth rods',
    category: 'lubrication',
    intervalDays: 45,
    dueDate: addDaysToIsoDate(today, 18),
    notes: 'Apply thin coat of Prusa lubricant along linear rails.',
  });
  if (mk4Rods) tasksCreated++;

  const voronBelts = await store.createMaintenanceTask(voron.id, {
    title: 'CoreXY belt tension check (110Hz)',
    category: 'belts',
    intervalDays: 60,
    dueDate: addDaysToIsoDate(today, -5),
    notes: 'Equalize A/B belt tension with frequency tuner app.',
  });
  if (voronBelts) tasksCreated++;

  const voronFilter = await store.createMaintenanceTask(voron.id, {
    title: 'Replace Nevermore activated carbon',
    category: 'general',
    intervalDays: null,
    dueDate: addDaysToIsoDate(today, 3),
    notes: 'One-off replacement before next ASA batch.',
  });
  if (voronFilter) tasksCreated++;

  return {
    printersCreated: 3,
    filamentsCreated: sampleFilaments.length,
    tasksCreated,
  };
}

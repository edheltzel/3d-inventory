export const FILAMENT_MATERIALS = [
  'PLA',
  'PLA+',
  'PETG',
  'ABS',
  'ASA',
  'TPU',
  'Nylon',
  'PC',
  'PVA',
  'HIPS',
  'Other',
] as const;

export type FilamentMaterial = (typeof FILAMENT_MATERIALS)[number];

export const COLOR_FAMILIES = [
  'black-gray',
  'white',
  'red-orange',
  'yellow',
  'green',
  'blue',
  'purple-pink',
  'brown-gold',
] as const;

export type ColorFamily = (typeof COLOR_FAMILIES)[number];

export const COLOR_FAMILY_LABELS: Record<ColorFamily, string> = {
  'black-gray': 'Black & Gray',
  white: 'White & Ivory',
  'red-orange': 'Red & Orange',
  yellow: 'Yellow',
  green: 'Green & Teal',
  blue: 'Blue & Cyan',
  'purple-pink': 'Purple & Pink',
  'brown-gold': 'Brown & Gold',
};

export type FilamentSource = 'ai_vision' | 'color_fallback' | 'manual';

export const PRINTER_LOADS = ['swap', 'add'] as const;
export type PrinterLoad = (typeof PRINTER_LOADS)[number];

export interface FilamentSourcedData {
  provider?: 'openai' | 'anthropic' | 'openrouter' | 'xai' | 'local_color' | 'manual';
  detectedAt?: string;
  confidence?: 'high' | 'medium' | 'low';
  brand?: string | null;
  colorName?: string | null;
  colorHex?: string | null;
  material?: FilamentMaterial | null;
  weightGrams?: number | null;
  diameterMm?: number | null;
  notes?: string | null;
}

export interface Filament {
  id: string;
  brand: string;
  colorName: string;
  colorHex: string;
  colorFamily: ColorFamily;
  material: FilamentMaterial;
  diameterMm: number;
  freshWeightG: number;
  remainingWeightG: number;
  quantity: number;
  location: string;
  locationId: string | null;
  locationConfirmedAt: string | null;
  lastLocationId: string | null;
  printerId: string | null;
  photoUrl: string | null;
  notes: string;
  source: FilamentSource;
  sourced: FilamentSourcedData | null;
  createdAt: string;
  updatedAt: string;
}

export interface FilamentInput {
  brand: string;
  colorName: string;
  colorHex: string;
  material: FilamentMaterial;
  diameterMm?: number;
  freshWeightG?: number;
  remainingWeightG?: number;
  quantity?: number;
  location?: string;
  locationId?: string | null;
  printerId?: string | null;
  printerLoad?: PrinterLoad;
  retireFilamentId?: string | null;
  expectedLocationId?: string | null;
  expectedPrinterSpoolIds?: string[];
  photoUrl?: string | null;
  notes?: string;
  source?: FilamentSource;
  sourced?: FilamentSourcedData | null;
}

/**
 * Locked QR bundle payload per README.md:
 * carries manufacturer, filament type, color, and weight (diameter excluded).
 */
export interface SpoolQrPayload {
  v: 1;
  id: string;
  manufacturer: string;
  filamentType: FilamentMaterial;
  color: string;
  weight: number;
}

export const PRINTER_STATUSES = ['active', 'idle', 'maintenance', 'offline'] as const;
export type PrinterStatus = (typeof PRINTER_STATUSES)[number];

export interface Printer {
  id: string;
  name: string;
  brand: string;
  model: string;
  nozzleSizeMm: number;
  status: PrinterStatus;
  photoUrl: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface PrinterInput {
  name: string;
  brand: string;
  model: string;
  nozzleSizeMm?: number;
  status?: PrinterStatus;
  photoUrl?: string | null;
  notes?: string;
}

export type MaintenanceTaskUrgency = 'overdue' | 'due_soon' | 'upcoming' | 'completed';

export interface MaintenanceTask {
  id: string;
  printerId: string;
  title: string;
  category: string;
  intervalDays: number | null;
  dueDate: string; // YYYY-MM-DD
  status: 'pending' | 'completed';
  urgency: MaintenanceTaskUrgency;
  daysUntilDue: number;
  lastCompletedAt: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface MaintenanceTaskInput {
  title: string;
  category?: string;
  intervalDays?: number | null;
  dueDate: string; // YYYY-MM-DD
  notes?: string;
}

export interface MaintenanceHistoryEntry {
  id: string;
  taskId: string | null;
  printerId: string;
  taskTitle: string;
  completedAt: string;
  notes: string;
}

export interface PrinterWithDetails extends Printer {
  tasks: MaintenanceTask[];
  history: MaintenanceHistoryEntry[];
  mountedFilaments: Array<{
    id: string;
    brand: string;
    colorName: string;
    colorHex: string;
    material: FilamentMaterial;
    remainingWeightG: number;
  }>;
  overdueCount: number;
  dueSoonCount: number;
}

export type VisionSource = 'user' | 'server' | 'fallback';

export interface VisionAnalysisResult {
  mode: 'ai' | 'fallback';
  provider: 'openai' | 'anthropic' | 'openrouter' | 'xai' | 'local_color';
  visionSource?: VisionSource;
  notice: string | null;
  confidence: 'high' | 'medium' | 'low';
  detected: {
    brand: string;
    colorName: string;
    colorHex: string;
    material: FilamentMaterial;
    weightGrams: number | null;
    diameterMm: number | null;
    notes: string;
  };
}

export interface ConfigStatus {
  visionConfigured: boolean;
  savedVisionKeyUnreadable?: boolean;
  visionProvider: 'openai' | 'anthropic' | 'openrouter' | 'xai' | 'fallback';
  visionSource: VisionSource;
}

export type VisionCredentialProvider = 'openai' | 'anthropic' | 'openrouter' | 'xai';
export type VisionCredentialSource = 'byok' | 'openrouter_oauth';

export interface VisionCredentialSummary {
  provider: VisionCredentialProvider;
  source: VisionCredentialSource;
  model: string | null;
  keyHint: string;
  connectedAt: string;
  lastUsedAt: string | null;
  lastError: string | null;
  active: boolean;
}

export interface AccountStatus {
  signedIn: boolean;
  email: string | null;
  via: 'access' | 'local-dev' | null;
  localHost: boolean;
  signInAvailable: boolean;
}

export interface VisionSettings {
  signedIn: boolean;
  email: string | null;
  storageReady: boolean;
  serverConfigured: boolean;
  visionSource: VisionSource;
  credentials: VisionCredentialSummary[];
}

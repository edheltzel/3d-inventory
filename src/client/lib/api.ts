import type { BarcodeMatch, OfdRefreshInterval } from '../../shared/barcode';
import type { ImportColumnMap, ImportDraftRow, ParsedTable } from '../../shared/import';
import type { StorageLocation, StorageLocationInput } from '../../shared/locations';
import type {
  AccountStatus,
  ConfigStatus,
  Filament,
  FilamentInput,
  MaintenanceHistoryEntry,
  MaintenanceTask,
  MaintenanceTaskInput,
  PrinterInput,
  PrinterWithDetails,
  VisionAnalysisResult,
  VisionCredentialProvider,
  VisionCredentialSummary,
  VisionSettings,
} from '../../shared/types';
import { RequestError } from './request-error';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const payload = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  if (!response.ok) {
    const message =
      payload && typeof payload.error === 'string'
        ? payload.error
        : `Request failed (${response.status})`;
    throw new RequestError(message, response.status);
  }
  return payload as T;
}

export const api = {
  getConfigStatus(): Promise<ConfigStatus> {
    return requestJson<ConfigStatus>('/api/config');
  },

  async getAccount(): Promise<AccountStatus> {
    try {
      return await requestJson<AccountStatus>('/api/me', { headers: { 'X-Requested-With': 'XMLHttpRequest' } });
    } catch (error) {
      if (error instanceof RequestError && error.status === 401) {
        return { signedIn: false, email: null, via: null, localHost: false, signInAvailable: true };
      }
      throw error;
    }
  },

  signInUrl(): string {
    return '/api/me/sign-in';
  },

  signOutUrl(): string {
    return '/cdn-cgi/access/logout';
  },

  getVisionSettings(): Promise<VisionSettings> {
    return requestJson('/api/me/vision-credential');
  },

  saveVisionCredential(input: {
    provider: VisionCredentialProvider;
    apiKey: string;
  }): Promise<Pick<VisionCredentialSummary, 'provider' | 'keyHint'>> {
    return requestJson('/api/me/vision-credential', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  },

  async removeVisionCredential(provider: VisionCredentialProvider): Promise<void> {
    await requestJson(`/api/me/vision-credential/${provider}`, { method: 'DELETE' });
  },

  openRouterConnectUrl(): string {
    return '/api/me/vision-credential/openrouter/start';
  },

  seedSampleWorkshop(): Promise<{
    printersCreated: number;
    filamentsCreated: number;
    tasksCreated: number;
  }> {
    return requestJson('/api/demo/seed', { method: 'POST' });
  },

  uploadPhotoDataUrl(imageDataUrl: string): Promise<{ filename: string; photoUrl: string }> {
    return requestJson('/api/uploads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageDataUrl }),
    });
  },

  analyzeFilamentPhoto(payload: {
    imageDataUrl: string;
    fallbackColorHex?: string;
    fallbackColorName?: string;
  }): Promise<VisionAnalysisResult> {
    return requestJson<VisionAnalysisResult>('/api/vision/analyze-filament', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  // ---- Filaments ----

  async listFilaments(filters?: {
    search?: string;
    material?: string;
    brand?: string;
    colorFamily?: string;
  }): Promise<Filament[]> {
    const params = new URLSearchParams();
    if (filters?.search?.trim()) params.set('search', filters.search.trim());
    if (filters?.material && filters.material !== 'all') params.set('material', filters.material);
    if (filters?.brand && filters.brand !== 'all') params.set('brand', filters.brand);
    if (filters?.colorFamily && filters.colorFamily !== 'all') {
      params.set('colorFamily', filters.colorFamily);
    }
    const qs = params.toString();
    const res = await requestJson<{ filaments: Filament[] }>(
      `/api/filaments${qs ? `?${qs}` : ''}`
    );
    return res.filaments;
  },

  async createFilament(input: FilamentInput): Promise<Filament> {
    const res = await requestJson<{ filament: Filament }>('/api/filaments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    return res.filament;
  },

  async updateFilament(id: string, patch: Partial<FilamentInput>): Promise<Filament> {
    const res = await requestJson<{ filament: Filament }>(`/api/filaments/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    return res.filament;
  },

  async deleteFilament(id: string): Promise<void> {
    await requestJson(`/api/filaments/${id}`, { method: 'DELETE' });
  },

  async confirmFilamentLocation(id: string): Promise<Filament> {
    const res = await requestJson<{ filament: Filament }>(
      `/api/filaments/${id}/confirm-location`,
      { method: 'POST' }
    );
    return res.filament;
  },

  async lookupBarcode(code: string, cadence: OfdRefreshInterval, signal?: AbortSignal): Promise<{
    matches: BarcodeMatch[];
    indexVersion: string | null;
  }> {
    return requestJson('/api/filaments/lookup-barcode', {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, cadence }),
    });
  },

  async previewImport(
    table: ParsedTable,
    columnMap: ImportColumnMap
  ): Promise<ImportDraftRow[]> {
    const res = await requestJson<{ drafts: ImportDraftRow[] }>('/api/filaments/import/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...table, columnMap }),
    });
    return res.drafts;
  },

  async commitImport(rows: FilamentInput[]): Promise<{ created: number }> {
    return requestJson('/api/filaments/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rows }),
    });
  },

  async listLocations(): Promise<StorageLocation[]> {
    const res = await requestJson<{ locations: StorageLocation[] }>('/api/locations');
    return res.locations;
  },

  async createLocation(input: StorageLocationInput): Promise<StorageLocation> {
    const res = await requestJson<{ location: StorageLocation }>('/api/locations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    return res.location;
  },

  async renameLocation(id: string, name: string): Promise<StorageLocation> {
    const res = await requestJson<{ location: StorageLocation }>(`/api/locations/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    return res.location;
  },

  async deleteLocation(id: string): Promise<void> {
    await requestJson(`/api/locations/${id}`, { method: 'DELETE' });
  },

  // ---- Printers ----

  async listPrinters(): Promise<PrinterWithDetails[]> {
    const res = await requestJson<{ printers: PrinterWithDetails[] }>('/api/printers');
    return res.printers;
  },

  async createPrinter(input: PrinterInput): Promise<PrinterWithDetails> {
    const res = await requestJson<{ printer: PrinterWithDetails }>('/api/printers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    return res.printer;
  },

  async updatePrinter(id: string, patch: Partial<PrinterInput>): Promise<PrinterWithDetails> {
    const res = await requestJson<{ printer: PrinterWithDetails }>(`/api/printers/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    return res.printer;
  },

  async deletePrinter(id: string): Promise<void> {
    await requestJson(`/api/printers/${id}`, { method: 'DELETE' });
  },

  // ---- Maintenance ----

  async createMaintenanceTask(
    printerId: string,
    input: MaintenanceTaskInput
  ): Promise<MaintenanceTask> {
    const res = await requestJson<{ task: MaintenanceTask }>(
      `/api/printers/${printerId}/maintenance`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      }
    );
    return res.task;
  },

  async updateMaintenanceTask(
    taskId: string,
    patch: Partial<MaintenanceTaskInput & { status: 'pending' | 'completed' }>
  ): Promise<MaintenanceTask> {
    const res = await requestJson<{ task: MaintenanceTask }>(`/api/maintenance/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    return res.task;
  },

  async completeMaintenanceTask(
    taskId: string,
    options?: { notes?: string; completedDate?: string }
  ): Promise<{ task: MaintenanceTask; historyEntry: MaintenanceHistoryEntry }> {
    return requestJson(`/api/maintenance/${taskId}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options ?? {}),
    });
  },

  async deleteMaintenanceTask(taskId: string): Promise<void> {
    await requestJson(`/api/maintenance/${taskId}`, { method: 'DELETE' });
  },
};

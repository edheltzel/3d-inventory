import { lookupGtin, normalizeGtin, OFD_REFRESH_DAYS, type GtinIndex, type OfdRefreshInterval } from '../../shared/barcode';
import { findNearestFilamentColor, normalizeHexColor } from '../../shared/colors';
import { mapImportRows } from '../../shared/import';
import { seedSampleWorkshop } from '../../shared/seed';
import type { VisionAnalysisResult } from '../../shared/types';
import type { api as serverApi } from './api';
import { indexedDbBackend, type DemoBackend } from './demo-backend';
import { DEMO_SCHEMA_VERSION, DemoError, DemoInventory, seededDemoState } from './demo-store';

type Api = typeof serverApi;

const PHOTO_PREFIX = 'demo-photo:';
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const OFD_GTIN_INDEX_URL = 'https://api.openfilamentdatabase.org/api/v1/gtin-index.json';
const BARCODE_OFFLINE_MESSAGE =
  'Barcode lookup needs the Open Filament Database, which this browser cannot reach right now. Add the spool by hand instead.';
const DEMO_VISION_NOTICE =
  'Demo: the color was read in your browser. Fill in the brand and material yourself.';

export interface DemoClientOptions {
  fetchFn?: typeof fetch;
}

export function createDemoClient(backend: DemoBackend, options: DemoClientOptions = {}) {
  const fetchFn = options.fetchFn ?? ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init));
  let queue: Promise<unknown> = Promise.resolve();
  const photoUrls = new Map<string, string>();
  let gtinCache: { fetchedAt: number; index: GtinIndex } | null = null;

  async function load() {
    const saved = await backend.loadState();
    if (saved?.version === DEMO_SCHEMA_VERSION) return new DemoInventory(saved);
    const fresh = await seededDemoState();
    await backend.replaceState(fresh);
    return new DemoInventory(fresh);
  }

  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = queue.then(async () =>
      globalThis.navigator?.locks ? await navigator.locks.request('layerhouse-demo-inventory', task) : await task()
    );
    queue = result.catch(() => undefined);
    return result;
  }

  function run<T>(task: (inv: DemoInventory) => T | Promise<T>, persist = false): Promise<T> {
    return enqueue(async () => {
      const inv = await load();
      const value = await task(inv);
      if (persist) await backend.saveState(inv.state);
      return value;
    });
  }

  const isDemoRef = (value: string | null | undefined): value is string =>
    typeof value === 'string' && value.startsWith(PHOTO_PREFIX);

  async function urlFor(ref: string | null): Promise<string | null> {
    if (!isDemoRef(ref)) return ref;
    const cached = photoUrls.get(ref);
    if (cached) return cached;
    const blob = await backend.getPhoto(ref);
    if (!blob) return null;
    const url = URL.createObjectURL(blob);
    photoUrls.set(ref, url);
    return url;
  }

  function refFor<T extends string | null | undefined>(photoUrl: T): T | string {
    if (typeof photoUrl !== 'string') return photoUrl;
    for (const [ref, url] of photoUrls) {
      if (url === photoUrl) return ref;
    }
    return photoUrl;
  }

  async function dropPhoto(ref: string | null | undefined) {
    if (!isDemoRef(ref)) return;
    const url = photoUrls.get(ref);
    if (url) URL.revokeObjectURL(url);
    photoUrls.delete(ref);
    await backend.deletePhoto(ref);
  }

  async function present<T extends { photoUrl: string | null }>(item: T): Promise<T> {
    return { ...item, photoUrl: await urlFor(item.photoUrl) };
  }

  const withPhotoRef = <T extends { photoUrl?: string | null }>(input: T): T =>
    input.photoUrl === undefined ? input : { ...input, photoUrl: refFor(input.photoUrl) };

  async function loadGtinIndex(cadence: OfdRefreshInterval, signal?: AbortSignal): Promise<GtinIndex> {
    const maxAge = OFD_REFRESH_DAYS[cadence] * 86_400_000;
    if (gtinCache && Date.now() - gtinCache.fetchedAt < maxAge) return gtinCache.index;
    let response: Response;
    try {
      response = await fetchFn(OFD_GTIN_INDEX_URL, { signal });
    } catch (err) {
      if (signal?.aborted) throw err;
      throw new Error(BARCODE_OFFLINE_MESSAGE);
    }
    if (!response.ok) throw new Error('The Open Filament Database is unavailable right now.');
    const index = (await response.json()) as GtinIndex;
    if (!index?.codes || typeof index.codes !== 'object' || Array.isArray(index.codes)) {
      throw new Error('The Open Filament Database returned an unexpected index.');
    }
    gtinCache = { fetchedAt: Date.now(), index };
    return index;
  }

  const api = {
    async getConfigStatus() {
      return { visionConfigured: false, visionProvider: 'fallback', visionSource: 'fallback' } as const;
    },

    async getAccount() {
      return { signedIn: false, email: null, via: null, localHost: false, signInAvailable: false };
    },

    signInUrl(): never {
      throw new DemoError('The demo does not use accounts.');
    },

    signOutUrl(): never {
      throw new DemoError('The demo does not use accounts.');
    },

    async getVisionSettings() {
      return {
        signedIn: false,
        email: null,
        storageReady: false,
        serverConfigured: false,
        visionSource: 'fallback' as const,
        credentials: [],
      };
    },

    async saveVisionCredential(): Promise<never> {
      throw new DemoError('The demo uses local color only.');
    },

    async removeVisionCredential() {},

    openRouterConnectUrl(): never {
      throw new DemoError('The demo uses local color only.');
    },

    seedSampleWorkshop() {
      return run(async (inv) => {
        if (!inv.isEmpty()) {
          throw new DemoError('Inventory already has data. Delete existing items before loading sample data.');
        }
        return seedSampleWorkshop(inv);
      }, true);
    },

    async uploadPhotoDataUrl(imageDataUrl: string) {
      const match = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/i.exec(imageDataUrl);
      if (!match?.[1] || !match[2]) throw new DemoError('That file is not a supported image.');
      if (match[2].length > Math.ceil(MAX_PHOTO_BYTES / 3) * 4) throw new DemoError('Uploaded image exceeds 10 MB limit');
      const bytes = Uint8Array.from(atob(match[2]), (char) => char.charCodeAt(0));
      if (bytes.length > MAX_PHOTO_BYTES) throw new DemoError('Uploaded image exceeds 10 MB limit');
      const blob = new Blob([bytes], { type: match[1] });
      return run(async () => {
        const filename = `${PHOTO_PREFIX}${crypto.randomUUID()}`;
        await backend.putPhoto(filename, blob);
        const photoUrl = URL.createObjectURL(blob);
        photoUrls.set(filename, photoUrl);
        return { filename, photoUrl };
      });
    },

    async analyzeFilamentPhoto(payload: {
      imageDataUrl: string;
      fallbackColorHex?: string;
      fallbackColorName?: string;
    }): Promise<VisionAnalysisResult> {
      const colorHex = normalizeHexColor(payload.fallbackColorHex, '#EA580C');
      return {
        mode: 'fallback',
        provider: 'local_color',
        notice: DEMO_VISION_NOTICE,
        confidence: 'low',
        detected: {
          brand: '',
          colorName: payload.fallbackColorName?.trim() || findNearestFilamentColor(colorHex).name,
          colorHex,
          material: 'PLA',
          weightGrams: 1000,
          diameterMm: 1.75,
          notes: '',
        },
      };
    },

    async listFilaments(filters?: Parameters<Api['listFilaments']>[0]) {
      const filaments = await run((inv) => inv.listFilaments(filters));
      return Promise.all(filaments.map(present));
    },

    async createFilament(input: Parameters<Api['createFilament']>[0]) {
      const { retired, created } = await run((inv) => {
        const retired = input.retireFilamentId ? inv.getFilament(input.retireFilamentId)?.photoUrl ?? null : null;
        return { retired, created: inv.createFilament(withPhotoRef(input)) };
      }, true);
      await dropPhoto(retired);
      return present(created);
    },

    async updateFilament(id: string, patch: Parameters<Api['updateFilament']>[1]) {
      const { before, retired, after } = await run((inv) => {
        const before = inv.getFilament(id)?.photoUrl ?? null;
        const retired = patch.retireFilamentId ? inv.getFilament(patch.retireFilamentId)?.photoUrl ?? null : null;
        return { before, retired, after: inv.updateFilament(id, withPhotoRef(patch)) };
      }, true);
      if (before !== after.photoUrl) await dropPhoto(before);
      await dropPhoto(retired);
      return present(after);
    },

    async deleteFilament(id: string) {
      const deleted = await run((inv) => inv.deleteFilament(id), true);
      await dropPhoto(deleted.photoUrl);
    },

    async confirmFilamentLocation(id: string) {
      return present(await run((inv) => inv.confirmFilamentLocation(id), true));
    },

    async lookupBarcode(code: string, cadence: OfdRefreshInterval, signal?: AbortSignal) {
      if (!normalizeGtin(code)) throw new DemoError('A barcode needs 8 to 14 digits.');
      const index = await loadGtinIndex(cadence, signal);
      return { matches: lookupGtin(index, code), indexVersion: index.version ?? null };
    },

    async previewImport(...[table, columnMap]: Parameters<Api['previewImport']>) {
      return mapImportRows(table, columnMap);
    },

    async commitImport(rows: Parameters<Api['commitImport']>[0]) {
      return run((inv) => {
        for (const row of rows) inv.createFilament({ ...row, source: 'manual' });
        return { created: rows.length };
      }, true);
    },

    listLocations() {
      return run((inv) => inv.listLocations(), true);
    },

    createLocation(input: Parameters<Api['createLocation']>[0]) {
      return run((inv) => {
        if (input.name.trim().length > 60) throw new DemoError('A location name can be at most 60 characters.');
        return inv.createLocation(input);
      }, true);
    },

    renameLocation(id: string, name: string) {
      return run((inv) => inv.renameLocation(id, name), true);
    },

    async deleteLocation(id: string) {
      await run((inv) => inv.deleteLocation(id), true);
    },

    async listPrinters() {
      const printers = await run((inv) => inv.listPrinters());
      return Promise.all(printers.map(present));
    },

    async createPrinter(input: Parameters<Api['createPrinter']>[0]) {
      return present(await run((inv) => inv.createPrinter(withPhotoRef(input)), true));
    },

    async updatePrinter(id: string, patch: Parameters<Api['updatePrinter']>[1]) {
      const { before, after } = await run((inv) => {
        const before = inv.getPrinter(id)?.photoUrl ?? null;
        return { before, after: inv.updatePrinter(id, withPhotoRef(patch)) };
      }, true);
      if (before !== after.photoUrl) await dropPhoto(before);
      return present(after);
    },

    async deletePrinter(id: string) {
      const deleted = await run((inv) => inv.deletePrinter(id), true);
      await dropPhoto(deleted.photoUrl);
    },

    createMaintenanceTask(printerId: string, input: Parameters<Api['createMaintenanceTask']>[1]) {
      return run((inv) => inv.createMaintenanceTask(printerId, input), true);
    },

    updateMaintenanceTask(taskId: string, patch: Parameters<Api['updateMaintenanceTask']>[1]) {
      return run((inv) => inv.updateMaintenanceTask(taskId, patch), true);
    },

    completeMaintenanceTask(taskId: string, options?: Parameters<Api['completeMaintenanceTask']>[1]) {
      return run((inv) => inv.completeMaintenanceTask(taskId, options), true);
    },

    async deleteMaintenanceTask(taskId: string) {
      await run((inv) => inv.deleteMaintenanceTask(taskId), true);
    },
  };
  const checkedApi: Api = api;

  async function reset() {
    await enqueue(async () => {
      const fresh = await seededDemoState();
      await backend.replaceState(fresh);
      for (const url of photoUrls.values()) URL.revokeObjectURL(url);
      photoUrls.clear();
      gtinCache = null;
    });
  }

  return { api: checkedApi, reset };
}

const demo = createDemoClient(indexedDbBackend());

export const api = demo.api;
export const resetDemo = demo.reset;

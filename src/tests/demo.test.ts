import { describe, expect, it, vi } from 'vitest';
import { createDemoClient } from '../client/lib/demo-api';
import type { DemoBackend } from '../client/lib/demo-backend';
import type { DemoState } from '../client/lib/demo-store';
import { isLowStock } from '../client/lib/format';
import { PUT_AWAY_LOCATION_ID, PUT_AWAY_LOCATION_NAME } from '../shared/locations';
import { addDaysToIsoDate, todayIsoDate } from '../shared/maintenance';

function memoryBackend(): DemoBackend {
  let state: DemoState | null = null;
  const photos = new Map<string, Blob>();
  return {
    loadState: async () => structuredClone(state),
    saveState: async (next) => { state = structuredClone(next); },
    putPhoto: async (key, blob) => { photos.set(key, blob); },
    getPhoto: async (key) => photos.get(key) ?? null,
    deletePhoto: async (key) => { photos.delete(key); },
    replaceState: async (next) => { state = structuredClone(next); photos.clear(); },
  };
}

const spool = { brand: 'Test brand', colorName: 'Blue', colorHex: '#0000FF', material: 'PLA' as const };
const pixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAEAQH/5nNX1wAAAABJRU5ErkJggg==';

describe('browser-only demo', () => {
  it('allows six location levels, rejects a seventh, and updates paths after rename', async () => {
    const { api } = createDemoClient(memoryBackend());
    const root = await api.createLocation({ name: 'Test root' });
    const filament = await api.createFilament({ ...spool, location: 'Test root / B / C / D / E / F' });
    await expect(api.createLocation({ name: 'G', parentId: filament.locationId })).rejects.toThrow('at most 6');
    await expect(api.createFilament({ ...spool, location: 'One / Two / Three / Four / Five / Six / Seven' })).rejects.toThrow('at most 6');
    await expect(api.deleteLocation(root.id)).rejects.toThrow('Move the spools');
    await api.renameLocation(root.id, 'Moved');
    expect(await api.listFilaments({ search: 'Moved / B' })).toEqual([expect.objectContaining({ id: filament.id, location: 'Moved / B / C / D / E / F' })]);
    expect(await api.listLocations()).not.toContainEqual(expect.objectContaining({ name: 'One' }));
  });

  it('swaps the loaded spool into To put away unless loading an additional spool', async () => {
    const { api } = createDemoClient(memoryBackend());
    const printer = await api.createPrinter({ name: 'Swap printer', model: '', brand: '' });
    const loaded = await api.createFilament({ ...spool, colorName: 'Loaded', location: 'Test shelf / Bin' });
    await api.updateFilament(loaded.id, { printerId: printer.id, printerLoad: 'swap' });
    const extra = await api.createFilament({ ...spool, colorName: 'Extra', printerId: printer.id, printerLoad: 'add' });
    const mounted = async () => (await api.listPrinters()).find((p) => p.id === printer.id)?.mountedFilaments.map((f) => f.id).sort();
    expect(await mounted()).toEqual([loaded.id, extra.id].sort());

    const incoming = await api.createFilament({ ...spool, colorName: 'Incoming' });
    await api.updateFilament(incoming.id, { printerId: printer.id, printerLoad: 'swap' });
    expect(await mounted()).toEqual([incoming.id]);
    const [staged] = await api.listFilaments({ search: 'Loaded' });
    expect(staged).toMatchObject({ printerId: null, locationId: PUT_AWAY_LOCATION_ID, location: PUT_AWAY_LOCATION_NAME, lastLocationId: loaded.locationId });
    expect((await api.listLocations()).filter((l) => l.id === PUT_AWAY_LOCATION_ID)).toHaveLength(1);
  });

  it('deletes only the selected used-up spool on swap and rejects a stale selection', async () => {
    const backend = memoryBackend();
    const { api } = createDemoClient(backend);
    const printer = await api.createPrinter({ name: 'Retire printer', model: '', brand: '' });
    const photo = await api.uploadPhotoDataUrl(pixel);
    const usedUp = await api.createFilament({ ...spool, colorName: 'Empty', printerId: printer.id, photoUrl: photo.photoUrl });
    const other = await api.createFilament({ ...spool, colorName: 'Other', printerId: printer.id, printerLoad: 'add' });
    const incoming = await api.createFilament({ ...spool, colorName: 'Fresh' });
    const bystander = await api.createFilament({ ...spool, colorName: 'Bystander' });

    await expect(api.updateFilament(incoming.id, { printerId: printer.id, printerLoad: 'swap', retireFilamentId: bystander.id })).rejects.toThrow('no longer on this printer');
    await api.updateFilament(incoming.id, { printerId: printer.id, printerLoad: 'swap', retireFilamentId: usedUp.id });
    const ids = (await api.listFilaments()).map((f) => f.id);
    expect(ids).not.toContain(usedUp.id);
    expect(await backend.getPhoto(photo.filename)).toBeNull();
    expect(ids).toEqual(expect.arrayContaining([incoming.id, other.id, bystander.id]));
    expect((await api.listFilaments({ search: 'Other' }))[0]).toMatchObject({ locationId: PUT_AWAY_LOCATION_ID });
  });

  it('keeps the 20% low-stock boundary after saving weights', async () => {
    const { api } = createDemoClient(memoryBackend());
    const filament = await api.createFilament({ ...spool, freshWeightG: 1000, remainingWeightG: 201 });
    expect(isLowStock(filament)).toBe(false);
    await api.updateFilament(filament.id, { remainingWeightG: 200 });
    const [saved] = await api.listFilaments({ brand: 'test brand', material: 'PLA', colorFamily: 'blue' });
    expect(saved?.remainingWeightG).toBe(200);
    expect(saved && isLowStock(saved)).toBe(true);
  });

  it('classifies maintenance and advances recurring work on completion', async () => {
    const { api } = createDemoClient(memoryBackend());
    const printer = await api.createPrinter({ name: 'Test printer', model: '', brand: '' });
    const today = todayIsoDate();
    const recurring = await api.createMaintenanceTask(printer.id, { title: 'Clean', dueDate: addDaysToIsoDate(today, -1), intervalDays: 14 });
    const oneOff = await api.createMaintenanceTask(printer.id, { title: 'Tune', dueDate: addDaysToIsoDate(today, 7) });
    expect(recurring.urgency).toBe('overdue');
    expect(oneOff.urgency).toBe('due_soon');
    expect((await api.listPrinters()).find((p) => p.id === printer.id)).toMatchObject({ overdueCount: 1, dueSoonCount: 1 });
    expect(await api.completeMaintenanceTask(recurring.id, { completedDate: today, notes: 'Done' })).toMatchObject({ task: { status: 'pending', urgency: 'upcoming', dueDate: addDaysToIsoDate(today, 14) }, historyEntry: { taskId: recurring.id, notes: 'Done' } });
    expect((await api.completeMaintenanceTask(oneOff.id)).task.urgency).toBe('completed');
    await api.deleteMaintenanceTask(recurring.id);
    expect((await api.listPrinters()).find((p) => p.id === printer.id)?.history).toContainEqual(expect.objectContaining({ taskTitle: 'Clean', taskId: null }));
  });

  it('loads stored photo blobs, revokes replaced URLs, and resets to the seed', async () => {
    const backend = memoryBackend();
    const client = createDemoClient(backend);
    const photo = await client.api.uploadPhotoDataUrl(pixel);
    const filament = await client.api.createFilament({ ...spool, photoUrl: photo.photoUrl });
    expect(await backend.getPhoto(photo.filename)).toBeInstanceOf(Blob);
    const reopened = createDemoClient(backend);
    const [saved] = await reopened.api.listFilaments({ brand: spool.brand });
    expect(saved?.photoUrl).toMatch(/^blob:/);
    expect(saved?.photoUrl).not.toBe(photo.photoUrl);
    const replacement = await reopened.api.uploadPhotoDataUrl(pixel);
    const revoke = vi.spyOn(URL, 'revokeObjectURL');
    try {
      await reopened.api.updateFilament(filament.id, { photoUrl: replacement.photoUrl });
      expect(revoke).toHaveBeenCalledWith(saved?.photoUrl);
      expect(await backend.getPhoto(photo.filename)).toBeNull();
      await reopened.reset();
      expect(revoke).toHaveBeenCalledWith(replacement.photoUrl);
      expect(await backend.getPhoto(replacement.filename)).toBeNull();
      const { api } = createDemoClient(backend);
      expect(await api.listFilaments()).toHaveLength(6);
      expect(await api.listPrinters()).toHaveLength(3);
      expect(await api.listFilaments({ brand: spool.brand })).toEqual([]);
    } finally {
      revoke.mockRestore();
      URL.revokeObjectURL(photo.photoUrl);
    }
  });

  it('never sends photos to a provider and reports unreachable barcode lookup', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch'));
    const { api } = createDemoClient(memoryBackend(), { fetchFn });
    expect(await api.analyzeFilamentPhoto({ imageDataUrl: pixel, fallbackColorHex: '#123456', fallbackColorName: 'Deep blue' })).toMatchObject({ mode: 'fallback', provider: 'local_color', detected: { colorHex: '#123456', colorName: 'Deep blue' } });
    const photo = await api.uploadPhotoDataUrl(pixel);
    expect(fetchFn).not.toHaveBeenCalled();
    await expect(api.lookupBarcode('12345678', 'daily')).rejects.toThrow('Add the spool by hand');
    URL.revokeObjectURL(photo.photoUrl);
  });
});

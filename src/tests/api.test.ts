import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createWorkerApp } from '../worker/app';
import type { WorkerEnv } from '../worker/env';
import { createTestWorkerEnv } from './helpers/cfBindings';

// 1x1 transparent PNG
const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';

describe('Cloudflare Worker API routes (Hono + D1 + R2)', () => {
  let app: ReturnType<typeof createWorkerApp>;
  let env: WorkerEnv;
  let r2Keys: () => string[];
  let closeEnv: () => void;

  beforeEach(() => {
    app = createWorkerApp();
    const created = createTestWorkerEnv();
    env = created.env;
    r2Keys = created.r2Keys;
    closeEnv = created.close;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    closeEnv();
  });

  it('reports config status without exposing API keys', async () => {
    const res = await app.request('/api/config/status', {}, env);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      visionConfigured: false,
      visionProvider: 'fallback',
      visionSource: 'fallback',
    });
  });

  it('uploads photos to R2, serves them with Content-Type and cache headers, and blocks invalid keys', async () => {
    const uploadRes = await app.request(
      '/api/uploads',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl: TINY_PNG_DATA_URL }),
      },
      env
    );
    expect(uploadRes.status).toBe(201);
    const uploaded = (await uploadRes.json()) as { photoUrl: string; filename: string };
    expect(uploaded.photoUrl).toMatch(/^\/api\/uploads\/.+\.png$/);
    expect(r2Keys()).toContain(uploaded.filename);

    const fetchImg = await app.request(uploaded.photoUrl, {}, env);
    expect(fetchImg.status).toBe(200);
    expect(fetchImg.headers.get('content-type')).toBe('image/png');
    expect(fetchImg.headers.get('cache-control')).toContain('immutable');
    expect(fetchImg.headers.get('etag')).toBeTruthy();

    const traversal = await app.request('/api/uploads/..%2Fpackage.json', {}, env);
    expect(traversal.status).toBe(404);

    const badMime = await app.request(
      '/api/uploads',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl: 'data:text/plain;base64,SGVsbG8=' }),
      },
      env
    );
    expect(badMime.status).toBe(400);
  });

  it('deletes associated R2 photos when a filament is deleted', async () => {
    const uploadRes = await app.request(
      '/api/uploads',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl: TINY_PNG_DATA_URL }),
      },
      env
    );
    const { photoUrl, filename } = (await uploadRes.json()) as {
      photoUrl: string;
      filename: string;
    };

    const createRes = await app.request(
      '/api/filaments',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brand: 'Polymaker',
          colorName: 'Emerald Green',
          colorHex: '#16A34A',
          material: 'PETG',
          photoUrl,
        }),
      },
      env
    );
    expect(createRes.status).toBe(201);
    const { filament } = (await createRes.json()) as { filament: { id: string } };
    expect(r2Keys()).toContain(filename);

    const delRes = await app.request(
      `/api/filaments/${filament.id}`,
      { method: 'DELETE' },
      env
    );
    expect(delRes.status).toBe(200);
    expect(r2Keys()).not.toContain(filename);
  });

  it('analyzes a filament photo via fallback when no vision secret is configured', async () => {
    const res = await app.request(
      '/api/vision/analyze-filament',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: TINY_PNG_DATA_URL,
          fallbackColorHex: '#EA580C',
          fallbackColorName: 'Signal Orange',
        }),
      },
      env
    );
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      mode: string;
      detected: { colorHex: string; colorName: string };
    };
    expect(data.mode).toBe('fallback');
    expect(data.detected.colorHex).toBe('#EA580C');
    expect(data.detected.colorName).toBe('Signal Orange');
  });

  it('supports end-to-end filament, printer, and maintenance CRUD workflows on D1', async () => {
    const pRes = await app.request(
      '/api/printers',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Voron 2.4',
          brand: 'Voron',
          model: '2.4 R2',
          nozzleSizeMm: 0.4,
          status: 'active',
        }),
      },
      env
    );
    expect(pRes.status).toBe(201);
    const { printer } = (await pRes.json()) as { printer: { id: string } };

    const fRes = await app.request(
      '/api/filaments',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brand: 'Polymaker',
          colorName: 'Galaxy Black',
          colorHex: '#18181B',
          material: 'ABS',
          freshWeightG: 1000,
          remainingWeightG: 850,
          printerId: printer.id,
          location: 'Voron 2.4',
        }),
      },
      env
    );
    expect(fRes.status).toBe(201);

    const tRes = await app.request(
      `/api/printers/${printer.id}/maintenance`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Belt tension check',
          intervalDays: 45,
          dueDate: '2026-11-20',
        }),
      },
      env
    );
    expect(tRes.status).toBe(201);
    const { task } = (await tRes.json()) as { task: { id: string } };

    const cRes = await app.request(
      `/api/maintenance/${task.id}/complete`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: 'Tuned to 110Hz', completedDate: '2026-11-22' }),
      },
      env
    );
    expect(cRes.status).toBe(200);
    const completed = (await cRes.json()) as {
      task: { dueDate: string };
      historyEntry: { notes: string };
    };
    expect(completed.task.dueDate).toBe('2027-01-06');
    expect(completed.historyEntry.notes).toBe('Tuned to 110Hz');

    const listRes = await app.request('/api/printers', {}, env);
    const { printers } = (await listRes.json()) as {
      printers: Array<{ mountedFilaments: unknown[]; history: unknown[] }>;
    };
    expect(printers).toHaveLength(1);
    expect(printers[0]?.mountedFilaments).toHaveLength(1);
    expect(printers[0]?.history).toHaveLength(1);
  });

  it('seeds sample workshop data on empty D1 and refuses duplicate seeding', async () => {
    const first = await app.request('/api/demo/seed', { method: 'POST' }, env);
    expect(first.status).toBe(201);

    const second = await app.request('/api/demo/seed', { method: 'POST' }, env);
    expect(second.status).toBe(409);
  });


  it('protects a location tree containing spools and removes it once empty', async () => {
    const request = (path: string, method: string, body?: unknown) => app.request(path, {
      method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
    }, env);
    const made = await request('/api/filaments', 'POST', {
      brand: 'Acme', colorName: 'Red', colorHex: '#FF0000', material: 'PLA', location: 'Garage / Rack',
    });
    const { filament } = await made.json() as { filament: { id: string; locationId: string } };
    const { locations } = await (await request('/api/locations', 'GET')).json() as { locations: Array<{ id: string; name: string }> };
    const garage = locations.find((location) => location.name === 'Garage');
    expect(garage).toBeDefined();
    const path = '/api/locations/' + garage?.id;
    expect((await request(path, 'DELETE')).status).toBe(409);
    expect(await (await request('/api/filaments', 'GET')).json()).toMatchObject({ filaments: [{ locationId: filament.locationId }] });
    expect((await request('/api/filaments/' + filament.id, 'PATCH', { location: 'Desk' })).status).toBe(200);
    expect((await request(path, 'DELETE')).status).toBe(200);
    expect(await (await request('/api/locations', 'GET')).json()).toMatchObject({ locations: [{ name: 'Desk' }] });
  });

  it('accepts a text-only relocation and honors a selected location ID', async () => {
    const json = (method: string, body: unknown) => ({
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const created = await app.request('/api/filaments', json('POST', {
      brand: 'Acme', colorName: 'Red', colorHex: '#FF0000', material: 'PLA',
    }), env);
    expect(created.status).toBe(201);
    const { filament } = await created.json() as { filament: { id: string; locationId: string } };
    const path = '/api/filaments/' + filament.id;
    const moved = await app.request(path, json('PATCH', { location: 'Garage / Rack' }), env);
    expect(moved.status).toBe(200);
    expect(await moved.json()).toMatchObject({ filament: { location: 'Garage / Rack' } });
    const restored = await app.request(path, json('PATCH', { locationId: filament.locationId }), env);
    expect(await restored.json()).toMatchObject({ filament: { location: 'Workshop / Shelf 1 / Bin 1' } });
    const rejected = await app.request(path, json('PATCH', { locationId: 'missing' }), env);
    expect(rejected.status).toBe(400);
  });

  it('swaps the loaded spool when PATCH puts another spool on an occupied printer', async () => {
    const json = (method: string, body: unknown) => ({
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const { printer } = await (await app.request('/api/printers', json('POST', { name: 'Voron', brand: 'Voron', model: '2.4' }), env)).json() as { printer: { id: string } };
    const spool = { colorHex: '#FF0000', material: 'PLA' };
    const { filament: loaded } = await (await app.request('/api/filaments', json('POST', { ...spool, brand: 'Acme', colorName: 'Red', location: 'Garage / Rack' }), env)).json() as { filament: { id: string; locationId: string } };
    await app.request('/api/filaments/' + loaded.id, json('PATCH', { printerId: printer.id, printerLoad: 'swap' }), env);
    const { filament: incoming } = await (await app.request('/api/filaments', json('POST', { ...spool, brand: 'Acme', colorName: 'Blue' }), env)).json() as { filament: { id: string } };

    expect((await app.request('/api/filaments/' + incoming.id, json('PATCH', { printerId: printer.id, printerLoad: 'sideways' }), env)).status).toBe(400);
    const swapped = await app.request('/api/filaments/' + incoming.id, json('PATCH', { printerId: printer.id, printerLoad: 'swap' }), env);
    expect(swapped.status).toBe(200);

    const { printers } = await (await app.request('/api/printers', {}, env)).json() as { printers: Array<{ mountedFilaments: Array<{ id: string }> }> };
    expect(printers[0]?.mountedFilaments.map((entry) => entry.id)).toEqual([incoming.id]);
    expect(await (await app.request('/api/filaments/' + loaded.id, {}, env)).json()).toMatchObject({
      filament: { printerId: null, location: 'To put away', locationId: 'to-put-away', lastLocationId: loaded.locationId },
    });
  });

  it('keeps both spools when an older app adds one to an occupied printer without printerLoad', async () => {
    const json = (method: string, body: unknown) => ({
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const { printer } = await (await app.request('/api/printers', json('POST', { name: 'Voron', brand: 'Voron', model: '2.4' }), env)).json() as { printer: { id: string } };
    const spool = { colorHex: '#FF0000', material: 'PLA', brand: 'Acme', printerId: printer.id };
    const first = await app.request('/api/filaments', json('POST', { ...spool, colorName: 'Red' }), env);
    const second = await app.request('/api/filaments', json('POST', { ...spool, colorName: 'Blue' }), env);
    expect([first.status, second.status]).toEqual([201, 201]);
    const { printers } = await (await app.request('/api/printers', {}, env)).json() as { printers: Array<{ mountedFilaments: Array<{ colorName: string }> }> };
    expect(printers[0]?.mountedFilaments.map((entry) => entry.colorName).sort()).toEqual(['Blue', 'Red']);
  });

  it('answers a stale put back with 409 and leaves the remounted spool alone', async () => {
    const json = (method: string, body: unknown) => ({
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const { printer } = await (await app.request('/api/printers', json('POST', { name: 'Voron', brand: 'Voron', model: '2.4' }), env)).json() as { printer: { id: string } };
    const spool = { colorHex: '#FF0000', material: 'PLA', brand: 'Acme' };
    const { filament: loaded } = await (await app.request('/api/filaments', json('POST', { ...spool, colorName: 'Red', location: 'Garage / Rack' }), env)).json() as { filament: { id: string; locationId: string } };
    await app.request('/api/filaments/' + loaded.id, json('PATCH', { printerId: printer.id }), env);
    await app.request('/api/filaments', json('POST', { ...spool, colorName: 'Blue', printerId: printer.id }), env);
    await app.request('/api/filaments/' + loaded.id, json('PATCH', { printerId: printer.id, printerLoad: 'add' }), env);

    const stale = await app.request('/api/filaments/' + loaded.id, json('PATCH', { locationId: loaded.locationId, expectedLocationId: 'to-put-away' }), env);
    expect(stale.status).toBe(409);
    expect(await (await app.request('/api/filaments/' + loaded.id, {}, env)).json()).toMatchObject({ filament: { printerId: printer.id } });
  });

  it('deletes only the selected used-up spool while mounting the incoming one, and rejects a stale selection', async () => {
    const json = (method: string, body: unknown) => ({
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const create = async (body: object) =>
      ((await (await app.request('/api/filaments', json('POST', { colorHex: '#FF0000', material: 'PLA', brand: 'Acme', ...body }), env)).json()) as { filament: { id: string } }).filament;
    const { printer } = await (await app.request('/api/printers', json('POST', { name: 'Voron', brand: 'Voron', model: '2.4' }), env)).json() as { printer: { id: string } };
    const usedUp = await create({ colorName: 'Empty', printerId: printer.id, printerLoad: 'swap' });
    const other = await create({ colorName: 'Other', printerId: printer.id, printerLoad: 'add' });
    const incoming = await create({ colorName: 'Fresh' });
    const bystander = await create({ colorName: 'Shelf' });

    const stale = await app.request('/api/filaments/' + incoming.id, json('PATCH', { printerId: printer.id, printerLoad: 'swap', retireFilamentId: bystander.id }), env);
    expect(stale.status).toBe(409);
    const self = await app.request('/api/filaments/' + incoming.id, json('PATCH', { printerId: printer.id, printerLoad: 'swap', retireFilamentId: incoming.id }), env);
    expect(self.status).toBe(409);
    const extra = await app.request('/api/filaments/' + incoming.id, json('PATCH', { printerId: printer.id, printerLoad: 'add', retireFilamentId: usedUp.id }), env);
    expect(extra.status).toBe(409);
    expect((await app.request('/api/filaments/' + bystander.id, {}, env)).status).toBe(200);
    expect((await app.request('/api/filaments/' + usedUp.id, {}, env)).status).toBe(200);

    const swapped = await app.request('/api/filaments/' + incoming.id, json('PATCH', { printerId: printer.id, printerLoad: 'swap', retireFilamentId: usedUp.id }), env);
    expect(swapped.status).toBe(200);
    expect((await app.request('/api/filaments/' + usedUp.id, {}, env)).status).toBe(404);
    expect(await (await app.request('/api/filaments/' + other.id, {}, env)).json()).toMatchObject({ filament: { locationId: 'to-put-away' } });
    const { printers } = await (await app.request('/api/printers', {}, env)).json() as { printers: Array<{ mountedFilaments: Array<{ id: string }> }> };
    expect(printers[0]?.mountedFilaments.map((entry) => entry.id)).toEqual([incoming.id]);

    const again = await app.request('/api/filaments/' + bystander.id, json('PATCH', { printerId: printer.id, printerLoad: 'swap', retireFilamentId: usedUp.id }), env);
    expect(again.status).toBe(409);
    expect((await app.request('/api/filaments/' + incoming.id, {}, env)).status).toBe(200);
  });

  it('rejects an invalid import before creating any spools', async () => {
    const spool = { brand: 'Acme', colorName: 'Red', colorHex: '#FF0000', material: 'PLA' };
    for (const invalid of [{ freshWeightG: '' }, { quantity: 1.5 }, { location: 'A/B/C/D/E/F/G' }]) {
      const result = await app.request('/api/filaments/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows: [spool, { ...spool, ...invalid }] }),
      }, env);
      expect(result.status).toBe(400);
    }
    const list = await app.request('/api/filaments', {}, env);
    expect(await list.json()).toMatchObject({ filaments: [] });
  });

  it.each([
    [undefined, 1], ['daily', 1], ['weekly', 7], ['monthly', 30], ['quarterly', 90],
  ] as const)('refreshes the KV index on demand for %s cadence', async (cadence, days) => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(2_000_000_000_000);
    const start = Date.now();
    const stored = new Map<string, string>();
    env.CACHE = {
      async get(key: string) {
        const raw = stored.get(key);
        return raw ? (JSON.parse(raw) as unknown) : null;
      },
      async put(key: string, value: string) {
        stored.set(key, value);
      },
      async delete(key: string) {
        stored.delete(key);
      },
    };
    let fetches = 0;
    const cachedApp = createWorkerApp({
      fetchFn: async () => {
        fetches += 1;
        return new Response(
          JSON.stringify({
            version: '2026.12.04',
            codes: {
              '00191314034277': [{ brand_name: 'Hatchbox', material_slug: 'PLA', variant_name: 'Black' }],
            },
          })
        );
      },
    });

    const lookup = () =>
      cachedApp.request(
        '/api/filaments/lookup-barcode',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: '191314034277', cadence }),
        },
        env
      );

    const first = await lookup();
    expect(first.status).toBe(200);
    const body = (await first.json()) as { matches: Array<{ brand: string }>; indexVersion: string };
    expect(body.matches[0]?.brand).toBe('Hatchbox');
    expect(body.indexVersion).toBe('2026.12.04');

    now.mockReturnValue(start + days * 86_400_000 - 1);
    expect((await lookup()).status).toBe(200);
    expect(fetches).toBe(1);

    now.mockReturnValue(start + days * 86_400_000);
    expect((await lookup()).status).toBe(200);
    expect(fetches).toBe(2);
  });
});

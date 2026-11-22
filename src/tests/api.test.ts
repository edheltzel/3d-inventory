import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../server/app.js';
import { InventoryStore } from '../server/db.js';

// 1x1 transparent PNG
const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';

describe('HTTP API endpoints', () => {
  let store: InventoryStore;
  let uploadsDir: string;
  let baseUrl: string;
  let closeServer: () => Promise<void>;

  beforeEach(async () => {
    store = new InventoryStore(':memory:');
    uploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), '3d-inv-uploads-'));
    const app = createApp({ store, uploadsDir, env: {} });

    await new Promise<void>((resolve) => {
      const server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        closeServer = () =>
          new Promise<void>((res) => server.close(() => res()));
        resolve();
      });
    });
  });

  afterEach(async () => {
    await closeServer();
    store.close();
    fs.rmSync(uploadsDir, { recursive: true, force: true });
  });

  it('reports config status without exposing API keys', async () => {
    const res = await fetch(`${baseUrl}/api/config/status`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toEqual({ visionConfigured: false, visionProvider: 'fallback' });
  });

  it('uploads and serves photo files and blocks path traversal', async () => {
    const uploadRes = await fetch(`${baseUrl}/api/uploads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageDataUrl: TINY_PNG_DATA_URL }),
    });
    expect(uploadRes.status).toBe(201);
    const uploaded = (await uploadRes.json()) as { photoUrl: string; filename: string };
    expect(uploaded.photoUrl).toMatch(/^\/api\/uploads\/.+\.png$/);

    const fetchImg = await fetch(`${baseUrl}${uploaded.photoUrl}`);
    expect(fetchImg.status).toBe(200);

    const traversal = await fetch(`${baseUrl}/api/uploads/..%2Fpackage.json`);
    expect(traversal.status).toBe(404);
  });

  it('analyzes a filament photo via fallback when no vision key is configured', async () => {
    const res = await fetch(`${baseUrl}/api/vision/analyze-filament`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageDataUrl: TINY_PNG_DATA_URL,
        fallbackColorHex: '#EA580C',
        fallbackColorName: 'Signal Orange',
      }),
    });
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      mode: string;
      detected: { colorHex: string; colorName: string };
    };
    expect(data.mode).toBe('fallback');
    expect(data.detected.colorHex).toBe('#EA580C');
    expect(data.detected.colorName).toBe('Signal Orange');
  });

  it('supports end-to-end filament, printer, and maintenance CRUD workflows', async () => {
    // Create printer
    const pRes = await fetch(`${baseUrl}/api/printers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Voron 2.4',
        brand: 'Voron',
        model: '2.4 R2',
        nozzleSizeMm: 0.4,
        status: 'active',
      }),
    });
    expect(pRes.status).toBe(201);
    const { printer } = (await pRes.json()) as { printer: { id: string } };

    // Create filament mounted on printer
    const fRes = await fetch(`${baseUrl}/api/filaments`, {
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
    });
    expect(fRes.status).toBe(201);

    // Create maintenance task
    const tRes = await fetch(`${baseUrl}/api/printers/${printer.id}/maintenance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Belt tension check',
        intervalDays: 45,
        dueDate: '2026-11-20',
      }),
    });
    expect(tRes.status).toBe(201);
    const { task } = (await tRes.json()) as { task: { id: string } };

    // Complete maintenance task
    const cRes = await fetch(`${baseUrl}/api/maintenance/${task.id}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notes: 'Tuned to 110Hz', completedDate: '2026-11-22' }),
    });
    expect(cRes.status).toBe(200);
    const completed = (await cRes.json()) as {
      task: { dueDate: string };
      historyEntry: { notes: string };
    };
    expect(completed.task.dueDate).toBe('2027-01-06');
    expect(completed.historyEntry.notes).toBe('Tuned to 110Hz');

    // Verify hydrated printer reflects mounted spool and history
    const listRes = await fetch(`${baseUrl}/api/printers`);
    const { printers } = (await listRes.json()) as {
      printers: Array<{ mountedFilaments: unknown[]; history: unknown[] }>;
    };
    expect(printers).toHaveLength(1);
    expect(printers[0]?.mountedFilaments).toHaveLength(1);
    expect(printers[0]?.history).toHaveLength(1);
  });

  it('seeds sample workshop data on empty DB and refuses duplicate seeding', async () => {
    const first = await fetch(`${baseUrl}/api/demo/seed`, { method: 'POST' });
    expect(first.status).toBe(201);

    const second = await fetch(`${baseUrl}/api/demo/seed`, { method: 'POST' });
    expect(second.status).toBe(409);
  });
});

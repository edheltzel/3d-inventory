import { Hono } from 'hono';
import { z } from 'zod';
import {
  FILAMENT_MATERIALS,
  PRINTER_STATUSES,
  type FilamentSourcedData,
} from '../shared/types';
import { D1InventoryStore } from './db';
import type { WorkerEnv } from './env';
import {
  MAX_UPLOAD_BYTES,
  PhotoValidationError,
  deletePhotoFromR2,
  encodeBytesToBase64,
  normalizeImageMimeType,
  parseDataUrlImage,
  savePhotoToR2,
  servePhotoFromR2,
} from './photos';
import { seedSampleWorkshop } from './seed';
import { analyzeFilamentPhoto, getVisionConfigStatus } from './vision';

export interface WorkerAppOptions {
  fetchFn?: typeof fetch;
}

const filamentCreateSchema = z.object({
  brand: z.string().trim().min(1, 'Brand is required').max(120),
  colorName: z.string().trim().min(1, 'Color name is required').max(120),
  colorHex: z.string().trim().regex(/^#?[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/, 'Invalid hex color'),
  material: z.enum(FILAMENT_MATERIALS),
  diameterMm: z.coerce.number().min(0.5).max(5).optional(),
  freshWeightG: z.coerce.number().min(0).max(50000).optional(),
  remainingWeightG: z.coerce.number().min(0).max(50000).optional(),
  quantity: z.coerce.number().int().min(1).max(999).optional(),
  location: z.string().trim().max(200).optional(),
  printerId: z.string().trim().nullable().optional(),
  photoUrl: z.string().trim().max(500).nullable().optional(),
  notes: z.string().max(2000).optional(),
  source: z.enum(['ai_vision', 'color_fallback', 'manual']).optional(),
  sourced: z.record(z.unknown()).nullable().optional(),
});

const filamentUpdateSchema = filamentCreateSchema.partial();

const printerCreateSchema = z.object({
  name: z.string().trim().min(1, 'Printer name is required').max(120),
  brand: z.string().trim().max(120).default(''),
  model: z.string().trim().max(120).default(''),
  nozzleSizeMm: z.coerce.number().min(0.1).max(2.0).optional(),
  status: z.enum(PRINTER_STATUSES).optional(),
  photoUrl: z.string().trim().max(500).nullable().optional(),
  notes: z.string().max(2000).optional(),
});

const printerUpdateSchema = printerCreateSchema.partial();

const maintenanceCreateSchema = z.object({
  title: z.string().trim().min(1, 'Task title is required').max(160),
  category: z.string().trim().max(60).optional(),
  intervalDays: z.union([z.coerce.number().int().min(1).max(3650), z.null()]).optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Due date must be YYYY-MM-DD'),
  notes: z.string().max(2000).optional(),
});

const maintenanceUpdateSchema = maintenanceCreateSchema.partial().extend({
  status: z.enum(['pending', 'completed']).optional(),
});

const maintenanceCompleteSchema = z.object({
  notes: z.string().max(2000).optional(),
  completedDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

const visionAnalyzeBodySchema = z.object({
  imageDataUrl: z.string().min(20).optional(),
  fallbackColorHex: z.string().max(20).optional(),
  fallbackColorName: z.string().max(120).optional(),
});

const dataUrlUploadSchema = z.object({
  imageDataUrl: z.string().min(20),
});

async function readJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export function createWorkerApp(options: WorkerAppOptions = {}) {
  const fetchFn = options.fetchFn ?? fetch;
  const app = new Hono<{ Bindings: WorkerEnv }>();

  // ---- Health & Config Status ----

  app.get('/api/health', async (c) => {
    const store = new D1InventoryStore(c.env.DB);
    return c.json({
      ok: true,
      ...getVisionConfigStatus(c.env),
      isEmpty: await store.isEmpty(),
    });
  });

  app.get('/api/config/status', (c) => {
    return c.json(getVisionConfigStatus(c.env));
  });

  // ---- Sample Data Seed ----

  app.post('/api/demo/seed', async (c) => {
    const store = new D1InventoryStore(c.env.DB);
    if (!(await store.isEmpty())) {
      return c.json(
        { error: 'Inventory already has data. Delete existing items before loading sample data.' },
        409
      );
    }
    const result = await seedSampleWorkshop(store);
    return c.json(result, 201);
  });

  // ---- Uploads (Cloudflare R2) ----

  app.post('/api/uploads', async (c) => {
    const contentType = c.req.header('content-type') || '';

    if (contentType.includes('multipart/form-data')) {
      const form = await c.req.parseBody();
      const photo = form.photo;
      if (!(photo instanceof File)) {
        return c.json({ error: 'Provide a photo file field' }, 400);
      }
      if (photo.size > MAX_UPLOAD_BYTES) {
        return c.json({ error: 'Uploaded image exceeds 10 MB limit' }, 400);
      }
      const buffer = await photo.arrayBuffer();
      const saved = await savePhotoToR2(c.env.PHOTOS, buffer, photo.type || 'image/jpeg');
      return c.json(saved, 201);
    }

    const body = await readJsonBody(c.req.raw);
    const parsed = dataUrlUploadSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Provide a photo file or imageDataUrl' }, 400);
    }

    const decoded = parseDataUrlImage(parsed.data.imageDataUrl);
    const saved = await savePhotoToR2(c.env.PHOTOS, decoded.bytes, decoded.mimeType);
    return c.json(saved, 201);
  });

  app.get('/api/uploads/:key', async (c) => {
    const key = c.req.param('key');
    const response = await servePhotoFromR2(c.env.PHOTOS, key);
    if (!response) {
      return c.json({ error: 'Photo not found' }, 404);
    }
    return response;
  });

  // ---- AI Vision Filament Detection ----

  app.post('/api/vision/analyze-filament', async (c) => {
    const contentType = c.req.header('content-type') || '';
    let imageBase64 = '';
    let mimeType = 'image/jpeg';
    let fallbackColorHex: string | undefined;
    let fallbackColorName: string | undefined;

    if (contentType.includes('multipart/form-data')) {
      const form = await c.req.parseBody();
      const photo = form.photo;
      if (!(photo instanceof File)) {
        return c.json({ error: 'Provide a filament photo for analysis' }, 400);
      }
      if (photo.size === 0 || photo.size > MAX_UPLOAD_BYTES) {
        return c.json({ error: 'Image must be between 1 byte and 10 MB' }, 400);
      }
      const { mime } = normalizeImageMimeType(photo.type || 'image/jpeg');
      const bytes = new Uint8Array(await photo.arrayBuffer());
      imageBase64 = encodeBytesToBase64(bytes);
      mimeType = mime;
      if (typeof form.fallbackColorHex === 'string') {
        fallbackColorHex = form.fallbackColorHex;
      }
      if (typeof form.fallbackColorName === 'string') {
        fallbackColorName = form.fallbackColorName;
      }
    } else {
      const body = await readJsonBody(c.req.raw);
      const parsed = visionAnalyzeBodySchema.safeParse(body);
      if (!parsed.success || !parsed.data.imageDataUrl) {
        return c.json({ error: 'Provide a filament photo for analysis' }, 400);
      }
      const decoded = parseDataUrlImage(parsed.data.imageDataUrl);
      imageBase64 = decoded.base64;
      mimeType = decoded.mimeType;
      fallbackColorHex = parsed.data.fallbackColorHex;
      fallbackColorName = parsed.data.fallbackColorName;
    }

    const result = await analyzeFilamentPhoto(
      { imageBase64, mimeType, fallbackColorHex, fallbackColorName },
      c.env,
      fetchFn
    );
    return c.json(result);
  });

  // ---- Filaments CRUD ----

  app.get('/api/filaments', async (c) => {
    const store = new D1InventoryStore(c.env.DB);
    const filaments = await store.listFilaments({
      search: c.req.query('search'),
      material: c.req.query('material'),
      brand: c.req.query('brand'),
      colorFamily: c.req.query('colorFamily'),
    });
    return c.json({ filaments });
  });

  app.get('/api/filaments/:id', async (c) => {
    const store = new D1InventoryStore(c.env.DB);
    const filament = await store.getFilamentById(c.req.param('id'));
    if (!filament) {
      return c.json({ error: 'Filament not found' }, 404);
    }
    return c.json({ filament });
  });

  app.post('/api/filaments', async (c) => {
    const store = new D1InventoryStore(c.env.DB);
    const body = await readJsonBody(c.req.raw);
    const parsed = filamentCreateSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        {
          error: parsed.error.issues[0]?.message || 'Invalid filament payload',
          issues: parsed.error.issues,
        },
        400
      );
    }

    const data = parsed.data;
    if (data.printerId && !(await store.getPrinterById(data.printerId))) {
      return c.json({ error: 'Referenced printer does not exist' }, 400);
    }

    const filament = await store.createFilament({
      ...data,
      sourced: (data.sourced ?? null) as FilamentSourcedData | null,
    });
    return c.json({ filament }, 201);
  });

  app.patch('/api/filaments/:id', async (c) => {
    const store = new D1InventoryStore(c.env.DB);
    const body = await readJsonBody(c.req.raw);
    const parsed = filamentUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        {
          error: parsed.error.issues[0]?.message || 'Invalid filament update payload',
          issues: parsed.error.issues,
        },
        400
      );
    }

    const data = parsed.data;
    if (data.printerId && !(await store.getPrinterById(data.printerId))) {
      return c.json({ error: 'Referenced printer does not exist' }, 400);
    }

    const id = c.req.param('id');
    const existing = await store.getFilamentById(id);
    if (!existing) {
      return c.json({ error: 'Filament not found' }, 404);
    }

    const updated = await store.updateFilament(id, {
      ...data,
      sourced: undefined,
    });

    if (
      data.photoUrl !== undefined &&
      existing.photoUrl &&
      existing.photoUrl !== data.photoUrl
    ) {
      await deletePhotoFromR2(c.env.PHOTOS, existing.photoUrl);
    }

    return c.json({ filament: updated });
  });

  app.delete('/api/filaments/:id', async (c) => {
    const store = new D1InventoryStore(c.env.DB);
    const deleted = await store.deleteFilament(c.req.param('id'));
    if (!deleted) {
      return c.json({ error: 'Filament not found' }, 404);
    }
    await deletePhotoFromR2(c.env.PHOTOS, deleted.photoUrl);
    return c.json({ deletedId: deleted.id });
  });

  // ---- Printers CRUD ----

  app.get('/api/printers', async (c) => {
    const store = new D1InventoryStore(c.env.DB);
    const printers = await store.listPrinters();
    return c.json({ printers });
  });

  app.get('/api/printers/:id', async (c) => {
    const store = new D1InventoryStore(c.env.DB);
    const printer = await store.getPrinterById(c.req.param('id'));
    if (!printer) {
      return c.json({ error: 'Printer not found' }, 404);
    }
    return c.json({ printer });
  });

  app.post('/api/printers', async (c) => {
    const store = new D1InventoryStore(c.env.DB);
    const body = await readJsonBody(c.req.raw);
    const parsed = printerCreateSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        {
          error: parsed.error.issues[0]?.message || 'Invalid printer payload',
          issues: parsed.error.issues,
        },
        400
      );
    }
    const printer = await store.createPrinter(parsed.data);
    return c.json({ printer }, 201);
  });

  app.patch('/api/printers/:id', async (c) => {
    const store = new D1InventoryStore(c.env.DB);
    const body = await readJsonBody(c.req.raw);
    const parsed = printerUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        {
          error: parsed.error.issues[0]?.message || 'Invalid printer update payload',
          issues: parsed.error.issues,
        },
        400
      );
    }

    const id = c.req.param('id');
    const existing = await store.getPrinterById(id);
    if (!existing) {
      return c.json({ error: 'Printer not found' }, 404);
    }

    const updated = await store.updatePrinter(id, parsed.data);
    if (
      parsed.data.photoUrl !== undefined &&
      existing.photoUrl &&
      existing.photoUrl !== parsed.data.photoUrl
    ) {
      await deletePhotoFromR2(c.env.PHOTOS, existing.photoUrl);
    }
    return c.json({ printer: updated });
  });

  app.delete('/api/printers/:id', async (c) => {
    const store = new D1InventoryStore(c.env.DB);
    const deleted = await store.deletePrinter(c.req.param('id'));
    if (!deleted) {
      return c.json({ error: 'Printer not found' }, 404);
    }
    await deletePhotoFromR2(c.env.PHOTOS, deleted.photoUrl);
    return c.json({ deletedId: deleted.id });
  });

  // ---- Maintenance Tasks ----

  app.post('/api/printers/:printerId/maintenance', async (c) => {
    const store = new D1InventoryStore(c.env.DB);
    const body = await readJsonBody(c.req.raw);
    const parsed = maintenanceCreateSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        {
          error: parsed.error.issues[0]?.message || 'Invalid maintenance task payload',
          issues: parsed.error.issues,
        },
        400
      );
    }

    const task = await store.createMaintenanceTask(c.req.param('printerId'), parsed.data);
    if (!task) {
      return c.json({ error: 'Printer not found' }, 404);
    }
    return c.json({ task }, 201);
  });

  app.patch('/api/maintenance/:taskId', async (c) => {
    const store = new D1InventoryStore(c.env.DB);
    const body = await readJsonBody(c.req.raw);
    const parsed = maintenanceUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        {
          error: parsed.error.issues[0]?.message || 'Invalid maintenance task update',
          issues: parsed.error.issues,
        },
        400
      );
    }

    const task = await store.updateMaintenanceTask(c.req.param('taskId'), parsed.data);
    if (!task) {
      return c.json({ error: 'Maintenance task not found' }, 404);
    }
    return c.json({ task });
  });

  app.post('/api/maintenance/:taskId/complete', async (c) => {
    const store = new D1InventoryStore(c.env.DB);
    const body = (await readJsonBody(c.req.raw)) ?? {};
    const parsed = maintenanceCompleteSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        {
          error: parsed.error.issues[0]?.message || 'Invalid completion payload',
          issues: parsed.error.issues,
        },
        400
      );
    }

    const result = await store.completeMaintenanceTask(c.req.param('taskId'), parsed.data);
    if (!result) {
      return c.json({ error: 'Maintenance task not found' }, 404);
    }
    return c.json(result);
  });

  app.delete('/api/maintenance/:taskId', async (c) => {
    const store = new D1InventoryStore(c.env.DB);
    const deleted = await store.deleteMaintenanceTask(c.req.param('taskId'));
    if (!deleted) {
      return c.json({ error: 'Maintenance task not found' }, 404);
    }
    return c.json({ deletedId: c.req.param('taskId') });
  });

  // ---- API 404 & Error Handling ----

  app.all('/api/*', (c) => {
    return c.json({ error: 'API route not found' }, 404);
  });

  app.onError((err, c) => {
    if (err instanceof PhotoValidationError) {
      return c.json({ error: err.message }, 400);
    }
    console.error(
      JSON.stringify({
        level: 'error',
        path: c.req.path,
        method: c.req.method,
        message: err instanceof Error ? err.message : 'Internal server error',
      })
    );
    return c.json({ error: 'Internal server error' }, 500);
  });

  return app;
}

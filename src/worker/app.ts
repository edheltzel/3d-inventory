import { Hono, type Context, type Handler } from 'hono';
import { z } from 'zod';
import {
  FILAMENT_MATERIALS,
  PRINTER_LOADS,
  PRINTER_STATUSES,
  type FilamentSourcedData,
} from '../shared/types';
import { D1InventoryStore, LocationError, SpoolSwapError } from './db';
import { MAX_LOCATION_LEVELS, splitLocationPath } from '../shared/locations';
import {
  lookupGtin, normalizeGtin, OFD_REFRESH_DAYS, OFD_REFRESH_INTERVALS,
  type GtinIndex, type OfdRefreshInterval,
} from '../shared/barcode';
import { mapImportRows, type ImportColumnMap } from '../shared/import';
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
import { registerAccountRoutes } from './accountRoutes';
import { seedSampleWorkshop } from './seed';
import { analyzeFilamentPhoto, buildFallbackVisionResult, getVisionConfigStatus, serverVisionCredential } from './vision';
import {
  configStatusFor,
  loadUserVisionContext,
  recordCredentialUse,
  registerVisionCredentialRoutes,
  unlockUserCredential,
  visionRequester,
} from './visionRoutes';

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
  location: z.string().trim().max(400).optional(),
  locationId: z.string().trim().min(1).nullable().optional(),
  printerId: z.string().trim().nullable().optional(),
  printerLoad: z.enum(PRINTER_LOADS).optional(),
  retireFilamentId: z.string().trim().min(1).nullable().optional(),
  expectedPrinterSpoolIds: z.array(z.string().trim().min(1)).max(100).optional(),
  photoUrl: z.string().trim().max(500).nullable().optional(),
  notes: z.string().max(2000).optional(),
  source: z.enum(['ai_vision', 'color_fallback', 'manual']).optional(),
  sourced: z.record(z.unknown()).nullable().optional(),
});

const filamentUpdateSchema = filamentCreateSchema.partial().extend({
  expectedLocationId: z.string().trim().min(1).nullable().optional(),
});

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

const locationCreateSchema = z.object({
  name: z.string().trim().min(1, 'A location needs a name.').max(60),
  parentId: z.string().trim().nullable().optional(),
});

const locationRenameSchema = z.object({
  name: z.string().trim().min(1, 'A location needs a name.').max(60),
});

const barcodeLookupSchema = z.object({
  code: z.string().trim().min(1, 'Scan or type a barcode.').max(32),
  cadence: z.enum(OFD_REFRESH_INTERVALS).default('daily'),
});

const importRowSchema = z.object({
  brand: z.string().trim().min(1).max(120),
  colorName: z.string().trim().min(1).max(120),
  colorHex: z.string().trim().regex(/^#?[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/),
  material: z.enum(FILAMENT_MATERIALS),
  freshWeightG: z.number().min(0).max(50000).optional(),
  remainingWeightG: z.number().min(0).max(50000).optional(),
  quantity: z.number().int().min(1).max(999).optional(),
  location: z.string().trim().max(400).refine(
    (path) => splitLocationPath(path).length <= MAX_LOCATION_LEVELS,
    'Location has more than 6 levels.'
  ).optional(),
  notes: z.string().max(2000).optional(),
});

const importCommitSchema = z.object({
  rows: z.array(importRowSchema).min(1).max(2000),
});

const importPreviewSchema = z.object({
  headers: z.array(z.string()).max(50),
  rows: z.array(z.array(z.string())).max(2000),
  columnMap: z.object({
    brand: z.number().int().nullable(),
    colorName: z.number().int().nullable(),
    material: z.number().int().nullable(),
    weightGrams: z.number().int().nullable(),
    location: z.number().int().nullable(),
    quantity: z.number().int().nullable(),
    notes: z.number().int().nullable(),
  }),
});

const OFD_GTIN_INDEX_URL = 'https://api.openfilamentdatabase.org/api/v1/gtin-index.json';
const OFD_CACHE_KEY = 'ofd:gtin-index:v2';
const SECONDS_PER_DAY = 86_400;
type CachedGtinIndex = { fetchedAt: number; index: GtinIndex };

async function loadGtinIndex(
  fetchFn: typeof fetch,
  cadence: OfdRefreshInterval,
  cache?: WorkerEnv['CACHE']
): Promise<GtinIndex> {
  const cached = await cache?.get(OFD_CACHE_KEY, 'json') as CachedGtinIndex | null | undefined;
  const maxAge = OFD_REFRESH_DAYS[cadence] * SECONDS_PER_DAY * 1000;
  if (cached?.index?.codes && Date.now() - cached.fetchedAt < maxAge) return cached.index;

  const response = await fetchFn(OFD_GTIN_INDEX_URL);
  if (!response.ok) {
    throw new Error('The Open Filament Database is unavailable right now.');
  }
  const index = (await response.json()) as GtinIndex;
  if (!index?.codes || typeof index.codes !== 'object' || Array.isArray(index.codes)) {
    throw new Error('The Open Filament Database returned an unexpected index.');
  }
  await cache?.put(OFD_CACHE_KEY, JSON.stringify({ fetchedAt: Date.now(), index }), {
    expirationTtl: OFD_REFRESH_DAYS.quarterly * SECONDS_PER_DAY,
  });
  return index;
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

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

  app.use('/api/*', async (c, next) => {
    if (SAFE_METHODS.has(c.req.method)) return next();
    const fetchSite = c.req.header('sec-fetch-site');
    const origin = c.req.header('origin');
    const crossSite = fetchSite ? fetchSite !== 'same-origin' : Boolean(origin) && origin !== new URL(c.req.url).origin;
    if (crossSite) return c.json({ error: 'Cross-site requests are not allowed.' }, 403);
    return next();
  });

  const safeConfigStatus = async (c: Context<{ Bindings: WorkerEnv }>) => {
    try {
      return await configStatusFor(c.env, await loadUserVisionContext(c, fetchFn));
    } catch {
      console.warn('Could not load vision status');
      return getVisionConfigStatus();
    }
  };

  // ---- Health & Config Status ----

  app.get('/api/health', async (c) => {
    const store = new D1InventoryStore(c.env.DB);
    c.header('Cache-Control', 'no-store');
    return c.json({
      ok: true,
      ...(await safeConfigStatus(c)),
      isEmpty: await store.isEmpty(),
    });
  });

  const configHandler: Handler<{ Bindings: WorkerEnv }> = async (c) => {
    c.header('Cache-Control', 'no-store');
    return c.json(await safeConfigStatus(c));
  };
  app.get('/api/config', configHandler);
  app.get('/api/config/status', configHandler);

  registerVisionCredentialRoutes(app, fetchFn);
  registerAccountRoutes(app, fetchFn);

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

    const input = { imageBase64, mimeType, fallbackColorHex, fallbackColorName };
    const storageFallback = () => c.json(buildFallbackVisionResult(input, 'Could not load your AI vision settings. The spool color was read locally. Review details below.'));
    let context: Awaited<ReturnType<typeof loadUserVisionContext>>;
    try {
      context = await loadUserVisionContext(c, fetchFn);
    } catch {
      return storageFallback();
    }
    const requester = visionRequester(context);
    if (!requester) {
      return c.json(buildFallbackVisionResult(input, serverVisionCredential(c.env)
        ? 'Sign in through Cloudflare Access to use AI vision. The spool color was read locally. Review details below.'
        : 'AI vision is not set up on this server. The spool color was read locally. Review details below.'));
    }
    const userCredential = await unlockUserCredential(context);
    if (!userCredential && context.active) {
      if (context.kek) await recordCredentialUse(context, 'The saved key could not be unlocked. Add it again.');
      return c.json(buildFallbackVisionResult(input, 'Could not unlock your saved key. Color only was used. Open AI vision settings to see your options.'));
    }
    const credential = userCredential ?? serverVisionCredential(c.env);
    let allowed = true;
    if (credential) {
      try {
        allowed = await context.store.allowAnalysis(requester);
      } catch {
        return storageFallback();
      }
    }
    if (!allowed) {
      c.header('Retry-After', '60');
      return c.json({ error: 'Too many photo analyses. Try again in a minute.' }, 429);
    }
    const result = await analyzeFilamentPhoto(input, c.env, fetchFn, credential);
    if (userCredential) await recordCredentialUse(context, result.notice);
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

    const retiring = data.retireFilamentId ? await store.getFilamentById(data.retireFilamentId) : null;
    const filament = await store.createFilament({
      ...data,
      sourced: (data.sourced ?? null) as FilamentSourcedData | null,
    });
    if (retiring && !(await store.getFilamentById(retiring.id))) {
      await deletePhotoFromR2(c.env.PHOTOS, retiring.photoUrl);
    }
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

    const retiring = data.retireFilamentId ? await store.getFilamentById(data.retireFilamentId) : null;
    const updated = await store.updateFilament(id, {
      ...data,
      sourced: undefined,
    });
    if (retiring && !(await store.getFilamentById(retiring.id))) {
      await deletePhotoFromR2(c.env.PHOTOS, retiring.photoUrl);
    }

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

  app.post('/api/filaments/:id/confirm-location', async (c) => {
    const store = new D1InventoryStore(c.env.DB);
    const confirmed = await store.confirmFilamentLocation(
      c.req.param('id'),
      new Date().toISOString()
    );
    if (!confirmed) return c.json({ error: 'Filament not found' }, 404);
    return c.json({ filament: confirmed });
  });

  // ---- Locations ----

  app.get('/api/locations', async (c) => {
    const store = new D1InventoryStore(c.env.DB);
    return c.json({ locations: await store.listLocations() });
  });

  app.post('/api/locations', async (c) => {
    const store = new D1InventoryStore(c.env.DB);
    const parsed = locationCreateSchema.safeParse(await readJsonBody(c.req.raw));
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message || 'Invalid location' }, 400);
    }
    try {
      const location = await store.createLocation({
        name: parsed.data.name,
        parentId: parsed.data.parentId ?? null,
      });
      return c.json({ location }, 201);
    } catch (err) {
      if (err instanceof LocationError) return c.json({ error: err.message }, 400);
      throw err;
    }
  });

  app.patch('/api/locations/:id', async (c) => {
    const store = new D1InventoryStore(c.env.DB);
    const parsed = locationRenameSchema.safeParse(await readJsonBody(c.req.raw));
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message || 'Invalid location' }, 400);
    }
    try {
      const location = await store.renameLocation(c.req.param('id'), parsed.data.name);
      if (!location) return c.json({ error: 'Location not found' }, 404);
      return c.json({ location });
    } catch (err) {
      if (err instanceof LocationError) return c.json({ error: err.message }, 400);
      throw err;
    }
  });

  app.delete('/api/locations/:id', async (c) => {
    const store = new D1InventoryStore(c.env.DB);
    const id = c.req.param('id');
    try {
      if (!(await store.deleteLocation(id))) return c.json({ error: 'Location not found' }, 404);
      return c.json({ deletedId: id });
    } catch (err) {
      if (err instanceof LocationError) return c.json({ error: err.message }, 409);
      throw err;
    }
  });

  // ---- Open Filament Database ----

  app.post('/api/filaments/lookup-barcode', async (c) => {
    const parsed = barcodeLookupSchema.safeParse(await readJsonBody(c.req.raw));
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message || 'Invalid barcode' }, 400);
    }
    if (!normalizeGtin(parsed.data.code)) {
      return c.json({ error: 'A barcode needs 8 to 14 digits.' }, 400);
    }
    try {
      const index = await loadGtinIndex(fetchFn, parsed.data.cadence, c.env.CACHE);
      const matches = lookupGtin(index, parsed.data.code);
      return c.json({
        matches,
        indexVersion: index.version ?? null,
      });
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : 'Barcode lookup failed.' },
        502
      );
    }
  });

  // ---- Column-mapped list import ----

  app.post('/api/filaments/import/preview', async (c) => {
    const parsed = importPreviewSchema.safeParse(await readJsonBody(c.req.raw));
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message || 'Invalid import' }, 400);
    }
    const drafts = mapImportRows(
      { headers: parsed.data.headers, rows: parsed.data.rows },
      parsed.data.columnMap as ImportColumnMap
    );
    return c.json({ drafts });
  });

  app.post('/api/filaments/import', async (c) => {
    const store = new D1InventoryStore(c.env.DB);
    const parsed = importCommitSchema.safeParse(await readJsonBody(c.req.raw));
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message || 'Invalid import' }, 400);
    }
    const created = [];
    for (const row of parsed.data.rows) {
      created.push(await store.createFilament({ ...row, source: 'manual' }));
    }
    return c.json({ created: created.length, filaments: created }, 201);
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
    if (err instanceof SpoolSwapError) return c.json({ error: err.message }, 409);
    if (err instanceof PhotoValidationError || err instanceof LocationError) {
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

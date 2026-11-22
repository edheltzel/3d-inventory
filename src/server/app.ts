import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  FILAMENT_MATERIALS,
  PRINTER_STATUSES,
  type FilamentSourcedData,
} from '../shared/types.js';
import { InventoryStore } from './db.js';
import { seedSampleWorkshop } from './seed.js';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_UPLOAD_BYTES,
  deleteUploadedPhoto,
  ensureUploadsDir,
  parseDataUrlImage,
  resolveSafeUploadPath,
  saveImageBuffer,
} from './uploads.js';
import { analyzeFilamentPhoto, getVisionConfigStatus, type VisionEnv } from './vision.js';

export interface AppOptions {
  store: InventoryStore;
  uploadsDir: string;
  staticClientDir?: string;
  env?: VisionEnv;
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

export function createApp(options: AppOptions): express.Express {
  const { store, uploadsDir, staticClientDir, env = process.env, fetchFn = fetch } = options;
  ensureUploadsDir(uploadsDir);

  const app = express();
  app.use(express.json({ limit: '15mb' }));

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_UPLOAD_BYTES },
    fileFilter: (_req, file, cb) => {
      const normalized = file.mimetype.toLowerCase();
      if (ALLOWED_IMAGE_MIME_TYPES[normalized]) {
        cb(null, true);
      } else {
        cb(new Error(`Unsupported image type: ${file.mimetype}`));
      }
    },
  });

  // ---- Health & Config Status ----

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      ...getVisionConfigStatus(env),
      isEmpty: store.isEmpty(),
    });
  });

  app.get('/api/config/status', (_req, res) => {
    res.json(getVisionConfigStatus(env));
  });

  // ---- Sample Data Seed (explicit user trigger) ----

  app.post('/api/demo/seed', (_req, res) => {
    if (!store.isEmpty()) {
      res.status(409).json({
        error: 'Inventory already has data. Delete existing items before loading sample data.',
      });
      return;
    }
    const result = seedSampleWorkshop(store);
    res.status(201).json(result);
  });

  // ---- Uploads ----

  app.post('/api/uploads', upload.single('photo'), (req, res, next) => {
    try {
      if (req.file) {
        const saved = saveImageBuffer(uploadsDir, req.file.buffer, req.file.mimetype);
        res.status(201).json(saved);
        return;
      }

      const parsed = dataUrlUploadSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Provide a photo file or imageDataUrl' });
        return;
      }

      const decoded = parseDataUrlImage(parsed.data.imageDataUrl);
      const saved = saveImageBuffer(uploadsDir, decoded.buffer, decoded.mimeType);
      res.status(201).json(saved);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/uploads/:filename', (req, res) => {
    const safePath = resolveSafeUploadPath(uploadsDir, req.params.filename);
    if (!safePath || !fs.existsSync(safePath)) {
      res.status(404).json({ error: 'Photo not found' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(safePath);
  });

  // ---- AI Vision Filament Detection ----

  app.post(
    '/api/vision/analyze-filament',
    upload.single('photo'),
    async (req, res, next) => {
      try {
        let imageBase64 = '';
        let mimeType = 'image/jpeg';
        let fallbackColorHex: string | undefined;
        let fallbackColorName: string | undefined;

        if (req.file) {
          imageBase64 = req.file.buffer.toString('base64');
          mimeType = req.file.mimetype;
          if (typeof req.body?.fallbackColorHex === 'string') {
            fallbackColorHex = req.body.fallbackColorHex;
          }
          if (typeof req.body?.fallbackColorName === 'string') {
            fallbackColorName = req.body.fallbackColorName;
          }
        } else {
          const parsed = visionAnalyzeBodySchema.safeParse(req.body);
          if (!parsed.success || !parsed.data.imageDataUrl) {
            res.status(400).json({ error: 'Provide a filament photo for analysis' });
            return;
          }
          const decoded = parseDataUrlImage(parsed.data.imageDataUrl);
          imageBase64 = decoded.base64;
          mimeType = decoded.mimeType;
          fallbackColorHex = parsed.data.fallbackColorHex;
          fallbackColorName = parsed.data.fallbackColorName;
        }

        const result = await analyzeFilamentPhoto(
          { imageBase64, mimeType, fallbackColorHex, fallbackColorName },
          env,
          fetchFn
        );

        res.json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  // ---- Filaments CRUD ----

  app.get('/api/filaments', (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const material = typeof req.query.material === 'string' ? req.query.material : undefined;
    const brand = typeof req.query.brand === 'string' ? req.query.brand : undefined;
    const colorFamily =
      typeof req.query.colorFamily === 'string' ? req.query.colorFamily : undefined;

    const filaments = store.listFilaments({ search, material, brand, colorFamily });
    res.json({ filaments });
  });

  app.get('/api/filaments/:id', (req, res) => {
    const filament = store.getFilamentById(req.params.id);
    if (!filament) {
      res.status(404).json({ error: 'Filament not found' });
      return;
    }
    res.json({ filament });
  });

  app.post('/api/filaments', (req, res) => {
    const parsed = filamentCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid filament payload',
        issues: parsed.error.issues,
      });
      return;
    }

    const data = parsed.data;
    if (data.printerId && !store.getPrinterById(data.printerId)) {
      res.status(400).json({ error: 'Referenced printer does not exist' });
      return;
    }

    const filament = store.createFilament({
      ...data,
      sourced: (data.sourced ?? null) as FilamentSourcedData | null,
    });
    res.status(201).json({ filament });
  });

  app.patch('/api/filaments/:id', (req, res) => {
    const parsed = filamentUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid filament update payload',
        issues: parsed.error.issues,
      });
      return;
    }

    const data = parsed.data;
    if (data.printerId && !store.getPrinterById(data.printerId)) {
      res.status(400).json({ error: 'Referenced printer does not exist' });
      return;
    }

    const existing = store.getFilamentById(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Filament not found' });
      return;
    }

    const updated = store.updateFilament(req.params.id, {
      ...data,
      sourced: undefined,
    });

    if (
      data.photoUrl !== undefined &&
      existing.photoUrl &&
      existing.photoUrl !== data.photoUrl
    ) {
      deleteUploadedPhoto(uploadsDir, existing.photoUrl);
    }

    res.json({ filament: updated });
  });

  app.delete('/api/filaments/:id', (req, res) => {
    const deleted = store.deleteFilament(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Filament not found' });
      return;
    }
    deleteUploadedPhoto(uploadsDir, deleted.photoUrl);
    res.json({ deletedId: deleted.id });
  });

  // ---- Printers CRUD ----

  app.get('/api/printers', (_req, res) => {
    const printers = store.listPrinters();
    res.json({ printers });
  });

  app.get('/api/printers/:id', (req, res) => {
    const printer = store.getPrinterById(req.params.id);
    if (!printer) {
      res.status(404).json({ error: 'Printer not found' });
      return;
    }
    res.json({ printer });
  });

  app.post('/api/printers', (req, res) => {
    const parsed = printerCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid printer payload',
        issues: parsed.error.issues,
      });
      return;
    }
    const printer = store.createPrinter(parsed.data);
    res.status(201).json({ printer });
  });

  app.patch('/api/printers/:id', (req, res) => {
    const parsed = printerUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid printer update payload',
        issues: parsed.error.issues,
      });
      return;
    }

    const existing = store.getPrinterById(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Printer not found' });
      return;
    }

    const updated = store.updatePrinter(req.params.id, parsed.data);
    if (
      parsed.data.photoUrl !== undefined &&
      existing.photoUrl &&
      existing.photoUrl !== parsed.data.photoUrl
    ) {
      deleteUploadedPhoto(uploadsDir, existing.photoUrl);
    }
    res.json({ printer: updated });
  });

  app.delete('/api/printers/:id', (req, res) => {
    const deleted = store.deletePrinter(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Printer not found' });
      return;
    }
    deleteUploadedPhoto(uploadsDir, deleted.photoUrl);
    res.json({ deletedId: deleted.id });
  });

  // ---- Maintenance Tasks ----

  app.post('/api/printers/:printerId/maintenance', (req, res) => {
    const parsed = maintenanceCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid maintenance task payload',
        issues: parsed.error.issues,
      });
      return;
    }

    const task = store.createMaintenanceTask(req.params.printerId, parsed.data);
    if (!task) {
      res.status(404).json({ error: 'Printer not found' });
      return;
    }
    res.status(201).json({ task });
  });

  app.patch('/api/maintenance/:taskId', (req, res) => {
    const parsed = maintenanceUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid maintenance task update',
        issues: parsed.error.issues,
      });
      return;
    }

    const task = store.updateMaintenanceTask(req.params.taskId, parsed.data);
    if (!task) {
      res.status(404).json({ error: 'Maintenance task not found' });
      return;
    }
    res.json({ task });
  });

  app.post('/api/maintenance/:taskId/complete', (req, res) => {
    const parsed = maintenanceCompleteSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid completion payload',
        issues: parsed.error.issues,
      });
      return;
    }

    const result = store.completeMaintenanceTask(req.params.taskId, parsed.data);
    if (!result) {
      res.status(404).json({ error: 'Maintenance task not found' });
      return;
    }
    res.json(result);
  });

  app.delete('/api/maintenance/:taskId', (req, res) => {
    const deleted = store.deleteMaintenanceTask(req.params.taskId);
    if (!deleted) {
      res.status(404).json({ error: 'Maintenance task not found' });
      return;
    }
    res.json({ deletedId: req.params.taskId });
  });

  // ---- Production static client bundle ----

  if (staticClientDir && fs.existsSync(staticClientDir)) {
    const resolvedStatic = path.resolve(staticClientDir);
    app.use(express.static(resolvedStatic));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }
      res.sendFile(path.join(resolvedStatic, 'index.html'));
    });
  }

  // ---- Error handler ----

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      res.status(400).json({ error: err.message });
      return;
    }
    const message = err instanceof Error ? err.message : 'Internal server error';
    const isClientError =
      message.includes('Unsupported image type') ||
      message.includes('exceeds 10 MB') ||
      message.includes('Invalid image');
    res.status(isClientError ? 400 : 500).json({ error: message });
  });

  return app;
}

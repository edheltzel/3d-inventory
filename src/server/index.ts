import fs from 'node:fs';
import path from 'node:path';
import { createApp } from './app.js';
import { InventoryStore } from './db.js';
import { getVisionConfigStatus } from './vision.js';

function loadDotEnvIfPresent(): void {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const rawVal = trimmed.slice(eqIdx + 1).trim();
    const val = rawVal.replace(/^(['"])(.*)\1$/, '$2');
    if (key && process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

loadDotEnvIfPresent();

const port = Number(process.env.PORT || 3001);
const databasePath = process.env.DATABASE_PATH || path.resolve(process.cwd(), 'data/inventory.db');
const uploadsDir = process.env.UPLOADS_DIR || path.resolve(process.cwd(), 'data/uploads');
const staticClientDir =
  process.env.NODE_ENV === 'production'
    ? path.resolve(process.cwd(), 'dist/client')
    : undefined;

const store = new InventoryStore(databasePath);
const app = createApp({ store, uploadsDir, staticClientDir });

const server = app.listen(port, '0.0.0.0', () => {
  const vision = getVisionConfigStatus();
  console.log(
    `[3d-inventory] API listening on http://0.0.0.0:${port} (db: ${databasePath}, vision: ${vision.visionProvider})`
  );
});

const shutdown = () => {
  server.close(() => {
    store.close();
    process.exit(0);
  });
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

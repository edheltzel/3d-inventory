-- Initial schema for 3D Inventory (Cloudflare D1)

CREATE TABLE IF NOT EXISTS printers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  brand TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL DEFAULT '',
  nozzle_size_mm REAL NOT NULL DEFAULT 0.4,
  status TEXT NOT NULL DEFAULT 'idle',
  photo_url TEXT,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS filaments (
  id TEXT PRIMARY KEY,
  brand TEXT NOT NULL,
  color_name TEXT NOT NULL,
  color_hex TEXT NOT NULL,
  color_family TEXT NOT NULL,
  material TEXT NOT NULL,
  diameter_mm REAL NOT NULL DEFAULT 1.75,
  fresh_weight_g INTEGER NOT NULL DEFAULT 1000,
  remaining_weight_g INTEGER NOT NULL DEFAULT 1000,
  quantity INTEGER NOT NULL DEFAULT 1,
  location TEXT NOT NULL DEFAULT 'Workshop / Shelf 1 / Bin 1',
  printer_id TEXT REFERENCES printers(id) ON DELETE SET NULL,
  photo_url TEXT,
  notes TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'manual',
  sourced_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS maintenance_tasks (
  id TEXT PRIMARY KEY,
  printer_id TEXT NOT NULL REFERENCES printers(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  interval_days INTEGER,
  due_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  last_completed_at TEXT,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS maintenance_history (
  id TEXT PRIMARY KEY,
  task_id TEXT REFERENCES maintenance_tasks(id) ON DELETE SET NULL,
  printer_id TEXT NOT NULL REFERENCES printers(id) ON DELETE CASCADE,
  task_title TEXT NOT NULL,
  completed_at TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_filaments_material ON filaments(material);
CREATE INDEX IF NOT EXISTS idx_filaments_brand ON filaments(brand);
CREATE INDEX IF NOT EXISTS idx_filaments_color_family ON filaments(color_family);
CREATE INDEX IF NOT EXISTS idx_filaments_printer ON filaments(printer_id);
CREATE INDEX IF NOT EXISTS idx_maintenance_printer ON maintenance_tasks(printer_id);
CREATE INDEX IF NOT EXISTS idx_maintenance_history_printer ON maintenance_history(printer_id);

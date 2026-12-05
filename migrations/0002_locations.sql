-- User-defined storage locations (2-6 levels) and the one-month validity nudge.

CREATE TABLE IF NOT EXISTS locations (
  id TEXT PRIMARY KEY,
  parent_id TEXT REFERENCES locations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_locations_parent ON locations(parent_id);

ALTER TABLE filaments ADD COLUMN location_id TEXT REFERENCES locations(id) ON DELETE SET NULL;
ALTER TABLE filaments ADD COLUMN location_confirmed_at TEXT;

CREATE INDEX IF NOT EXISTS idx_filaments_location ON filaments(location_id);

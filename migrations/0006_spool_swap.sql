-- Remember where a spool was stored before it went on a printer, so a swapped-off spool can go back there.

ALTER TABLE filaments ADD COLUMN last_location_id TEXT REFERENCES locations(id) ON DELETE SET NULL;

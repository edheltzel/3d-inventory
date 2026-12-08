-- Remember where a spool was stored before it went on a printer, so a swapped-off spool can go back there.

ALTER TABLE filaments ADD COLUMN last_location_id TEXT REFERENCES locations(id) ON DELETE SET NULL;

-- A swap writes in one batch that starts with guard inserts. A guard row is inserted only when what the request read has changed, and the trigger then aborts the whole batch.
CREATE VIEW spool_write_guards AS SELECT NULL AS reason WHERE 0;

CREATE TRIGGER spool_write_guards_abort INSTEAD OF INSERT ON spool_write_guards
BEGIN
  SELECT RAISE(ABORT, 'spool_write_guard:stale') WHERE NEW.reason = 'stale';
  SELECT RAISE(ABORT, 'spool_write_guard:moved') WHERE NEW.reason = 'moved';
  SELECT RAISE(ABORT, 'spool_write_guard:crowded') WHERE NEW.reason = 'crowded';
  SELECT RAISE(ABORT, 'spool_write_guard') WHERE 1;
END;

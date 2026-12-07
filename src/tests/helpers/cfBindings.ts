import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { WorkerEnv } from '../../worker/env';

const MIGRATIONS_DIR = path.resolve(process.cwd(), 'migrations');
const MIGRATION_SQL = fs
  .readdirSync(MIGRATIONS_DIR)
  .filter((name) => name.endsWith('.sql'))
  .sort()
  .map((name) => fs.readFileSync(path.join(MIGRATIONS_DIR, name), 'utf8'))
  .join('\n');

type SqlParam = string | number | null | Uint8Array;

function createMockD1Statement(db: DatabaseSync, sql: string, boundParams: SqlParam[] = []) {
  const stmt = {
    _sql: sql,
    _params: boundParams,
    bind(...values: unknown[]) {
      const normalized = values.map((v) =>
        v === undefined ? null : (v as SqlParam)
      );
      return createMockD1Statement(db, sql, normalized);
    },
    async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
      const row = db.prepare(sql).get(...boundParams) as Record<string, unknown> | undefined;
      if (!row) return null;
      if (colName) return (row[colName] as T) ?? null;
      return row as T;
    },
    async run() {
      const info = db.prepare(sql).run(...boundParams);
      return {
        results: [],
        success: true,
        meta: {
          duration: 0,
          size_after: 0,
          rows_read: 0,
          rows_written: Number(info.changes ?? 0),
          last_row_id: Number(info.lastInsertRowid ?? 0),
          changed_db: Number(info.changes ?? 0) > 0,
          changes: Number(info.changes ?? 0),
        },
      };
    },
    async all<T = Record<string, unknown>>() {
      const results = db.prepare(sql).all(...boundParams) as T[];
      return {
        results,
        success: true,
        meta: {
          duration: 0,
          size_after: 0,
          rows_read: results.length,
          rows_written: 0,
          last_row_id: 0,
          changed_db: false,
          changes: 0,
        },
      };
    },
    async raw() {
      const rows = db.prepare(sql).all(...boundParams) as Record<string, unknown>[];
      return rows.map((r) => Object.values(r));
    },
  };
  return stmt;
}

export function createTestD1Database(): { db: D1Database; close: () => void; raw: DatabaseSync } {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON;');
  sqlite.exec(MIGRATION_SQL);

  const d1 = {
    prepare(query: string) {
      return createMockD1Statement(sqlite, query);
    },
    async batch(statements: Array<ReturnType<typeof createMockD1Statement>>) {
      sqlite.exec('BEGIN');
      try {
        const results = [];
        for (const s of statements) {
          results.push(await s.run());
        }
        sqlite.exec('COMMIT');
        return results;
      } catch (err) {
        sqlite.exec('ROLLBACK');
        throw err;
      }
    },
    async exec(query: string) {
      sqlite.exec(query);
      return { count: 1, duration: 0 };
    },
    withSession() {
      return d1;
    },
    async dump() {
      return new ArrayBuffer(0);
    },
  } as unknown as D1Database;

  return {
    db: d1,
    close: () => sqlite.close(),
      raw: sqlite,
  };
}

interface StoredR2Entry {
  bytes: Uint8Array;
  httpMetadata?: R2HTTPMetadata;
  httpEtag: string;
}

export function createTestR2Bucket(): {
  bucket: R2Bucket;
  keys: () => string[];
} {
  const objects = new Map<string, StoredR2Entry>();

  const bucket = {
    async put(
      key: string,
      value: ArrayBuffer | ArrayBufferView | string | ReadableStream | Blob | null,
      options?: R2PutOptions
    ) {
      let bytes: Uint8Array;
      if (value instanceof Uint8Array) {
        bytes = new Uint8Array(value);
      } else if (value instanceof ArrayBuffer) {
        bytes = new Uint8Array(value);
      } else if (ArrayBuffer.isView(value)) {
        bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
      } else if (typeof value === 'string') {
        bytes = new TextEncoder().encode(value);
      } else {
        bytes = new Uint8Array(0);
      }

      const hash = crypto.createHash('md5').update(bytes).digest('hex');
      const httpMetadata =
        options?.httpMetadata && !(options.httpMetadata instanceof Headers)
          ? options.httpMetadata
          : undefined;
      objects.set(key, {
        bytes,
        httpMetadata,
        httpEtag: `"${hash}"`,
      });
      return {
        key,
        size: bytes.byteLength,
        etag: hash,
        httpEtag: `"${hash}"`,
        httpMetadata: httpMetadata ?? {},
      } as unknown as R2Object;
    },

    async get(key: string) {
      const entry = objects.get(key);
      if (!entry) return null;
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(entry.bytes);
          controller.close();
        },
      });
      return {
        key,
        size: entry.bytes.byteLength,
        etag: entry.httpEtag.replace(/"/g, ''),
        httpEtag: entry.httpEtag,
        httpMetadata: entry.httpMetadata ?? {},
        body,
        writeHttpMetadata(headers: Headers) {
          if (entry.httpMetadata?.contentType) {
            headers.set('content-type', entry.httpMetadata.contentType);
          }
          if (entry.httpMetadata?.cacheControl) {
            headers.set('cache-control', entry.httpMetadata.cacheControl);
          }
        },
        async arrayBuffer() {
          return entry.bytes.buffer.slice(
            entry.bytes.byteOffset,
            entry.bytes.byteOffset + entry.bytes.byteLength
          );
        },
      } as unknown as R2ObjectBody;
    },

    async delete(keys: string | string[]) {
      const list = Array.isArray(keys) ? keys : [keys];
      for (const k of list) {
        objects.delete(k);
      }
    },
  } as unknown as R2Bucket;

  return {
    bucket,
    keys: () => Array.from(objects.keys()),
  };
}

export function createTestWorkerEnv(overrides: Partial<WorkerEnv> = {}): {
  env: WorkerEnv;
  r2Keys: () => string[];
  close: () => void;
} {
  const { db, close } = createTestD1Database();
  const { bucket, keys } = createTestR2Bucket();
  const env: WorkerEnv = {
    DB: db,
    PHOTOS: bucket,
    VISION_PROVIDER: 'auto',
    ACCESS_DEV_USER: 'dev@layerhouse.test',
    ...overrides,
  };
  return { env, r2Keys: keys, close };
}

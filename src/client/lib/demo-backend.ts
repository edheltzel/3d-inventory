import type { DemoState } from './demo-store';

export interface DemoBackend {
  loadState(): Promise<DemoState | null>;
  saveState(state: DemoState): Promise<void>;
  putPhoto(key: string, blob: Blob): Promise<void>;
  getPhoto(key: string): Promise<Blob | null>;
  deletePhoto(key: string): Promise<void>;
  replaceState(state: DemoState): Promise<void>;
}

const DB_NAME = 'layerhouse-demo';
const DB_VERSION = 1;
const STATE_STORE = 'state';
const PHOTO_STORE = 'photos';
const STATE_KEY = 'inventory';

function settle<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function done(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

export function indexedDbBackend(): DemoBackend {
  let opened: Promise<IDBDatabase> | null = null;
  const open = () =>
    (opened ??= new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STATE_STORE)) db.createObjectStore(STATE_STORE);
        if (!db.objectStoreNames.contains(PHOTO_STORE)) db.createObjectStore(PHOTO_STORE);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        opened = null;
        reject(request.error ?? new Error('This browser blocked local storage for the demo.'));
      };
    }));

  const write = async (stores: string[], work: (tx: IDBTransaction) => void) => {
    const tx = (await open()).transaction(stores, 'readwrite');
    work(tx);
    await done(tx);
  };

  return {
    async loadState() {
      const tx = (await open()).transaction(STATE_STORE, 'readonly');
      return ((await settle(tx.objectStore(STATE_STORE).get(STATE_KEY))) as DemoState | undefined) ?? null;
    },
    saveState: (state) => write([STATE_STORE], (tx) => tx.objectStore(STATE_STORE).put(state, STATE_KEY)),
    putPhoto: (key, blob) => write([PHOTO_STORE], (tx) => tx.objectStore(PHOTO_STORE).put(blob, key)),
    async getPhoto(key) {
      const tx = (await open()).transaction(PHOTO_STORE, 'readonly');
      return ((await settle(tx.objectStore(PHOTO_STORE).get(key))) as Blob | undefined) ?? null;
    },
    deletePhoto: (key) => write([PHOTO_STORE], (tx) => tx.objectStore(PHOTO_STORE).delete(key)),
    replaceState: (state) =>
      write([STATE_STORE, PHOTO_STORE], (tx) => {
        tx.objectStore(STATE_STORE).put(state, STATE_KEY);
        tx.objectStore(PHOTO_STORE).clear();
      }),
  };
}

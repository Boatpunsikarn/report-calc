// ============================================================
// storage/db.js — ตัวห่อ IndexedDB แบบบาง ๆ (เก็บข้อมูลไว้ในเครื่องผู้ใช้)
// IndexedDB เก็บรูปจำนวนมากได้ ต่างจาก localStorage ที่จุได้แค่ ~5MB
// ============================================================

const DB_NAME = 'report-calc';
const DB_VERSION = 1;
export const STORES = { sheets: 'sheets', images: 'images' };

let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORES.sheets)) db.createObjectStore(STORES.sheets, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(STORES.images)) db.createObjectStore(STORES.images); // key = imageId, value = Blob
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function promisify(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(store, mode, fn) {
  const db = await openDb();
  const t = db.transaction(store, mode);
  const result = await fn(t.objectStore(store));
  await new Promise((resolve, reject) => {
    t.oncomplete = resolve;
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
  return result;
}

export const db = {
  get: (store, key) => tx(store, 'readonly', (s) => promisify(s.get(key))),
  getAll: (store) => tx(store, 'readonly', (s) => promisify(s.getAll())),
  put: (store, value, key) => tx(store, 'readwrite', (s) => promisify(key === undefined ? s.put(value) : s.put(value, key))),
  delete: (store, key) => tx(store, 'readwrite', (s) => promisify(s.delete(key))),
  clear: (store) => tx(store, 'readwrite', (s) => promisify(s.clear())),
};

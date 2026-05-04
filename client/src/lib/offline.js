const DB_NAME = 'stalltrack';
const STORE_NAME = 'pending_sales';

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = (e) => {
      e.target.result.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
    };
    req.onsuccess = (e) => resolve(e.target.result);
    req.onerror = () => reject(req.error);
  });
}

export async function queueSale(payload) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const req = tx.objectStore(STORE_NAME).add({ ...payload, queued_at: Date.now() });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getPendingSales() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function removePendingSale(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const req = tx.objectStore(STORE_NAME).delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function getPendingCount() {
  const sales = await getPendingSales();
  return sales.length;
}

const BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

export async function apiFetch(path, options = {}) {
  const token = (await import('./supabase.js')).supabase.auth.getSession
    ? (await (await import('./supabase.js')).supabase.auth.getSession())?.data?.session?.access_token
    : null;

  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  return fetch(`${BASE_URL}${path}`, { ...options, headers });
}

export async function flushPendingSales() {
  const pending = await getPendingSales();
  if (pending.length === 0) return 0;

  let flushed = 0;
  for (const sale of pending) {
    const { id, queued_at, ...payload } = sale;
    try {
      const res = await apiFetch('/api/sales', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        await removePendingSale(id);
        flushed++;
      }
    } catch {
      break; // stop on first network failure
    }
  }
  return flushed;
}

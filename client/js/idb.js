// Persistencia local con IndexedDB para resiliencia offline-first (ADR-10 / INV-05).
// Almacena: configuración del instrumento (descarga preventiva), estado del intento,
// borradores del Paso 1A, y la cola de sincronización idempotente.
const DB_NAME = 'sed-offline';
const VERSION = 1;
let dbp;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('intent')) db.createObjectStore('intent', { keyPath: 'key' });
      if (!db.objectStoreNames.contains('drafts')) db.createObjectStore('drafts', { keyPath: 'key' });
      if (!db.objectStoreNames.contains('queue')) db.createObjectStore('queue', { keyPath: 'sync_event_id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    const result = fn(s);
    t.oncomplete = () => resolve(result?.result ?? result);
    t.onerror = () => reject(t.error);
  });
}

export const idb = {
  // Estado del intento (para rehidratación exacta)
  saveIntent: (data) => tx('intent', 'readwrite', (s) => s.put({ key: 'current', ...data })),
  loadIntent: () => tx('intent', 'readonly', (s) => s.get('current')).then(r => r || null),
  clearIntent: () => tx('intent', 'readwrite', (s) => s.delete('current')),

  // Borrador del Paso 1A por reactivo (RN-MT-05)
  saveDraft: (itemId, payload) => tx('drafts', 'readwrite', (s) => s.put({ key: itemId, ...payload })),
  loadDraft: (itemId) => tx('drafts', 'readonly', (s) => s.get(itemId)).then(r => r || null),
  clearDrafts: () => tx('drafts', 'readwrite', (s) => s.clear()),

  // Cola de sincronización idempotente (RN-SY-01/03)
  enqueue: (evt) => tx('queue', 'readwrite', (s) => s.put(evt)),
  dequeue: (id) => tx('queue', 'readwrite', (s) => s.delete(id)),
  listQueue: () => tx('queue', 'readonly', (s) => {
    return new Promise((resolve) => {
      const out = []; const c = s.openCursor();
      c.onsuccess = () => { const cur = c.result; if (cur) { out.push(cur.value); cur.continue(); } else resolve(out); };
    });
  }),
  async resetAll() { await this.clearIntent(); await this.clearDrafts(); await tx('queue', 'readwrite', (s) => s.clear()); },
};

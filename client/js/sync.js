// BackgroundSyncManager — drena la cola idempotente con backoff exponencial (RN-SY-04).
// Maneja los estados ortogonales NETWORK_ONLINE/OFFLINE y SYNC_IDLE/PENDING/ERROR (E5 §11.3, §18.4).
import { idb } from './idb.js';
import { api } from './api.js';

let listeners = [];
let backoff = 1000;
let draining = false;
let intentId = null;

export const sync = {
  state: { network: navigator.onLine ? 'ONLINE' : 'OFFLINE', sync: 'IDLE', pending: 0 },

  init(currentIntentId, onChange) {
    intentId = currentIntentId;
    if (onChange) listeners.push(onChange);
    window.addEventListener('online', () => { this._set({ network: 'ONLINE' }); this.drain(); });
    window.addEventListener('offline', () => this._set({ network: 'OFFLINE' }));
    this.refreshPending();
  },

  setIntent(id) { intentId = id; },

  _set(patch) {
    Object.assign(this.state, patch);
    listeners.forEach((fn) => fn(this.state));
  },

  async refreshPending() {
    const q = await idb.listQueue();
    this._set({ pending: q.length, sync: q.length ? 'PENDING' : 'IDLE' });
    return q.length;
  },

  // Encola una entrega del flujo de tres pasos y trata de enviarla de inmediato.
  async submit(payload) {
    await idb.enqueue({ ...payload, _enqueued_at: Date.now() });
    await this.refreshPending();
    this.drain();
  },

  async drain() {
    if (draining || this.state.network === 'OFFLINE' || !intentId) return;
    draining = true;
    try {
      const queue = await idb.listQueue();
      for (const evt of queue) {
        try {
          await api.post(`/api/intents/${intentId}/submit`, evt);
          await idb.dequeue(evt.sync_event_id); // confirmado o idempotente
          backoff = 1000;
        } catch (e) {
          // Error recuperable → backoff exponencial con jitter; se reintenta luego.
          this._set({ sync: 'ERROR' });
          const jitter = Math.random() * 400;
          setTimeout(() => this.drain(), backoff + jitter);
          backoff = Math.min(backoff * 2, 30000);
          draining = false;
          await this.refreshPending();
          return;
        }
      }
    } finally {
      draining = false;
    }
    await this.refreshPending();
  },
};

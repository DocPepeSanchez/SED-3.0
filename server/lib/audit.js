// Bitácora inmutable append-only con cadena de hashes (INV-06, RN-AU-01/02/05).
// Cada entrada incorpora SHA-256(prev_hash + payload). La verificación de la cadena
// detecta manipulación retrospectiva.
import { getDb } from '../db/connection.js';
import { sha256, nowMs } from './crypto-util.js';

const GENESIS = '0'.repeat(64);

export function appendAudit({ actorId = null, eventType, detail = null, ip = null }) {
  const db = getDb();
  const last = db.prepare('SELECT hash FROM audit_logs ORDER BY id DESC LIMIT 1').get();
  const prevHash = last ? last.hash : GENESIS;
  const createdAt = nowMs();
  const detailStr = detail == null ? null : (typeof detail === 'string' ? detail : JSON.stringify(detail));
  const payload = JSON.stringify({ actorId, eventType, detail: detailStr, ip, createdAt });
  const hash = sha256(prevHash + payload);
  db.prepare(
    `INSERT INTO audit_logs (actor_id, event_type, detail, ip, prev_hash, hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(actorId, eventType, detailStr, ip, prevHash, hash, createdAt);
  return hash;
}

// Verificación periódica de la cadena (RN-AU-05).
export function verifyAuditChain() {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM audit_logs ORDER BY id ASC').all();
  let prev = GENESIS;
  for (const r of rows) {
    if (r.prev_hash !== prev) return { ok: false, brokenAt: r.id, reason: 'prev_hash_mismatch' };
    const payload = JSON.stringify({
      actorId: r.actor_id, eventType: r.event_type, detail: r.detail, ip: r.ip, createdAt: r.created_at,
    });
    const expected = sha256(r.prev_hash + payload);
    if (expected !== r.hash) return { ok: false, brokenAt: r.id, reason: 'hash_mismatch' };
    prev = r.hash;
  }
  return { ok: true, entries: rows.length };
}

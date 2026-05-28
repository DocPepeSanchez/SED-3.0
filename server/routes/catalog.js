// Catálogo de referencia para la UI (bancos, reactivos, RBAC, FSM, marca).
import { getDb } from '../db/connection.js';
import { sendJson } from '../lib/http.js';
import { roleMatrix } from '../domain/rbac.js';
import { STATES, TERMINAL, INVARIANTS } from '../domain/fsm.js';
import { BRAND } from '../config.js';

export const listBanks = async ({ res }) => {
  const db = getDb();
  const banks = db.prepare('SELECT * FROM banks').all().map(b => ({
    ...b,
    item_count: db.prepare('SELECT COUNT(*) AS n FROM items WHERE bank_id=? AND status=\'ACTIVE\'').get(b.id).n,
  }));
  return sendJson(res, 200, { banks });
};

// GET /api/catalog/items?bank_id=
export const listItems = async ({ res, query }) => {
  const db = getDb();
  const bankId = query.get('bank_id');
  const where = bankId ? `WHERE bank_id = ? AND status='ACTIVE'` : `WHERE status='ACTIVE'`;
  const args = bankId ? [bankId] : [];
  const items = db.prepare(`SELECT id, bank_id, stem, facione_skill, ak_process_level, ak_knowledge_type, curriculum_alignment FROM items ${where} ORDER BY created_at`).all(...args);
  return sendJson(res, 200, { items });
};

// GET /api/catalog/rbac — matriz de roles y permisos (E5 §10).
export const rbac = async ({ res }) => sendJson(res, 200, roleMatrix());

// GET /api/catalog/fsm — estados, terminales e invariantes (E5 §11).
export const fsm = async ({ res }) => sendJson(res, 200, {
  states: STATES, terminal: [...TERMINAL], invariants: INVARIANTS,
});

// GET /api/catalog/brand — paleta y marca institucional.
export const brand = async ({ res }) => sendJson(res, 200, BRAND);

// GET /api/catalog/my-instrument — instrumento asignado al estudiante autenticado vía su token.
export const myInstrument = async ({ res, user }) => {
  const db = getDb();
  const tok = db.prepare(
    `SELECT instrument_id FROM access_tokens WHERE user_id = ? ORDER BY created_at DESC LIMIT 1`
  ).get(user.id);
  if (!tok) return sendJson(res, 200, { instrument: null });
  const inst = db.prepare('SELECT id, title, description, time_limit_min, status, window_start, window_end FROM instruments WHERE id=?').get(tok.instrument_id);
  return sendJson(res, 200, { instrument: inst });
};

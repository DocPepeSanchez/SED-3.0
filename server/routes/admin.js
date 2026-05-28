// Rutas administrativas (ROLE_PILOT_ADMIN) — E5 §13.6, §9.3.2.
import { getDb } from '../db/connection.js';
import { uuid, nowIso, readableToken } from '../lib/crypto-util.js';
import { sendJson, sendError, readBody, clientIp } from '../lib/http.js';
import { appendAudit } from '../lib/audit.js';
import { config } from '../config.js';

// GET /api/admin/instruments
export const listInstruments = async ({ res }) => {
  const db = getDb();
  const rows = db.prepare(
    `SELECT i.*, b.name AS bank_name,
            (SELECT COUNT(*) FROM instrument_items ii WHERE ii.instrument_id = i.id) AS item_count,
            (SELECT COUNT(*) FROM intents t WHERE t.instrument_id = i.id) AS intent_count
       FROM instruments i JOIN banks b ON b.id = i.bank_id ORDER BY i.created_at DESC`
  ).all();
  return sendJson(res, 200, { instruments: rows });
};

// POST /api/admin/instruments — crear instrumento (ensamblado fijo) con ventana.
export const createInstrument = async ({ req, res, user }) => {
  let body; try { body = await readBody(req); } catch { return sendError(res, 400, 'BAD_REQUEST', 'Cuerpo inválido.'); }
  const { title, bank_id, time_limit_min, window_start, window_end, item_ids, cohort, description } = body;
  if (!title || !bank_id || !Array.isArray(item_ids) || item_ids.length === 0) {
    return sendError(res, 400, 'INVALID_INSTRUMENT', 'Título, banco y al menos un reactivo son obligatorios.');
  }
  const db = getDb();
  // RN-BA-04 / RN-BB-04: no mezclar bancos en un mismo instrumento.
  const mixed = db.prepare(
    `SELECT COUNT(*) AS n FROM items WHERE id IN (${item_ids.map(() => '?').join(',')}) AND bank_id <> ?`
  ).get(...item_ids, bank_id);
  if (mixed.n > 0) return sendError(res, 400, 'BANK_MIX', 'No se permite mezclar reactivos de bancos distintos (RN-BA-04/RN-BB-04).');

  const id = uuid();
  db.exec('BEGIN');
  try {
    db.prepare(
      `INSERT INTO instruments (id, bank_id, title, description, time_limit_min, allow_manual_close, window_start, window_end, status, cohort, created_at, created_by)
       VALUES (?,?,?,?,?,1,?,?, 'ACTIVE', ?, ?, ?)`
    ).run(id, bank_id, title, description || null, time_limit_min || 60, window_start || null, window_end || null, cohort || null, nowIso(), user.id);
    item_ids.forEach((itemId, idx) => {
      db.prepare('INSERT INTO instrument_items (instrument_id, item_id, ordinal) VALUES (?,?,?)').run(id, itemId, idx);
    });
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    return sendError(res, 500, 'CREATE_FAILED', 'No se pudo crear el instrumento.');
  }
  appendAudit({ actorId: user.id, eventType: 'INSTRUMENT_CREATED', detail: { instrument_id: id, items: item_ids.length }, ip: clientIp(req) });
  return sendJson(res, 201, { id });
};

// POST /api/admin/tokens — generar tokens prefirmados de un solo uso para estudiantes.
export const generateTokens = async ({ req, res, user }) => {
  let body; try { body = await readBody(req); } catch { return sendError(res, 400, 'BAD_REQUEST', 'Cuerpo inválido.'); }
  const { instrumentId, count, cohort } = body;
  const n = Math.min(Math.max(parseInt(count, 10) || 0, 1), 500);
  const db = getDb();
  const inst = db.prepare('SELECT id FROM instruments WHERE id = ?').get(instrumentId);
  if (!inst) return sendError(res, 404, 'INSTRUMENT_NOT_FOUND', 'Instrumento no encontrado.');

  const existing = db.prepare(`SELECT COUNT(*) AS n FROM users WHERE role_id='ROLE_STUDENT'`).get().n;
  if (existing + n > 500) return sendError(res, 409, 'POC_LIMIT', 'El POC admite hasta 500 estudiantes registrados (alcance Etapa 1).');

  const created = [];
  const expires = new Date(Date.now() + config.studentTokenTtlSec * 1000).toISOString();
  db.exec('BEGIN');
  try {
    for (let i = 0; i < n; i++) {
      const userId = uuid();
      const label = `Estudiante ${String(existing + i + 1).padStart(3, '0')}`;
      db.prepare(`INSERT INTO users (id, role_id, display_label, cohort, status, created_at) VALUES (?, 'ROLE_STUDENT', ?, ?, 'ACTIVE', ?)`)
        .run(userId, label, cohort || null, nowIso());
      // Consentimiento de tutor requerido (Salvaguarda 3) — se registra como pendiente.
      db.prepare('INSERT INTO consents (id, user_id, signed, created_at) VALUES (?,?,0,?)').run(uuid(), userId, nowIso());
      let token; let tries = 0;
      do { token = readableToken(); tries++; } while (db.prepare('SELECT 1 FROM access_tokens WHERE token=?').get(token) && tries < 5);
      db.prepare('INSERT INTO access_tokens (token, user_id, instrument_id, expires_at, created_at, created_by) VALUES (?,?,?,?,?,?)')
        .run(token, userId, instrumentId, expires, nowIso(), user.id);
      created.push({ token, label });
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    return sendError(res, 500, 'TOKEN_GEN_FAILED', 'No se pudieron generar tokens.');
  }
  appendAudit({ actorId: user.id, eventType: 'TOKENS_GENERATED', detail: { instrument_id: instrumentId, count: n }, ip: clientIp(req) });
  return sendJson(res, 201, { tokens: created });
};

// GET /api/admin/progress?instrumentId= — monitoreo agregado (sin respuestas individuales, §10.3).
export const progress = async ({ req, res, query }) => {
  const db = getDb();
  const instrumentId = query.get('instrumentId');
  const where = instrumentId ? 'WHERE instrument_id = ?' : '';
  const args = instrumentId ? [instrumentId] : [];
  const states = db.prepare(`SELECT state, COUNT(*) AS n FROM intents ${where} GROUP BY state`).all(...args);
  const totalStudents = db.prepare(`SELECT COUNT(*) AS n FROM users WHERE role_id='ROLE_STUDENT'`).get().n;
  const byState = Object.fromEntries(states.map(s => [s.state, s.n]));
  const started = states.reduce((a, s) => a + s.n, 0);
  return sendJson(res, 200, { totalStudents, started, byState });
};

// POST /api/admin/instruments/:id/close — cierre de ventana (Flujo 6).
export const closeWindow = async ({ req, res, user, params }) => {
  const db = getDb();
  const inst = db.prepare('SELECT * FROM instruments WHERE id = ?').get(params.id);
  if (!inst) return sendError(res, 404, 'INSTRUMENT_NOT_FOUND', 'Instrumento no encontrado.');
  const active = db.prepare(
    `SELECT id FROM intents WHERE instrument_id = ? AND state NOT IN ('EXAM_FINALIZED','EXAM_EXPIRED','EXAM_ABANDONED')`
  ).all(params.id);
  db.exec('BEGIN');
  try {
    for (const it of active) {
      db.prepare(`UPDATE intents SET state='EXAM_EXPIRED', finalized_at=?, terminal_reason='window_closed' WHERE id=?`)
        .run(nowIso(), it.id);
    }
    db.prepare(`UPDATE instruments SET status='CLOSED' WHERE id=?`).run(params.id);
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); return sendError(res, 500, 'CLOSE_FAILED', 'No se pudo cerrar la ventana.'); }

  const stats = {
    iniciados: db.prepare('SELECT COUNT(*) AS n FROM intents WHERE instrument_id=?').get(params.id).n,
    finalizados: db.prepare(`SELECT COUNT(*) AS n FROM intents WHERE instrument_id=? AND state='EXAM_FINALIZED'`).get(params.id).n,
    expirados: db.prepare(`SELECT COUNT(*) AS n FROM intents WHERE instrument_id=? AND state='EXAM_EXPIRED'`).get(params.id).n,
    abandonados: db.prepare(`SELECT COUNT(*) AS n FROM intents WHERE instrument_id=? AND state='EXAM_ABANDONED'`).get(params.id).n,
  };
  appendAudit({ actorId: user.id, eventType: 'WINDOW_CLOSED', detail: { instrument_id: params.id, ...stats }, ip: clientIp(req) });
  return sendJson(res, 200, { ok: true, stats });
};

// POST /api/admin/authorizations — Oficial de Datos NNA autoriza exportación (RN-EX-01).
// En POC el ROLE_PILOT_ADMIN registra la autorización formal recibida.
export const createAuthorization = async ({ req, res, user }) => {
  let body; try { body = await readBody(req); } catch { return sendError(res, 400, 'BAD_REQUEST', 'Cuerpo inválido.'); }
  const { instrumentId, justification } = body;
  const db = getDb();
  const id = uuid();
  db.prepare('INSERT INTO export_authorizations (id, instrument_id, authorized_by, justification, active, created_at) VALUES (?,?,?,?,1,?)')
    .run(id, instrumentId || null, user.id, justification || 'Autorización formal Oficial de Datos NNA', nowIso());
  appendAudit({ actorId: user.id, eventType: 'EXPORT_AUTHORIZED', detail: { instrument_id: instrumentId }, ip: clientIp(req) });
  return sendJson(res, 201, { id });
};

// GET /api/admin/students — listado no identificador.
export const listStudents = async ({ res }) => {
  const db = getDb();
  const rows = db.prepare(
    `SELECT u.id, u.display_label, u.cohort,
            (SELECT state FROM intents t WHERE t.user_id = u.id ORDER BY created_at DESC LIMIT 1) AS last_state,
            (SELECT signed FROM consents c WHERE c.user_id = u.id LIMIT 1) AS consent_signed
       FROM users u WHERE u.role_id='ROLE_STUDENT' AND u.status='ACTIVE' ORDER BY u.display_label`
  ).all();
  return sendJson(res, 200, { students: rows });
};

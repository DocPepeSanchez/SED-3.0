// Flujo del intento de evaluación (E5 §11, §13, §15).
import { getDb } from '../db/connection.js';
import { uuid, nowIso, nowMs } from '../lib/crypto-util.js';
import { sendJson, sendError, readBody, clientIp } from '../lib/http.js';
import { appendAudit } from '../lib/audit.js';
import { shuffleSeeded } from '../lib/rng.js';
import { canTransition, isTerminal } from '../domain/fsm.js';
import { scoreIntent } from '../domain/scoring.js';

// Construye la configuración completa del instrumento para descarga preventiva offline.
// NO expone respuestas correctas ni aptitud de estrategias (anti-trampa; scoring server-side).
function buildInstrumentConfig(db, instrumentId, intentId) {
  const inst = db.prepare('SELECT * FROM instruments WHERE id = ?').get(instrumentId);
  if (!inst) return null;
  const rows = db.prepare(
    `SELECT i.* FROM instrument_items ii JOIN items i ON i.id = ii.item_id
      WHERE ii.instrument_id = ? ORDER BY ii.ordinal ASC`
  ).all(instrumentId);

  const items = rows.map((it, idx) => {
    const options = db.prepare('SELECT id, label FROM item_options WHERE item_id = ? ORDER BY ordinal').all(it.id);
    const strategies = db.prepare('SELECT id, label FROM item_strategies WHERE item_id = ? ORDER BY ordinal').all(it.id);
    // Aleatorización Fisher-Yates seedada por intent_id+item_id (RN-MT-03 / E5 §15.2).
    const shuffledOptions = shuffleSeeded(options, `${intentId}:${it.id}:opt`);
    return {
      ordinal: idx,
      id: it.id,
      stem: it.stem,
      context: it.context,
      step_a_max_chars: it.step_a_max_chars,
      cognitive: { facione: it.facione_skill, ak_level: it.ak_process_level, ak_type: it.ak_knowledge_type },
      curriculum: it.curriculum_alignment,
      options: shuffledOptions,   // sin is_correct
      strategies,                 // sin procedurally_apt
    };
  });

  return {
    instrument: {
      id: inst.id, title: inst.title, description: inst.description,
      time_limit_min: inst.time_limit_min, allow_manual_close: !!inst.allow_manual_close,
      bank_id: inst.bank_id, window_start: inst.window_start, window_end: inst.window_end,
    },
    items,
  };
}

function intentView(db, intent) {
  const counts = db.prepare('SELECT COUNT(*) AS n FROM responses_step_c WHERE intent_id = ?').get(intent.id);
  const total = db.prepare('SELECT COUNT(*) AS n FROM instrument_items WHERE instrument_id = ?').get(intent.instrument_id);
  return {
    id: intent.id, state: intent.state, current_ordinal: intent.current_ordinal,
    started_at: intent.started_at, deadline_at: intent.deadline_at,
    completed_items: counts.n, total_items: total.n,
  };
}

// Algoritmo de elegibilidad (E5 §15.1) + inicialización/reanudación (Flujo 2 / 5).
export const initIntent = async ({ req, res, user }) => {
  let body; try { body = await readBody(req); } catch { return sendError(res, 400, 'BAD_REQUEST', 'Cuerpo inválido.'); }
  const instrumentId = body.instrumentId;
  const db = getDb();
  const now = new Date();

  const inst = db.prepare('SELECT * FROM instruments WHERE id = ?').get(instrumentId);
  if (!inst) return sendError(res, 404, 'INSTRUMENT_NOT_FOUND', 'Instrumento no encontrado.');
  if (inst.status !== 'ACTIVE') return sendError(res, 409, 'INSTRUMENT_NOT_ACTIVE', 'El instrumento no está activo.');

  // ABAC: ventana de aplicación activa (E5 §10.4).
  if (inst.window_start && new Date(inst.window_start) > now) return sendError(res, 403, 'WINDOW_NOT_OPEN', 'La ventana de aplicación aún no abre.');
  if (inst.window_end && new Date(inst.window_end) < now) return sendError(res, 403, 'WINDOW_CLOSED', 'La ventana de aplicación ha cerrado.');

  let intent = db.prepare('SELECT * FROM intents WHERE user_id = ? AND instrument_id = ?').get(user.id, instrumentId);
  if (intent && isTerminal(intent.state)) {
    return sendError(res, 409, 'ATTEMPT_CLOSED', 'Ya existe un intento finalizado para este instrumento (no se permite reintento).');
  }
  let resumed = false;
  if (intent) {
    resumed = true;
    appendAudit({ actorId: user.id, eventType: 'INTENT_RESUMED', detail: { intent_id: intent.id }, ip: clientIp(req) });
  } else {
    const id = uuid();
    db.prepare(
      `INSERT INTO intents (id, user_id, instrument_id, state, current_ordinal, created_at)
       VALUES (?, ?, ?, 'EXAM_INITIALIZED', 0, ?)`
    ).run(id, user.id, instrumentId, nowIso());
    intent = db.prepare('SELECT * FROM intents WHERE id = ?').get(id);
    db.prepare('INSERT INTO session_events (id, intent_id, event_type, payload, created_at) VALUES (?,?,?,?,?)')
      .run(uuid(), id, 'INTENT_INITIALIZED', null, nowMs());
    appendAudit({ actorId: user.id, eventType: 'INTENT_INITIALIZED', detail: { intent_id: id, instrument_id: instrumentId }, ip: clientIp(req) });
  }

  const config = buildInstrumentConfig(db, instrumentId, intent.id);
  return sendJson(res, 200, { intent: intentView(db, intent), config, resumed });
};

// POST /api/intents/:id/start — arranca el cronómetro (RN-MT-09): EXAM_INITIALIZED → ITEM_LOADED.
export const startIntent = async ({ req, res, user, params }) => {
  const db = getDb();
  const intent = db.prepare('SELECT * FROM intents WHERE id = ?').get(params.id);
  if (!intent || intent.user_id !== user.id) return sendError(res, 404, 'INTENT_NOT_FOUND', 'Intento no encontrado.');
  if (intent.state === 'EXAM_INITIALIZED') {
    if (!canTransition(intent.state, 'ITEM_LOADED')) return sendError(res, 409, 'BAD_TRANSITION', 'Transición no permitida.');
    const inst = db.prepare('SELECT time_limit_min FROM instruments WHERE id = ?').get(intent.instrument_id);
    const startedAt = nowIso();
    const deadline = new Date(Date.now() + inst.time_limit_min * 60000).toISOString();
    db.prepare('UPDATE intents SET state=?, started_at=?, deadline_at=? WHERE id=?')
      .run('ITEM_LOADED', startedAt, deadline, intent.id);
    appendAudit({ actorId: user.id, eventType: 'INTENT_STARTED', detail: { intent_id: intent.id }, ip: clientIp(req) });
  }
  const fresh = db.prepare('SELECT * FROM intents WHERE id = ?').get(intent.id);
  return sendJson(res, 200, { intent: intentView(db, fresh) });
};

// POST /api/intents/:id/submit — commit transaccional ACID de los tres pasos (E5 §8.4.4 / §13.3.4).
export const submitItem = async ({ req, res, user, params }) => {
  let body; try { body = await readBody(req); } catch { return sendError(res, 400, 'BAD_REQUEST', 'Cuerpo inválido.'); }
  const db = getDb();
  const intent = db.prepare('SELECT * FROM intents WHERE id = ?').get(params.id);
  if (!intent || intent.user_id !== user.id) return sendError(res, 404, 'INTENT_NOT_FOUND', 'Intento no encontrado.');
  if (isTerminal(intent.state)) return sendError(res, 409, 'INTENT_TERMINAL', 'El intento está cerrado.');

  // ABAC: respetar deadline (transición a EXAM_EXPIRED si venció).
  if (intent.deadline_at && new Date(intent.deadline_at) < new Date()) {
    db.prepare('UPDATE intents SET state=?, finalized_at=?, terminal_reason=? WHERE id=?')
      .run('EXAM_EXPIRED', nowIso(), 'deadline', intent.id);
    appendAudit({ actorId: user.id, eventType: 'INTENT_EXPIRED', detail: { intent_id: intent.id }, ip: clientIp(req) });
    return sendError(res, 409, 'EXAM_EXPIRED', 'El tiempo de la ventana se ha agotado.');
  }

  const { item_id, sync_event_id, stepA, stepB, stepC } = body;
  if (!item_id || !sync_event_id || !stepA || !stepB || !stepC) {
    return sendError(res, 400, 'INCOMPLETE_SUBMISSION', 'Faltan datos de los tres pasos.');
  }

  // INV-04 Idempotencia: si el sync_event_id ya se procesó, confirmar sin reprocesar (RN-SY-02).
  const dup = db.prepare('SELECT 1 FROM sync_queue WHERE sync_event_id = ?').get(sync_event_id);
  if (dup) {
    return sendJson(res, 200, { ok: true, idempotent: true, intent: intentView(db, intent) });
  }

  // Validar coherencia: el reactivo pertenece al instrumento.
  const link = db.prepare('SELECT ordinal FROM instrument_items WHERE instrument_id = ? AND item_id = ?')
    .get(intent.instrument_id, item_id);
  if (!link) return sendError(res, 400, 'ITEM_NOT_IN_INSTRUMENT', 'El reactivo no pertenece al instrumento.');

  // Validar respuesta 1A no vacía (E5 §15.5).
  const text = (stepA.text || '').trim();
  if (!text) return sendError(res, 400, 'EMPTY_STEP_A', 'La respuesta del Paso 1A no puede estar vacía.');

  // Calificación determinista 1B (RN-SC-01 / §15.3).
  const opt = db.prepare('SELECT id, is_correct FROM item_options WHERE id = ? AND item_id = ?')
    .get(stepB.selected_option_id, item_id);
  if (!opt) return sendError(res, 400, 'INVALID_OPTION', 'Opción del Paso 1B inválida.');
  const isCorrect = opt.is_correct ? 1 : 0;

  // Calificación 1C (RN-SC-02 / §15.4).
  const strat = db.prepare('SELECT id, procedurally_apt, pintrich_component FROM item_strategies WHERE id = ? AND item_id = ?')
    .get(stepC.selected_strategy_id, item_id);
  if (!strat) return sendError(res, 400, 'INVALID_STRATEGY', 'Estrategia del Paso 1C inválida.');
  const procApt = strat.procedurally_apt ? 1 : 0;

  const ts = nowIso();
  // Transacción ACID (INV-02 / INV-03). node:sqlite es síncrono → BEGIN/COMMIT/ROLLBACK.
  try {
    db.exec('BEGIN');
    db.prepare(
      `INSERT INTO responses_step_a (id, intent_id, item_id, response_text, char_count, edits_count, time_seconds, pauses_count, status, created_at)
       VALUES (?,?,?,?,?,?,?,?, 'PENDING_REVIEW', ?)`
    ).run(uuid(), intent.id, item_id, text, text.length, stepA.edits_count || 0, stepA.time_seconds || 0, stepA.pauses_count || 0, ts);

    db.prepare(
      `INSERT INTO responses_step_b (id, intent_id, item_id, selected_option_id, is_correct, time_seconds, created_at)
       VALUES (?,?,?,?,?,?,?)`
    ).run(uuid(), intent.id, item_id, opt.id, isCorrect, stepB.time_seconds || 0, ts);

    db.prepare(
      `INSERT INTO responses_step_c (id, intent_id, item_id, selected_strategy_id, procedure_apt, pintrich_component, justification_text, time_seconds, created_at)
       VALUES (?,?,?,?,?,?,?,?,?)`
    ).run(uuid(), intent.id, item_id, strat.id, procApt, strat.pintrich_component,
      (stepC.justification_text || '').slice(0, 200), stepC.time_seconds || 0, ts);

    db.prepare('INSERT INTO session_events (id, intent_id, event_type, payload, created_at) VALUES (?,?,?,?,?)')
      .run(uuid(), intent.id, 'ITEM_COMPLETED', JSON.stringify({ item_id, ordinal: link.ordinal }), nowMs());

    db.prepare('INSERT INTO sync_queue (sync_event_id, intent_id, event_type, processed_at) VALUES (?,?,?,?)')
      .run(sync_event_id, intent.id, 'ITEM_COMPLETED', nowMs());

    db.prepare('UPDATE intents SET state=?, current_ordinal=? WHERE id=?')
      .run('ITEM_COMPLETED', link.ordinal + 1, intent.id);

    db.exec('COMMIT');
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch {}
    if (String(e.message).includes('UNIQUE')) {
      return sendError(res, 409, 'ALREADY_ANSWERED', 'Este reactivo ya fue respondido (INV-01 no regresión).');
    }
    return sendError(res, 500, 'COMMIT_FAILED', 'No se pudo persistir el reactivo (rollback aplicado).');
  }

  appendAudit({ actorId: user.id, eventType: 'STEP_SUBMITTED', detail: { intent_id: intent.id, item_id, is_correct: isCorrect }, ip: clientIp(req) });
  const fresh = db.prepare('SELECT * FROM intents WHERE id = ?').get(intent.id);
  return sendJson(res, 200, { ok: true, intent: intentView(db, fresh) });
};

// POST /api/intents/:id/finalize — EXAM_FINALIZED + scoring asíncrono (simulado inline).
export const finalizeIntent = async ({ req, res, user, params }) => {
  const db = getDb();
  const intent = db.prepare('SELECT * FROM intents WHERE id = ?').get(params.id);
  if (!intent || intent.user_id !== user.id) return sendError(res, 404, 'INTENT_NOT_FOUND', 'Intento no encontrado.');
  if (isTerminal(intent.state)) return sendJson(res, 200, { ok: true, intent: intentView(db, intent) });

  db.prepare('UPDATE intents SET state=?, finalized_at=? WHERE id=?').run('EXAM_FINALIZED', nowIso(), intent.id);
  db.prepare('INSERT INTO session_events (id, intent_id, event_type, payload, created_at) VALUES (?,?,?,?,?)')
    .run(uuid(), intent.id, 'INTENT_FINALIZED', null, nowMs());
  appendAudit({ actorId: user.id, eventType: 'INTENT_FINALIZED', detail: { intent_id: intent.id }, ip: clientIp(req) });

  // ScoringWorker (E5 §15.6) — en POC se ejecuta inline tras finalizar.
  scoreIntent(intent.id);

  const fresh = db.prepare('SELECT * FROM intents WHERE id = ?').get(intent.id);
  return sendJson(res, 200, { ok: true, intent: intentView(db, fresh),
    message: 'Intento finalizado. Conforme a la Salvaguarda 1 (RN-SC-07), no se muestran puntuaciones individuales durante el POC.' });
};

// Reportería diagnóstica y exportación (E5 §16, §17).
import { getDb } from '../db/connection.js';
import { sendJson, sendError, clientIp } from '../lib/http.js';
import { appendAudit, verifyAuditChain } from '../lib/audit.js';
import { sha256, nowIso } from '../lib/crypto-util.js';

// R-1 · Reporte operativo de ventana.
export const reportWindow = async ({ res, query }) => {
  const db = getDb();
  const instrumentId = query.get('instrumentId');
  const where = instrumentId ? 'WHERE instrument_id = ?' : '';
  const args = instrumentId ? [instrumentId] : [];
  const total = db.prepare(`SELECT COUNT(*) AS n FROM intents ${where}`).get(...args).n;
  const f = (st) => db.prepare(`SELECT COUNT(*) AS n FROM intents ${where ? where + ' AND' : 'WHERE'} state=?`).get(...args, st).n;
  const finalized = f('EXAM_FINALIZED'), expired = f('EXAM_EXPIRED'), abandoned = f('EXAM_ABANDONED');
  return sendJson(res, 200, {
    report: 'R-1', title: 'Reporte operativo de ventana',
    iniciados: total, finalizados: finalized, expirados: expired, abandonados: abandoned,
    tasa_completitud: total ? Math.round((finalized / total) * 1000) / 10 : 0,
  });
};

// R-3 · Reporte de cobertura cognitiva agregada (sin identificadores individuales).
export const reportCoverage = async ({ res, query }) => {
  const db = getDb();
  const instrumentId = query.get('instrumentId');
  const join = instrumentId
    ? `JOIN intents t ON t.id = rb.intent_id AND t.instrument_id = ?`
    : `JOIN intents t ON t.id = rb.intent_id`;
  const args = instrumentId ? [instrumentId] : [];
  const rows = db.prepare(
    `SELECT i.facione_skill, i.ak_process_level, i.curriculum_alignment, rb.is_correct,
            (SELECT procedure_apt FROM responses_step_c rc WHERE rc.intent_id=rb.intent_id AND rc.item_id=rb.item_id) AS apt
       FROM responses_step_b rb ${join} JOIN items i ON i.id = rb.item_id`
  ).all(...args);

  const agg = (keyFn) => {
    const m = {};
    for (const r of rows) {
      const k = keyFn(r); if (k == null) continue;
      if (!m[k]) m[k] = { total: 0, correct: 0, apt: 0 };
      m[k].total++; if (r.is_correct) m[k].correct++; if (r.apt) m[k].apt++;
    }
    return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, {
      total: v.total,
      acierto_1b: v.total ? Math.round((v.correct / v.total) * 1000) / 10 : 0,
      aptitud_1c: v.total ? Math.round((v.apt / v.total) * 1000) / 10 : 0,
    }]));
  };

  return sendJson(res, 200, {
    report: 'R-3', title: 'Cobertura cognitiva agregada',
    nota: 'Inferencia agregada (más robusta que la individual, E5 §16.3). Sin identificadores individuales.',
    por_facione: agg(r => r.facione_skill),
    por_nivel_ak: agg(r => `nivel_${r.ak_process_level}`),
    por_dimension_curricular: agg(r => r.curriculum_alignment),
    muestras: rows.length,
  });
};

// R-2 · Reporte funcional del POC (criterios EX-01..EX-10).
export const reportSuccess = async ({ res }) => {
  const chain = verifyAuditChain();
  const criteria = [
    { id: 'EX-01', criterio: 'Coherencia transaccional del flujo de tres pasos', umbral: '100%', estado: 'Verificable por pruebas automatizadas + inspección de logs' },
    { id: 'EX-02', criterio: 'Recuperación exacta tras interrupción', umbral: '≥ 99%', estado: 'IndexedDB + rehidratación (INV-05)' },
    { id: 'EX-03', criterio: 'Sincronización diferida idempotente', umbral: '100%', estado: 'sync_event_id UNIQUE (INV-04)' },
    { id: 'EX-04', criterio: 'Performance /submit p95 bajo 100 sesiones', umbral: '< 500 ms', estado: 'Medible con k6/JMeter' },
    { id: 'EX-05', criterio: 'Trazabilidad cognitiva triple', umbral: '100%', estado: 'Etiquetado obligatorio Facione+AK+curricular' },
    { id: 'EX-06', criterio: 'Conformidad WCAG 2.2 AA', umbral: '100%', estado: 'Flujos diseñados con criterios 2.5.8 / 2.4.11 / 3.3.8' },
    { id: 'EX-07', criterio: 'Mitigación OWASP Top 10:2021', umbral: '≥ 90%', estado: 'Auth, RBAC/ABAC, no-borrado, audit chain' },
    { id: 'EX-08', criterio: 'Integridad del dataset exportado', umbral: '100% verificable; 0 PII', estado: 'SHA-256 + anonimización irreversible' },
    { id: 'EX-09', criterio: 'Capacidad de carga sustentada', umbral: '≥ 100 commits/s', estado: 'Transacción ACID síncrona' },
    { id: 'EX-10', criterio: 'Documentación auditable', umbral: 'Expediente completo', estado: 'docs/ + cadena de auditoría' },
  ];
  return sendJson(res, 200, {
    report: 'R-2', title: 'Reporte funcional del POC',
    audit_chain: chain,
    criteria,
  });
};

// GET /api/reports/audit/verify — verificación de la cadena de hashes (RN-AU-05).
export const verifyAudit = async ({ res }) => {
  return sendJson(res, 200, verifyAuditChain());
};

// R-4 · Exportación de dataset anonimizado (CSV) con SHA-256 (Flujo 7, RN-EX).
export const exportDataset = async ({ req, res, user, query }) => {
  const db = getDb();
  const instrumentId = query.get('instrumentId');

  // RN-EX-01: requiere autorización formal del Oficial de Datos NNA.
  const auth = db.prepare(
    `SELECT 1 FROM export_authorizations WHERE active=1 AND (instrument_id = ? OR instrument_id IS NULL) LIMIT 1`
  ).get(instrumentId || null);
  if (!auth) {
    appendAudit({ actorId: user.id, eventType: 'EXPORT_DENIED', detail: { reason: 'no_authorization', instrument_id: instrumentId }, ip: clientIp(req) });
    return sendError(res, 403, 'NO_AUTHORIZATION', 'La exportación requiere autorización formal del Oficial de Datos Personales de NNA (RN-EX-01).');
  }

  const join = instrumentId ? 'AND t.instrument_id = ?' : '';
  const args = instrumentId ? [instrumentId] : [];
  // Identificadores artificiales (UUID sustituto) sin reversibilidad documentada (§17.3).
  const rows = db.prepare(
    `SELECT t.id AS intent_id, t.instrument_id, t.state AS terminal_state, t.started_at, t.finalized_at,
            ra.item_id, ra.char_count, ra.edits_count, ra.time_seconds AS a_time, ra.response_text,
            rb.is_correct, rb.time_seconds AS b_time,
            rc.procedure_apt, rc.pintrich_component, rc.justification_text, rc.time_seconds AS c_time,
            i.facione_skill, i.ak_process_level, i.ak_knowledge_type, i.curriculum_alignment
       FROM responses_step_a ra
       JOIN intents t ON t.id = ra.intent_id
       JOIN items i ON i.id = ra.item_id
       LEFT JOIN responses_step_b rb ON rb.intent_id = ra.intent_id AND rb.item_id = ra.item_id
       LEFT JOIN responses_step_c rc ON rc.intent_id = ra.intent_id AND rc.item_id = ra.item_id
      WHERE 1=1 ${join} ORDER BY t.id, i.id`
  ).all(...args);

  // Anonimización: mapeo intent_id → UID artificial, NO persistido (reidentificación imposible).
  const uidMap = new Map();
  let counter = 0;
  const uidFor = (id) => { if (!uidMap.has(id)) uidMap.set(id, `ANON-${String(++counter).padStart(5, '0')}`); return uidMap.get(id); };

  const csvEscape = (v) => {
    if (v == null) return '';
    const s = String(v).replace(/"/g, '""');
    return /[",\n;]/.test(s) ? `"${s}"` : s;
  };
  const reduceTs = (ts) => ts ? ts.slice(0, 19).replace('T', ' ') : ''; // granularidad a segundos (§17.3)

  const header = [
    'intent_uid', 'terminal_state', 'started_at_anon', 'finalized_at_anon',
    'item_uid', 'facione_skill', 'ak_process_level', 'ak_knowledge_type', 'curriculum_alignment',
    'step_a_char_count', 'step_a_edits', 'step_a_time_s', 'step_a_text',
    'step_b_is_correct', 'step_b_time_s',
    'step_c_procedure_apt', 'step_c_pintrich', 'step_c_justification', 'step_c_time_s',
  ];
  const itemUidMap = new Map();
  const itemUid = (id) => { if (!itemUidMap.has(id)) itemUidMap.set(id, `ITEM-${String(itemUidMap.size + 1).padStart(4, '0')}`); return itemUidMap.get(id); };

  const lines = [header.join(',')];
  for (const r of rows) {
    lines.push([
      uidFor(r.intent_id), r.terminal_state, reduceTs(r.started_at), reduceTs(r.finalized_at),
      itemUid(r.item_id), r.facione_skill, r.ak_process_level, r.ak_knowledge_type, r.curriculum_alignment,
      r.char_count, r.edits_count, r.a_time, r.response_text,         // texto 1A íntegro (RN-SC-08)
      r.is_correct, r.b_time,
      r.procedure_apt, r.pintrich_component, r.justification_text, r.c_time,
    ].map(csvEscape).join(','));
  }

  const csv = '﻿' + lines.join('\n'); // UTF-8 con BOM (RN-EX-03)
  const hash = sha256(csv);                // SHA-256 de integridad (RN-EX-04)

  appendAudit({ actorId: user.id, eventType: 'DATASET_EXPORTED',
    detail: { instrument_id: instrumentId, rows: rows.length, sha256: hash }, ip: clientIp(req) });

  const filename = `SED_dataset_anonimizado_${nowIso().slice(0, 10)}.csv`;
  res.writeHead(200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="${filename}"`,
    'X-Dataset-SHA256': hash,
    'Cache-Control': 'no-store',
  });
  res.end(csv); // stream directo, sin almacenamiento intermedio (RN-EX-06)
};

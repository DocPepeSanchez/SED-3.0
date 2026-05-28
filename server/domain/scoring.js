// Motor de calificación y reportería diagnóstica (E5 §15, §16).
// Determinista, documentado y auditable (RN-SC-09).
import { getDb } from '../db/connection.js';
import { nowMs } from '../lib/crypto-util.js';

// Tipología de patrones inferenciales por reactivo (E5 §16.1).
// Evidencias: a = 1A (correcta/incorrecta/parcial/null), b = 1B (correcta/incorrecta), c = 1C (apta/inapta).
// En POC el Paso 1A está PENDING_REVIEW (Decisión B3), por lo que 'a' suele ser null:
// los patrones se infieren con la evidencia disponible (1B + 1C), marcando confianza.
export function inferPattern({ aCorrect, bCorrect, cApt }) {
  // aCorrect puede ser true/false/null (null = pendiente de revisión académica)
  if (aCorrect === true && bCorrect && cApt) return { code: 'P1', name: 'Dominio consolidado', confidence: 'alta' };
  if (aCorrect === false && bCorrect)        return { code: 'P2', name: 'Reconocimiento bajo claves', confidence: 'media' };
  if (aCorrect === true && !bCorrect)        return { code: 'P3', name: 'Dominio frágil bajo presión', confidence: 'media' };
  if (aCorrect === true && bCorrect && !cApt) return { code: 'P4', name: 'Acierto superficial', confidence: 'media' };
  if (aCorrect === true && !bCorrect && !cApt) return { code: 'P5', name: 'Inconsistencia cognitiva', confidence: 'baja' };
  if (aCorrect === false && bCorrect && cApt) return { code: 'P6', name: 'Descalibración metacognitiva', confidence: 'media' };
  if (aCorrect === false && !bCorrect && !cApt) return { code: 'P7', name: 'Ausencia de dominio con honestidad procedimental', confidence: 'alta' };
  if (aCorrect === false && !bCorrect && cApt) return { code: 'P8', name: 'Ausencia con sobreestimación', confidence: 'baja' };
  // Sin revisión del 1A: inferencia parcial basada en 1B/1C.
  if (bCorrect && cApt)  return { code: 'P1*', name: 'Probable dominio (1A pendiente)', confidence: 'media' };
  if (bCorrect && !cApt) return { code: 'P4*', name: 'Acierto sin estrategia apta (1A pendiente)', confidence: 'baja' };
  if (!bCorrect && cApt) return { code: 'P6*', name: 'Estrategia apta sin acierto (1A pendiente)', confidence: 'baja' };
  return { code: 'P7*', name: 'Probable ausencia de dominio (1A pendiente)', confidence: 'media' };
}

// Algoritmo de reportería diagnóstica por dimensiones cognitivas (E5 §15.6).
export function scoreIntent(intentId) {
  const db = getDb();

  const rowsB = db.prepare(
    `SELECT rb.is_correct, i.facione_skill, i.ak_process_level, i.ak_knowledge_type,
            i.curriculum_alignment, i.id AS item_id
       FROM responses_step_b rb JOIN items i ON i.id = rb.item_id
      WHERE rb.intent_id = ?`
  ).all(intentId);

  const rowsC = db.prepare(
    `SELECT rc.procedure_apt, rc.item_id FROM responses_step_c rc WHERE rc.intent_id = ?`
  ).all(intentId);
  const cByItem = new Map(rowsC.map(r => [r.item_id, r.procedure_apt]));

  const rowsA = db.prepare(
    `SELECT item_id, status FROM responses_step_a WHERE intent_id = ?`
  ).all(intentId);
  const aByItem = new Map(rowsA.map(r => [r.item_id, r.status]));

  let bCorrect = 0, cApt = 0;
  const byFacione = {}, byAk = {}, byCurriculum = {};
  const patterns = {};

  const add = (bucket, key, correct, apt) => {
    if (!bucket[key]) bucket[key] = { total: 0, b_correct: 0, c_apt: 0 };
    bucket[key].total++;
    if (correct) bucket[key].b_correct++;
    if (apt) bucket[key].c_apt++;
  };

  for (const r of rowsB) {
    const correct = !!r.is_correct;
    const apt = !!cByItem.get(r.item_id);
    if (correct) bCorrect++;
    if (apt) cApt++;
    add(byFacione, r.facione_skill, correct, apt);
    add(byAk, `nivel_${r.ak_process_level}`, correct, apt);
    if (r.curriculum_alignment) add(byCurriculum, r.curriculum_alignment, correct, apt);

    // 1A pendiente en POC → aCorrect null
    const aStatus = aByItem.get(r.item_id);
    const aCorrect = aStatus === 'PENDING_REVIEW' || aStatus === undefined ? null : aStatus === 'CORRECT';
    const p = inferPattern({ aCorrect, bCorrect: correct, cApt: apt });
    patterns[p.code] = (patterns[p.code] || 0) + 1;
  }

  const totalB = rowsB.length;
  const totalC = rowsC.length;
  // Puntuación agregada sobre Pasos 1B y 1C (RN-SC-04). Promedio de tasa de acierto y aptitud.
  const rateB = totalB ? bCorrect / totalB : 0;
  const rateC = totalC ? cApt / totalC : 0;
  const aggregate = Math.round(((rateB + rateC) / 2) * 1000) / 10; // porcentaje 1 decimal

  const profile = {
    note: 'Perfil diagnóstico inferencial. Hipótesis interpretativas, NO determinativas (E5 §16). Uso individual de alto impacto PROHIBIDO (RN-SC-07 / Salvaguarda 1).',
    dimensions: {
      facione: byFacione,
      anderson_krathwohl: byAk,
      curricular: byCurriculum,
    },
    patterns,
    step_a_status: 'PENDING_REVIEW (Decisión B3 — calificación 1A diferida)',
  };

  db.prepare(
    `INSERT INTO scoring_results
       (intent_id, aggregate_score_1b1c, step_b_correct, step_b_total, step_c_apt, step_c_total, cognitive_profile, scored_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(intent_id) DO UPDATE SET
       aggregate_score_1b1c=excluded.aggregate_score_1b1c,
       step_b_correct=excluded.step_b_correct, step_b_total=excluded.step_b_total,
       step_c_apt=excluded.step_c_apt, step_c_total=excluded.step_c_total,
       cognitive_profile=excluded.cognitive_profile, scored_at=excluded.scored_at`
  ).run(intentId, aggregate, bCorrect, totalB, cApt, totalC, JSON.stringify(profile), nowMs());

  return { aggregate, bCorrect, totalB, cApt, totalC, profile };
}

// EvaluationFSMService — Máquina de estados del intento (E5 §11).
// Autómata finito determinista con 12 estados nucleares, transiciones permitidas
// e invariantes verificables (INV-01..INV-06).

export const STATES = [
  'EXAM_INITIALIZED', 'ITEM_LOADED',
  'STEP_1A_OPEN', 'STEP_1A_SUBMITTED',
  'STEP_1B_OPEN', 'STEP_1B_SUBMITTED',
  'STEP_1C_OPEN', 'STEP_1C_SUBMITTED',
  'ITEM_COMPLETED',
  'EXAM_FINALIZED', 'EXAM_EXPIRED', 'EXAM_ABANDONED',
];

export const TERMINAL = new Set(['EXAM_FINALIZED', 'EXAM_EXPIRED', 'EXAM_ABANDONED']);

// Transiciones permitidas del estado nuclear.
const TRANSITIONS = {
  EXAM_INITIALIZED:  ['ITEM_LOADED', 'EXAM_EXPIRED', 'EXAM_ABANDONED'],
  ITEM_LOADED:       ['STEP_1A_OPEN', 'EXAM_EXPIRED', 'EXAM_ABANDONED'],
  STEP_1A_OPEN:      ['STEP_1A_SUBMITTED', 'EXAM_EXPIRED', 'EXAM_ABANDONED'],
  STEP_1A_SUBMITTED: ['STEP_1B_OPEN', 'EXAM_EXPIRED', 'EXAM_ABANDONED'],
  STEP_1B_OPEN:      ['STEP_1B_SUBMITTED', 'EXAM_EXPIRED', 'EXAM_ABANDONED'],
  STEP_1B_SUBMITTED: ['STEP_1C_OPEN', 'EXAM_EXPIRED', 'EXAM_ABANDONED'],
  STEP_1C_OPEN:      ['STEP_1C_SUBMITTED', 'EXAM_EXPIRED', 'EXAM_ABANDONED'],
  STEP_1C_SUBMITTED: ['ITEM_COMPLETED', 'EXAM_EXPIRED', 'EXAM_ABANDONED'],
  ITEM_COMPLETED:    ['ITEM_LOADED', 'EXAM_FINALIZED', 'EXAM_EXPIRED', 'EXAM_ABANDONED'],
  EXAM_FINALIZED:    [],
  EXAM_EXPIRED:      [],
  EXAM_ABANDONED:    [],
};

export function canTransition(from, to) {
  return !!TRANSITIONS[from] && TRANSITIONS[from].includes(to);
}

export function isTerminal(state) {
  return TERMINAL.has(state);
}

// INVARIANTES (E5 §11.4) — referencia documental verificable.
export const INVARIANTS = [
  { id: 'INV-01', name: 'No regresión', desc: 'Ningún paso completado se reabre ni reescribe (UNIQUE intent_id,item_id).' },
  { id: 'INV-02', name: 'Completitud por reactivo', desc: 'Ningún reactivo se completa sin sus tres pasos persistidos.' },
  { id: 'INV-03', name: 'Atomicidad transaccional', desc: 'El commit del reactivo persiste los tres pasos o ninguno (ACID).' },
  { id: 'INV-04', name: 'Idempotencia', desc: 'Eventos con el mismo sync_event_id se procesan exactamente una vez.' },
  { id: 'INV-05', name: 'Recuperación exacta', desc: 'Tras interrupción, la reanudación restaura el estado previo exacto.' },
  { id: 'INV-06', name: 'Inmutabilidad de auditoría', desc: 'audit_logs es append-only con chain-hash; sin UPDATE/DELETE.' },
];

// Flujo del intento de evaluación del estudiante (E5 §13.2–§13.5).
// Máquina de pasos 1A→1B→1C por reactivo, offline-first, recuperación exacta y SyncIndicator.
import { api } from '../api.js';
import { store } from '../store.js';
import { idb } from '../idb.js';
import { sync } from '../sync.js';
import { esc, fmtTime, toast, separator } from '../ui.js';
import { navigate } from '../app.js';

const uuid = () => crypto.randomUUID();

let S = null; // estado de la sesión de examen en curso

export function examView() {
  return `<div class="exam-shell" id="exam-root">
    <div class="card center stack"><h2>Preparando tu evaluación…</h2>
    <p class="muted">Descargando el módulo para que puedas continuar incluso sin conexión.</p></div>
  </div>`;
}

export async function mountExam() {
  const root = document.getElementById('exam-root');
  if (!store.isStudent()) { navigate('/ingresar'); return; }

  // Resolver instrumento asignado.
  let instrumentId = store.instrumentId;
  if (!instrumentId) {
    try { instrumentId = (await api.get('/api/catalog/my-instrument')).instrument?.id; } catch {}
  }
  if (!instrumentId) {
    root.innerHTML = `<div class="card notice notice--warn">No tienes un instrumento asignado. Contacta a la persona aplicadora.</div>`;
    return;
  }

  // Inicializar / reanudar intento (descarga preventiva).
  let data;
  try {
    data = await api.post('/api/intents/init', { instrumentId });
  } catch (err) {
    root.innerHTML = `<div class="card notice notice--error">${esc(err.message)}</div>`;
    return;
  }

  // Recuperar estado local previo ANTES de sobrescribir (INV-05 · recuperación exacta).
  let local = await idb.loadIntent();
  // El estado local sólo es válido si corresponde al mismo intento.
  if (local && local.intentId !== data.intent.id) local = null;
  S = {
    intentId: data.intent.id,
    instrumentId,
    config: data.config,
    items: data.config.items,
    index: local?.index ?? 0,
    step: local?.step ?? 'A',
    deadline: data.intent.deadline_at ? new Date(data.intent.deadline_at).getTime() : null,
    started: data.intent.state !== 'EXAM_INITIALIZED',
    completed: data.intent.completed_items || 0,
    answers: local?.answers || {},  // {itemId: {a,b,c}}
    telemetry: {},
  };
  // No retroceder más allá de lo ya completado en servidor.
  if (S.completed > S.index) S.index = S.completed;

  // Persistir config + estado para resiliencia offline (descarga preventiva).
  await persistLocal();

  sync.init(S.intentId, renderSyncIndicator);
  sync.drain();

  if (!S.started) renderWelcome(data.resumed);
  else renderItem();
}

function persistLocal() {
  return idb.saveIntent({
    intentId: S.intentId, instrumentId: S.instrumentId, config: S.config,
    index: S.index, step: S.step, answers: S.answers,
  });
}

function renderSyncIndicator(state) {
  const el = document.getElementById('sync-indicator');
  if (!el) return;
  let cls = 'sync--ok', label = 'Sincronizado';
  if (state.network === 'OFFLINE') { cls = 'sync--offline'; label = 'Sin conexión · tus respuestas se guardan localmente'; }
  else if (state.sync === 'ERROR') { cls = 'sync--error'; label = 'Reintentando sincronización…'; }
  else if (state.pending > 0) { cls = 'sync--pending'; label = `Sincronizando (${state.pending})…`; }
  el.className = `sync-indicator ${cls}`;
  el.innerHTML = `<span class="sync-dot"></span><span>${esc(label)}</span>`;
}

function renderWelcome(resumed) {
  const root = document.getElementById('exam-root');
  const inst = S.config.instrument;
  root.innerHTML = `
    ${separator('', inst.title, inst.description || '')}
    <div class="card stack">
      <h2>Instrucciones de aplicación</h2>
      <ul class="stack" style="padding-left:18px">
        <li>Responderás <strong>${S.items.length} reactivos</strong>. Cada uno tiene <strong>tres pasos</strong>:
          <ol><li><strong>Paso 1A</strong> — escribe tu respuesta con tus palabras.</li>
          <li><strong>Paso 1B</strong> — elige la opción correcta.</li>
          <li><strong>Paso 1C</strong> — indica qué estrategia usaste.</li></ol></li>
        <li>Tiempo asignado: <strong>${inst.time_limit_min} minutos</strong> (inicia al comenzar el primer reactivo).</li>
        <li>Si pierdes la conexión, <strong>puedes continuar</strong>: tus respuestas se guardan en tu dispositivo y se sincronizan después.</li>
        <li>No se muestran calificaciones individuales (Salvaguarda 1 · uso diagnóstico-formativo).</li>
      </ul>
      ${resumed ? '<div class="notice notice--info">Detectamos un intento previo. Continuarás donde lo dejaste.</div>' : ''}
      <div class="row">
        <button class="btn btn--primary btn--lg" id="btn-start">${resumed ? 'Continuar mi evaluación' : 'Comenzar evaluación'}</button>
        <span id="sync-indicator" class="sync-indicator sync--ok"><span class="sync-dot"></span><span>Listo</span></span>
      </div>
    </div>`;
  document.getElementById('btn-start').addEventListener('click', startExam);
  renderSyncIndicator(sync.state);
}

async function startExam() {
  try {
    const r = await api.post(`/api/intents/${S.intentId}/start`, {});
    S.deadline = r.intent.deadline_at ? new Date(r.intent.deadline_at).getTime() : (Date.now() + S.config.instrument.time_limit_min * 60000);
  } catch (e) {
    // offline: arranca cronómetro local
    S.deadline = S.deadline || (Date.now() + S.config.instrument.time_limit_min * 60000);
  }
  S.started = true;
  await persistLocal();
  renderItem();
  startTimer();
}

let timerHandle = null;
function startTimer() {
  if (timerHandle) clearInterval(timerHandle);
  timerHandle = setInterval(() => {
    const el = document.getElementById('timer');
    if (!S.deadline) return;
    const remaining = Math.round((S.deadline - Date.now()) / 1000);
    if (el) el.textContent = fmtTime(remaining);
    if (remaining <= 0) { clearInterval(timerHandle); onExpired(); }
  }, 1000);
}

function onExpired() {
  toast('El tiempo se ha agotado. Tu intento se cierra.', 'warn');
  finalize(true);
}

function chrome(bodyHtml) {
  const total = S.items.length;
  const done = S.index;
  const pct = Math.round((done / total) * 100);
  const remaining = S.deadline ? Math.round((S.deadline - Date.now()) / 1000) : null;
  return `
    <div class="exam-meta">
      <div class="row">
        <span class="pill pill--berry">Reactivo ${S.index + 1} de ${total}</span>
        <span id="sync-indicator" class="sync-indicator sync--ok"><span class="sync-dot"></span><span>Listo</span></span>
      </div>
      <div class="timer" id="timer" aria-live="off" aria-label="Tiempo restante">${remaining != null ? fmtTime(remaining) : '--:--'}</div>
    </div>
    <div class="progress-bar" aria-hidden="true"><span style="width:${pct}%"></span></div>
    <div class="stepper" role="list" aria-label="Pasos del reactivo">
      <div class="stepper__item ${stepClass('A')}" role="listitem">1A · Producción</div>
      <div class="stepper__item ${stepClass('B')}" role="listitem">1B · Reconocimiento</div>
      <div class="stepper__item ${stepClass('C')}" role="listitem">1C · Estrategia</div>
    </div>
    ${bodyHtml}`;
}
function stepClass(step) {
  const order = ['A', 'B', 'C'];
  if (S.step === step) return 'is-active';
  if (order.indexOf(step) < order.indexOf(S.step)) return 'is-done';
  return '';
}

function currentItem() { return S.items[S.index]; }

function renderItem() {
  if (S.index >= S.items.length) { finalize(false); return; }
  if (S.step === 'A') renderStepA();
  else if (S.step === 'B') renderStepB();
  else renderStepC();
  if (S.started && S.deadline && !timerHandle) startTimer();
  renderSyncIndicator(sync.state);
}

// ---------- Paso 1A — Producción (texto abierto + telemetría) ----------
async function renderStepA() {
  const item = currentItem();
  const root = document.getElementById('exam-root');
  const draft = await idb.loadDraft(item.id);
  const prev = S.answers[item.id]?.a?.text ?? draft?.text ?? '';
  root.innerHTML = chrome(`
    <div class="card stack">
      ${item.context ? `<div class="exam-context">${esc(item.context)}</div>` : ''}
      <p class="exam-stem">${esc(item.stem)}</p>
      <div class="field">
        <label for="ans-a">Tu respuesta (con tus propias palabras)</label>
        <textarea id="ans-a" maxlength="${item.step_a_max_chars}" aria-describedby="cc"
          placeholder="Escribe aquí tu razonamiento…">${esc(prev)}</textarea>
        <div class="spread"><span class="charcount" id="cc">0 / ${item.step_a_max_chars}</span>
        <span class="hint">El pegado masivo está deshabilitado para preservar tu producción auténtica (RN-MT-04).</span></div>
      </div>
      <div id="err-a" role="alert"></div>
      <div class="row"><button class="btn btn--primary" id="next-a">Continuar al Paso 1B →</button></div>
    </div>`);

  const ta = document.getElementById('ans-a');
  const cc = document.getElementById('cc');
  const tel = S.telemetry[item.id] = S.telemetry[item.id] || { startA: Date.now(), edits: 0, pauses: 0, lastInput: Date.now() };
  const upd = () => { cc.textContent = `${ta.value.length} / ${item.step_a_max_chars}`; };
  upd();
  ta.focus();
  ta.addEventListener('input', () => {
    tel.edits++;
    const now = Date.now();
    if (now - tel.lastInput > 2000) tel.pauses++;   // pausa detectada
    tel.lastInput = now;
    upd();
    idb.saveDraft(item.id, { text: ta.value });      // persistencia local (RN-MT-05)
  });
  ta.addEventListener('paste', (e) => { e.preventDefault(); toast('El pegado está deshabilitado en este campo.', 'warn'); });

  document.getElementById('next-a').addEventListener('click', () => {
    const text = ta.value.trim();
    if (!text) { document.getElementById('err-a').innerHTML = `<div class="notice notice--error">La respuesta no puede estar vacía.</div>`; ta.focus(); return; }
    S.answers[item.id] = S.answers[item.id] || {};
    S.answers[item.id].a = { text, edits: tel.edits, pauses: tel.pauses, time: Math.round((Date.now() - tel.startA) / 1000) };
    S.step = 'B';
    persistLocal();
    renderItem();
  });
}

// ---------- Paso 1B — Reconocimiento (opciones aleatorizadas) ----------
function renderStepB() {
  const item = currentItem();
  const root = document.getElementById('exam-root');
  const tStart = Date.now();
  const opts = item.options.map((o, i) => `
    <li><label class="option" data-id="${esc(o.id)}">
      <input type="radio" name="opt" value="${esc(o.id)}">
      <span><strong>${String.fromCharCode(65 + i)}.</strong> ${esc(o.label)}</span>
    </label></li>`).join('');
  root.innerHTML = chrome(`
    <div class="card stack">
      <p class="exam-stem">${esc(item.stem)}</p>
      <p class="muted">Elige la opción correcta.</p>
      <ul class="option-list" role="radiogroup" aria-label="Opciones">${opts}</ul>
      <div id="err-b" role="alert"></div>
      <div class="row">
        <button class="btn btn--ghost" id="back-b">← Volver</button>
        <button class="btn btn--primary" id="next-b">Continuar al Paso 1C →</button>
      </div>
    </div>`);

  root.querySelectorAll('.option').forEach((lab) => {
    lab.addEventListener('click', () => {
      root.querySelectorAll('.option').forEach((o) => o.classList.remove('is-selected'));
      lab.classList.add('is-selected');
      lab.querySelector('input').checked = true;
    });
  });
  // Reseleccionar si ya había respuesta local
  const prev = S.answers[item.id]?.b?.selected_option_id;
  if (prev) { const l = root.querySelector(`.option[data-id="${CSS.escape(prev)}"]`); if (l) { l.classList.add('is-selected'); l.querySelector('input').checked = true; } }

  document.getElementById('back-b').addEventListener('click', () => { S.step = 'A'; persistLocal(); renderItem(); });
  document.getElementById('next-b').addEventListener('click', () => {
    const sel = root.querySelector('input[name=opt]:checked');
    if (!sel) { document.getElementById('err-b').innerHTML = `<div class="notice notice--error">Selecciona una opción.</div>`; return; }
    S.answers[item.id].b = { selected_option_id: sel.value, time: Math.round((Date.now() - tStart) / 1000) };
    S.step = 'C';
    persistLocal();
    renderItem();
  });
}

// ---------- Paso 1C — Autorreporte procedimental ----------
function renderStepC() {
  const item = currentItem();
  const root = document.getElementById('exam-root');
  const tStart = Date.now();
  const strs = item.strategies.map((st, i) => `
    <li><label class="option" data-id="${esc(st.id)}">
      <input type="radio" name="strat" value="${esc(st.id)}">
      <span>${esc(st.label)}</span>
    </label></li>`).join('');
  root.innerHTML = chrome(`
    <div class="card stack">
      <p class="exam-stem">${esc(item.stem)}</p>
      <p class="muted">¿Qué estrategia usaste principalmente para responder el Paso 1A?</p>
      <ul class="option-list" role="radiogroup" aria-label="Estrategias">${strs}</ul>
      <div class="field">
        <label for="just">Justificación breve (opcional)</label>
        <input type="text" id="just" maxlength="200" placeholder="Hasta 200 caracteres">
      </div>
      <div id="err-c" role="alert"></div>
      <div class="row">
        <button class="btn btn--ghost" id="back-c">← Volver</button>
        <button class="btn btn--gold" id="next-c">Guardar reactivo y continuar →</button>
      </div>
    </div>`);

  root.querySelectorAll('.option').forEach((lab) => {
    lab.addEventListener('click', () => {
      root.querySelectorAll('.option').forEach((o) => o.classList.remove('is-selected'));
      lab.classList.add('is-selected'); lab.querySelector('input').checked = true;
    });
  });

  document.getElementById('back-c').addEventListener('click', () => { S.step = 'B'; persistLocal(); renderItem(); });
  document.getElementById('next-c').addEventListener('click', async () => {
    const sel = root.querySelector('input[name=strat]:checked');
    if (!sel) { document.getElementById('err-c').innerHTML = `<div class="notice notice--error">Selecciona una estrategia.</div>`; return; }
    S.answers[item.id].c = {
      selected_strategy_id: sel.value,
      justification_text: document.getElementById('just').value.trim(),
      time: Math.round((Date.now() - tStart) / 1000),
    };
    await commitItem(item);
  });
}

// Commit del reactivo: encola la entrega de los tres pasos (offline-first, idempotente).
async function commitItem(item) {
  const a = S.answers[item.id].a, b = S.answers[item.id].b, c = S.answers[item.id].c;
  const payload = {
    item_id: item.id,
    sync_event_id: uuid(),                 // idempotencia (INV-04)
    stepA: { text: a.text, edits_count: a.edits, time_seconds: a.time, pauses_count: a.pauses },
    stepB: { selected_option_id: b.selected_option_id, time_seconds: b.time },
    stepC: { selected_strategy_id: c.selected_strategy_id, justification_text: c.justification_text, time_seconds: c.time },
  };
  await sync.submit(payload);              // persiste en cola y trata de enviar
  await idb.saveDraft(item.id, { text: '' });
  S.index++;
  S.step = 'A';
  await persistLocal();
  if (S.index >= S.items.length) finalize(false);
  else renderItem();
}

async function finalize(expired) {
  if (timerHandle) clearInterval(timerHandle);
  const root = document.getElementById('exam-root');
  root.innerHTML = `<div class="card center stack"><h2>Finalizando…</h2>
    <span id="sync-indicator" class="sync-indicator sync--ok"><span class="sync-dot"></span><span>Sincronizando</span></span></div>`;
  // Asegurar que la cola se vacíe antes de finalizar.
  await sync.drain();
  let msg = '';
  try {
    const r = await api.post(`/api/intents/${S.intentId}/finalize`, {});
    msg = r.message || '';
  } catch (e) { msg = 'Tu intento se cerrará al recuperar la conexión.'; }
  await idb.resetAll();
  root.innerHTML = `
    ${separator('✓', expired ? 'Tiempo finalizado' : 'Evaluación completada', 'Gracias por tu participación.')}
    <div class="card stack center">
      <p>${esc(msg)}</p>
      <p class="muted">Tus respuestas quedaron registradas de forma íntegra y trazable. Conforme a las salvaguardas éticas,
      el resultado se interpreta como apoyo diagnóstico-formativo, nunca con fines punitivos o certificativos individuales.</p>
      <div class="row" style="justify-content:center"><a class="btn btn--primary" href="#/salir">Salir</a></div>
    </div>`;
}

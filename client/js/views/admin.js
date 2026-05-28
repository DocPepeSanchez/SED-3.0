// Panel del Administrador piloto (ROLE_PILOT_ADMIN) — E5 §13.6, §9.
import { api } from '../api.js';
import { esc, toast, separator, goldLine } from '../ui.js';

let banks = [], itemsByBank = {}, instruments = [];

export function adminView() {
  return `<div id="admin-root">
    ${separator('', 'Panel de aplicación del POC', 'Configura ventanas evaluativas, genera tokens, monitorea el progreso y exporta evidencia anonimizada.')}
    <div class="card center">Cargando panel…</div>
  </div>`;
}

export async function mountAdmin() {
  await loadData();
  render();
}

async function loadData() {
  try {
    banks = (await api.get('/api/catalog/banks')).banks;
    instruments = (await api.get('/api/admin/instruments')).instruments;
    for (const b of banks) itemsByBank[b.id] = (await api.get(`/api/catalog/items?bank_id=${b.id}`)).items;
  } catch (e) { toast(e.message, 'error'); }
}

function render() {
  const root = document.getElementById('admin-root');
  root.innerHTML = `
    ${separator('', 'Panel de aplicación del POC', 'Configura ventanas evaluativas, genera tokens, monitorea el progreso y exporta evidencia anonimizada.')}

    <div class="grid grid-2">
      <div class="card card--accent stack">
        <h3>Crear instrumento y ventana</h3>
        <div class="field"><label for="i-title">Título del instrumento</label><input id="i-title" type="text" placeholder="Evaluación diagnóstica…"></div>
        <div class="field"><label for="i-bank">Banco</label>
          <select id="i-bank">${banks.map(b => `<option value="${b.id}">${esc(b.name)} (${b.framework})</option>`).join('')}</select></div>
        <div class="field"><label>Reactivos a ensamblar <span class="hint">(no se mezclan bancos · RN-BA-04/RN-BB-04)</span></label>
          <div id="i-items" class="stack" style="max-height:200px;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:10px"></div></div>
        <div class="row">
          <div class="field" style="flex:1"><label for="i-time">Tiempo (min)</label><input id="i-time" type="number" value="45" min="5" max="240"></div>
          <div class="field" style="flex:2"><label for="i-end">Cierre de ventana</label><input id="i-end" type="datetime-local"></div>
        </div>
        <div id="i-err" role="alert"></div>
        <button class="btn btn--primary" id="i-create">Crear instrumento activo</button>
      </div>

      <div class="card card--gold stack">
        <h3>Generar tokens de estudiantes</h3>
        <p class="muted">Tokens prefirmados de un solo uso (hasta 500 en POC). Distribúyelos por canal institucional.</p>
        <div class="field"><label for="t-inst">Instrumento</label><select id="t-inst"></select></div>
        <div class="field"><label for="t-count">Cantidad</label><input id="t-count" type="number" value="5" min="1" max="100"></div>
        <button class="btn btn--gold" id="t-gen">Generar tokens</button>
        <div id="t-out"></div>
      </div>
    </div>

    ${goldLine()}
    <div class="section-title"><h2>Instrumentos y ventanas</h2></div>
    <div id="inst-list"></div>

    <div class="section-title"><h2>Monitoreo en vivo</h2></div>
    <div class="card stack">
      <div class="field" style="max-width:420px"><label for="p-inst">Instrumento a monitorear</label><select id="p-inst"></select></div>
      <div id="progress-box" class="grid grid-3"></div>
    </div>`;

  renderItemChecklist();
  fillInstrumentSelects();
  renderInstrumentList();
  bindCreate();
  bindTokens();
  bindProgress();
}

function renderItemChecklist() {
  const bank = document.getElementById('i-bank').value;
  const box = document.getElementById('i-items');
  const items = itemsByBank[bank] || [];
  box.innerHTML = items.map(it => `<label class="row" style="gap:8px;align-items:flex-start">
    <input type="checkbox" class="i-chk" value="${it.id}" checked style="width:20px;height:20px;margin-top:2px">
    <span style="font-size:.86rem">${esc(it.stem.slice(0, 90))}… <span class="pill pill--muted">${esc(it.facione_skill)} · AK${it.ak_process_level}</span></span>
  </label>`).join('') || '<p class="muted">Sin reactivos en este banco.</p>';
}

function fillInstrumentSelects() {
  const opts = instruments.map(i => `<option value="${i.id}">${esc(i.title)} (${i.status})</option>`).join('');
  for (const id of ['t-inst', 'p-inst']) { const el = document.getElementById(id); if (el) el.innerHTML = opts; }
}

function renderInstrumentList() {
  const el = document.getElementById('inst-list');
  if (!instruments.length) { el.innerHTML = '<p class="muted">Aún no hay instrumentos.</p>'; return; }
  el.innerHTML = `<div class="table-wrap"><table class="data">
    <thead><tr><th>Instrumento</th><th>Banco</th><th>Reactivos</th><th>Intentos</th><th>Estado</th><th>Ventana cierre</th><th></th></tr></thead>
    <tbody>${instruments.map(i => `<tr>
      <td>${esc(i.title)}</td><td>${esc(i.bank_name)}</td><td>${i.item_count}</td><td>${i.intent_count}</td>
      <td><span class="pill ${i.status === 'ACTIVE' ? 'pill--ok' : 'pill--muted'}">${i.status}</span></td>
      <td>${i.window_end ? esc(new Date(i.window_end).toLocaleString('es-MX')) : '—'}</td>
      <td>${i.status === 'ACTIVE' ? `<button class="btn btn--ghost" data-close="${i.id}">Cerrar ventana</button>` : ''}</td>
    </tr>`).join('')}</tbody></table></div>`;
  el.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', async () => {
    if (!confirm('¿Cerrar la ventana? Los intentos en curso pasarán a EXAM_EXPIRED.')) return;
    try { const r = await api.post(`/api/admin/instruments/${b.dataset.close}/close`, {});
      toast(`Ventana cerrada. Finalizados: ${r.stats.finalizados}, expirados: ${r.stats.expirados}.`, 'ok');
      await loadData(); render();
    } catch (e) { toast(e.message, 'error'); }
  }));
}

function bindCreate() {
  document.getElementById('i-bank').addEventListener('change', renderItemChecklist);
  document.getElementById('i-create').addEventListener('click', async () => {
    const item_ids = [...document.querySelectorAll('.i-chk:checked')].map(c => c.value);
    const end = document.getElementById('i-end').value;
    const body = {
      title: document.getElementById('i-title').value.trim(),
      bank_id: document.getElementById('i-bank').value,
      time_limit_min: Number(document.getElementById('i-time').value),
      window_end: end ? new Date(end).toISOString() : null,
      item_ids,
    };
    if (!body.title || !item_ids.length) { document.getElementById('i-err').innerHTML = '<div class="notice notice--error">Título y al menos un reactivo.</div>'; return; }
    try { await api.post('/api/admin/instruments', body); toast('Instrumento creado y activo.', 'ok'); await loadData(); render(); }
    catch (e) { document.getElementById('i-err').innerHTML = `<div class="notice notice--error">${esc(e.message)}</div>`; }
  });
}

function bindTokens() {
  document.getElementById('t-gen').addEventListener('click', async () => {
    try {
      const r = await api.post('/api/admin/tokens', {
        instrumentId: document.getElementById('t-inst').value,
        count: Number(document.getElementById('t-count').value),
      });
      document.getElementById('t-out').innerHTML = `<div class="notice notice--ok">Generados ${r.tokens.length} tokens:</div>
        <div class="table-wrap"><table class="data"><thead><tr><th>Estudiante</th><th>Token</th></tr></thead>
        <tbody>${r.tokens.map(t => `<tr><td>${esc(t.label)}</td><td><code class="kbd">${esc(t.token)}</code></td></tr>`).join('')}</tbody></table></div>`;
    } catch (e) { document.getElementById('t-out').innerHTML = `<div class="notice notice--error">${esc(e.message)}</div>`; }
  });
}

function bindProgress() {
  const sel = document.getElementById('p-inst');
  const load = async () => {
    try {
      const p = await api.get(`/api/admin/progress?instrumentId=${sel.value}`);
      const states = p.byState || {};
      const box = document.getElementById('progress-box');
      const cell = (label, val) => `<div class="kpi"><div class="kpi__value">${val || 0}</div><div class="kpi__label">${label}</div></div>`;
      box.innerHTML =
        cell('Estudiantes registrados', p.totalStudents) +
        cell('Intentos iniciados', p.started) +
        cell('Finalizados', states.EXAM_FINALIZED) +
        cell('En curso', (states.ITEM_LOADED || 0) + (states.EXAM_INITIALIZED || 0) + (states.ITEM_COMPLETED || 0)) +
        cell('Expirados', states.EXAM_EXPIRED) +
        cell('Abandonados', states.EXAM_ABANDONED);
    } catch (e) { toast(e.message, 'error'); }
  };
  sel.addEventListener('change', load);
  if (sel.value) load();
}

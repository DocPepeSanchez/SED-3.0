// Reportería diagnóstica y exportación (E5 §16, §17) — ROLE_PILOT_ADMIN.
import { api } from '../api.js';
import { esc, toast, separator, goldLine } from '../ui.js';

let instruments = [];

export function reportsView() {
  return `<div id="reports-root">${separator('', 'Reportería del POC', 'Reportes mínimos (R-1 a R-4), verificación de integridad de auditoría y exportación anonimizada.')}<div class="card center">Cargando…</div></div>`;
}

export async function mountReports() {
  try { instruments = (await api.get('/api/admin/instruments')).instruments; } catch (e) { toast(e.message, 'error'); }
  render();
}

function render() {
  const root = document.getElementById('reports-root');
  root.innerHTML = `
    ${separator('', 'Reportería del POC', 'Reportes mínimos (R-1 a R-4), verificación de integridad de auditoría y exportación anonimizada.')}
    <div class="card stack">
      <div class="field" style="max-width:460px"><label for="r-inst">Instrumento</label>
        <select id="r-inst">${instruments.map(i => `<option value="${i.id}">${esc(i.title)}</option>`).join('')}</select></div>
      <div class="row">
        <button class="btn btn--primary" id="r-load">Generar reportes R-1 / R-3</button>
        <button class="btn btn--ghost" id="r-success">Reporte funcional R-2 (EX-01…10)</button>
        <button class="btn btn--ghost" id="r-audit">Verificar cadena de auditoría</button>
      </div>
    </div>
    <div id="r-out" class="stack" style="margin-top:18px"></div>

    ${goldLine()}
    <div class="card card--accent stack">
      <h3>R-4 · Exportación de dataset anonimizado</h3>
      <div class="notice notice--ethics">La exportación requiere <strong>autorización formal del Oficial de Datos Personales de NNA</strong> (RN-EX-01).
      Se aplica anonimización irreversible y se genera hash SHA-256 de integridad (RN-EX-02/04).</div>
      <div class="field"><label for="auth-just">Registrar autorización (Oficial de Datos NNA)</label>
        <input id="auth-just" type="text" placeholder="Referencia/justificación de la autorización formal"></div>
      <div class="row">
        <button class="btn btn--ghost" id="r-authorize">Registrar autorización</button>
        <button class="btn btn--gold" id="r-export">Descargar dataset (CSV)</button>
      </div>
      <div id="export-out"></div>
    </div>`;

  document.getElementById('r-load').addEventListener('click', loadReports);
  document.getElementById('r-success').addEventListener('click', loadSuccess);
  document.getElementById('r-audit').addEventListener('click', verifyAudit);
  document.getElementById('r-authorize').addEventListener('click', authorize);
  document.getElementById('r-export').addEventListener('click', exportDataset);
}

const instId = () => document.getElementById('r-inst')?.value;

async function loadReports() {
  const out = document.getElementById('r-out');
  try {
    const r1 = await api.get(`/api/reports/window?instrumentId=${instId()}`);
    const r3 = await api.get(`/api/reports/coverage?instrumentId=${instId()}`);
    out.innerHTML = `
      <div class="card"><h3>R-1 · ${esc(r1.title)}</h3>
        <div class="grid grid-3">
          ${kpi('Iniciados', r1.iniciados)}${kpi('Finalizados', r1.finalizados)}
          ${kpi('Expirados', r1.expirados)}${kpi('Abandonados', r1.abandonados)}
          ${kpi('Completitud', r1.tasa_completitud + '%')}
        </div></div>
      <div class="card"><h3>R-3 · ${esc(r3.title)}</h3>
        <p class="muted">${esc(r3.nota)} Muestras: ${r3.muestras}.</p>
        ${coverageTable('Por habilidad de Facione', r3.por_facione)}
        ${coverageTable('Por nivel de Anderson-Krathwohl', r3.por_nivel_ak)}
        ${coverageTable('Por dimensión curricular', r3.por_dimension_curricular)}
      </div>`;
  } catch (e) { out.innerHTML = `<div class="notice notice--error">${esc(e.message)}</div>`; }
}

function kpi(label, val) { return `<div class="kpi"><div class="kpi__value">${esc(val)}</div><div class="kpi__label">${esc(label)}</div></div>`; }

function coverageTable(title, obj) {
  const rows = Object.entries(obj || {});
  if (!rows.length) return `<p class="muted">${esc(title)}: sin datos.</p>`;
  return `<h4>${esc(title)}</h4><div class="table-wrap"><table class="data">
    <thead><tr><th>Dimensión</th><th>n</th><th>Acierto 1B</th><th>Aptitud 1C</th></tr></thead>
    <tbody>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v.total}</td><td>${v.acierto_1b}%</td><td>${v.aptitud_1c}%</td></tr>`).join('')}</tbody>
  </table></div>`;
}

async function loadSuccess() {
  const out = document.getElementById('r-out');
  try {
    const r = await api.get('/api/reports/success');
    out.innerHTML = `<div class="card"><h3>R-2 · ${esc(r.title)}</h3>
      <p>Cadena de auditoría: <span class="pill ${r.audit_chain.ok ? 'pill--ok' : 'pill--warn'}">${r.audit_chain.ok ? 'íntegra' : 'comprometida'}</span> (${r.audit_chain.entries} entradas)</p>
      <div class="table-wrap"><table class="data"><thead><tr><th>ID</th><th>Criterio</th><th>Umbral</th><th>Estado/mecanismo</th></tr></thead>
      <tbody>${r.criteria.map(c => `<tr><td><strong>${c.id}</strong></td><td>${esc(c.criterio)}</td><td>${esc(c.umbral)}</td><td class="muted">${esc(c.estado)}</td></tr>`).join('')}</tbody></table></div></div>`;
  } catch (e) { out.innerHTML = `<div class="notice notice--error">${esc(e.message)}</div>`; }
}

async function verifyAudit() {
  try { const r = await api.get('/api/reports/audit/verify');
    toast(r.ok ? `Cadena de auditoría íntegra (${r.entries} entradas).` : `Cadena comprometida en #${r.brokenAt}.`, r.ok ? 'ok' : 'error');
  } catch (e) { toast(e.message, 'error'); }
}

async function authorize() {
  try {
    await api.post('/api/admin/authorizations', { instrumentId: instId(), justification: document.getElementById('auth-just').value.trim() });
    toast('Autorización de exportación registrada (Oficial de Datos NNA).', 'ok');
  } catch (e) { toast(e.message, 'error'); }
}

async function exportDataset() {
  const out = document.getElementById('export-out');
  try {
    const { blob, sha, filename } = await api.download(`/api/reports/export?instrumentId=${instId()}`);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url);
    out.innerHTML = `<div class="notice notice--ok">Dataset descargado. SHA-256: <code class="kbd">${esc(sha)}</code></div>`;
  } catch (e) { out.innerHTML = `<div class="notice notice--error">${esc(e.message)}</div>`; }
}

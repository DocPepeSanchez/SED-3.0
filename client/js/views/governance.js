// Gobernanza, modelo de roles, máquina de estados y salvaguardas éticas (E5 §10, §11, §19).
import { api } from '../api.js';
import { esc, separator, goldLine } from '../ui.js';

export function governanceView() {
  return `<div id="gov-root">${separator('02', 'Gobernanza, roles y salvaguardas', 'Control de acceso basado en roles, máquina de estados del intento y salvaguardas éticas operativas.')}<div class="card center">Cargando…</div></div>`;
}

const SAFEGUARDS = [
  ['1 · Prohibición de uso en decisiones individuales de alto impacto', 'Sin certificación, promoción, ranking ni uso disciplinario (RN-SC-07).'],
  ['2 · Supervisión humana experta obligatoria', 'Las inferencias son insumo del juicio profesional, nunca su sustituto.'],
  ['3 · Consentimiento informado de tutores', 'Carta tipificada con propósito, datos, usos y derechos ARCO.'],
  ['4 · Minimización de PII y no reidentificación', 'Identidad por UUID; anonimización irreversible en exportaciones.'],
  ['5 · Prohibición de uso punitivo y de vigilancia', 'Evaluación diagnóstico-formativa, no sumativo-punitiva.'],
  ['6 · Auditoría inmutable y verificable', 'Bitácora append-only con cadena de hashes SHA-256.'],
  ['7 · Preservación del compromiso de pertinencia maya', 'Cohorte hispanohablante en POC; pertinencia maya en preproducción (Decisión A2).'],
];

export async function mountGovernance() {
  let rbac = { roles: [], permissions: {} }, fsm = { states: [], terminal: [], invariants: [] };
  try { rbac = await api.get('/api/catalog/rbac'); fsm = await api.get('/api/catalog/fsm'); } catch {}

  const root = document.getElementById('gov-root');
  const active = rbac.roles.filter(r => r.active_poc);
  const deferred = rbac.roles.filter(r => !r.active_poc);

  root.innerHTML = `
    ${separator('02', 'Gobernanza, roles y salvaguardas', 'Control de acceso basado en roles, máquina de estados del intento y salvaguardas éticas operativas.')}

    <div class="section-title"><h2>Roles activos en el POC (RBAC)</h2></div>
    <div class="grid grid-2">
      ${active.map(r => `<div class="role-card"><h4>${esc(r.name)} <span class="pill pill--ok">activo</span></h4>
        <p class="muted">${esc(r.description)}</p>
        <ul class="perm-list">${(rbac.permissions[r.id] || []).map(p => `<li><code class="kbd">${esc(p)}</code></li>`).join('')}</ul></div>`).join('')}
    </div>

    <div class="section-title"><h2>Roles diferidos a producción (E6)</h2></div>
    <div class="grid grid-3">
      ${deferred.map(r => `<div class="role-card"><h4 style="font-size:.98rem">${esc(r.name)} <span class="pill pill--muted">diferido</span></h4>
        <p class="muted" style="font-size:.84rem">${esc(r.description)}</p></div>`).join('')}
    </div>
    <p class="muted">El RBAC se complementa con restricciones contextuales <strong>ABAC</strong>: ventana de aplicación activa, pertenencia al propio intento, estado válido del intento y MFA para operaciones críticas en producción.</p>

    ${goldLine()}
    <div class="section-title"><h2>Máquina de estados del intento</h2></div>
    <div class="card stack">
      <div class="fsm-flow">
        ${fsm.states.map((s, i) => `<span class="fsm-state ${fsm.terminal.includes(s) ? 'terminal' : ''}">${esc(s)}</span>${i < fsm.states.length - 1 ? '<span class="fsm-arrow">›</span>' : ''}`).join('')}
      </div>
      <p class="muted">Estados terminales: ${fsm.terminal.map(t => `<span class="pill pill--berry">${esc(t)}</span>`).join(' ')}. Estados ortogonales de red y sincronización operan en paralelo (NETWORK_ONLINE/OFFLINE · SYNC_IDLE/PENDING/ERROR).</p>
      <h3>Invariantes verificables</h3>
      <div class="table-wrap"><table class="data"><thead><tr><th>ID</th><th>Invariante</th><th>Descripción</th></tr></thead>
      <tbody>${fsm.invariants.map(iv => `<tr><td><strong>${esc(iv.id)}</strong></td><td>${esc(iv.name)}</td><td class="muted">${esc(iv.desc)}</td></tr>`).join('')}</tbody></table></div>
    </div>

    ${separator('03', 'Salvaguardas éticas operativas', 'No son recomendaciones: son reglas vinculantes materializadas en el sistema (E5 §19).')}
    <div class="grid grid-2">
      ${SAFEGUARDS.map(([t, d]) => `<div class="card card--accent"><h4>${esc(t)}</h4><p class="muted">${esc(d)}</p></div>`).join('')}
    </div>`;
}

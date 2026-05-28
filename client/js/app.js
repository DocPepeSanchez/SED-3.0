// SPA del SED: router por hash + chrome institucional (barra berry, pie, navegación).
import { api } from './api.js';
import { store } from './store.js';
import { LOGO_SVG, footerHtml, esc } from './ui.js';
import { homeView } from './views/home.js';
import { studentLoginView, bindStudentLogin, adminLoginView, bindAdminLogin } from './views/login.js';
import { examView, mountExam } from './views/exam.js';
import { adminView, mountAdmin } from './views/admin.js';
import { reportsView, mountReports } from './views/reports.js';
import { governanceView, mountGovernance } from './views/governance.js';

export function navigate(path) { location.hash = '#' + path; }

const routes = {
  '/': { view: homeView },
  '/ingresar': { view: studentLoginView, mount: bindStudentLogin },
  '/admin/ingresar': { view: adminLoginView, mount: bindAdminLogin },
  '/evaluacion': { view: examView, mount: mountExam, role: 'ROLE_STUDENT' },
  '/admin': { view: adminView, mount: mountAdmin, role: 'ROLE_PILOT_ADMIN' },
  '/reportes': { view: reportsView, mount: mountReports, role: 'ROLE_PILOT_ADMIN' },
  '/gobernanza': { view: governanceView, mount: mountGovernance },
  '/salir': { action: doLogout },
};

async function doLogout() {
  try { await api.post('/api/auth/logout', {}); } catch {}
  store.clear();
  navigate('/');
}

function chromeNav() {
  const u = store.user;
  let links = `<a href="#/" data-path="/">Inicio</a><a href="#/gobernanza" data-path="/gobernanza">Gobernanza</a>`;
  if (store.isStudent()) links += `<a href="#/evaluacion" data-path="/evaluacion">Mi evaluación</a>`;
  if (store.isAdmin()) links += `<a href="#/admin" data-path="/admin">Panel</a><a href="#/reportes" data-path="/reportes">Reportes</a>`;
  const right = u
    ? `<span class="topbar__user">${esc(u.label || u.username || '')} <span class="pill pill--gold">${roleShort(u.role)}</span></span><a href="#/salir" data-path="/salir">Salir</a>`
    : `<a href="#/ingresar" data-path="/ingresar">Estudiante</a><a href="#/admin/ingresar" data-path="/admin/ingresar">Admin</a>`;
  return `${links}${right}`;
}
function roleShort(r) { return r === 'ROLE_PILOT_ADMIN' ? 'Admin piloto' : r === 'ROLE_STUDENT' ? 'Estudiante' : r; }

function renderChrome() {
  return `
  <a href="#main" class="skip-link">Saltar al contenido</a>
  <header class="topbar"><div class="topbar__inner">
    <a class="brand-mark" href="#/">
      <span class="brand-mark__logo">${LOGO_SVG}</span>
      <span><span class="brand-mark__title">SED</span><br><span class="brand-mark__sub">Evaluación Adaptativa Multi-Etapa</span></span>
    </a>
    <nav aria-label="Navegación principal" id="main-nav">${chromeNav()}</nav>
  </div></header>
  <main id="main"><div class="container" id="view"></div></main>
  ${footerHtml()}`;
}

function currentRoute() {
  const path = location.hash.replace(/^#/, '') || '/';
  return { path, def: routes[path] };
}

async function render() {
  const appEl = document.getElementById('app');
  if (!appEl.dataset.chrome) { appEl.innerHTML = renderChrome(); appEl.dataset.chrome = '1'; }
  // refrescar nav según sesión
  const nav = document.getElementById('main-nav');
  if (nav) nav.innerHTML = chromeNav();

  const { path, def } = currentRoute();
  const view = document.getElementById('view');

  if (!def) { view.innerHTML = `<div class="card notice notice--warn">Página no encontrada.</div>`; return; }
  if (def.action) { def.action(); return; }

  // Guard de rol
  if (def.role && store.user?.role !== def.role) {
    if (!store.user) { navigate(def.role === 'ROLE_PILOT_ADMIN' ? '/admin/ingresar' : '/ingresar'); return; }
    view.innerHTML = `<div class="card notice notice--error">Tu rol no tiene acceso a esta sección.</div>`;
    return;
  }

  view.innerHTML = def.view();
  // marcar activo
  document.querySelectorAll('#main-nav a').forEach(a => a.classList.toggle('active', a.dataset.path === path));
  if (def.mount) { try { await def.mount(); } catch (e) { console.error(e); } }
  window.scrollTo(0, 0);
}

async function boot() {
  // Restaurar sesión si hay refresh token vigente.
  try {
    if (await api.refresh()) {
      const me = await api.get('/api/auth/me');
      store.user = me.user;
    }
  } catch {}
  window.addEventListener('hashchange', render);
  render();

  // Registrar service worker (offline-first).
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
}

boot();

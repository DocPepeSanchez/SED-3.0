// Ingreso de estudiante (token prefirmado, WCAG 2.2 §3.3.8) y administrativo.
import { api } from '../api.js';
import { store } from '../store.js';
import { esc, toast } from '../ui.js';
import { navigate } from '../app.js';

export function studentLoginView() {
  return `
  <div class="exam-shell">
    <div class="card card--accent stack">
      <h2>Ingreso de estudiante</h2>
      <p class="muted">Escribe el <strong>token de acceso</strong> que te entregó la persona aplicadora.
      No necesitas usuario ni contraseña ni resolver acertijos (autenticación accesible, WCAG 2.2 §3.3.8).</p>
      <form id="student-form" class="stack" autocomplete="off">
        <div class="field">
          <label for="token">Token de acceso</label>
          <input id="token" name="token" class="token-input" type="text" inputmode="latin"
                 placeholder="XXXXX-XXXXX" maxlength="11" aria-describedby="token-hint" required>
          <div class="hint" id="token-hint">Ejemplo de formato: ABCDE-12345. Mayúsculas y números.</div>
        </div>
        <div id="student-error" role="alert" aria-live="assertive"></div>
        <button class="btn btn--primary btn--lg" type="submit">Entrar a mi evaluación</button>
      </form>
    </div>
  </div>`;
}

export function bindStudentLogin() {
  const form = document.getElementById('student-form');
  if (!form) return;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = document.getElementById('student-error');
    errBox.innerHTML = '';
    const token = document.getElementById('token').value.trim();
    try {
      const r = await api.post('/api/auth/student', { token });
      store.setSession(r.accessToken, r.user, r.instrumentId);
      toast('Acceso correcto. ¡Bienvenida(o)!', 'ok');
      navigate('/evaluacion');
    } catch (err) {
      errBox.innerHTML = `<div class="notice notice--error">${esc(err.message || 'No fue posible ingresar.')}</div>`;
    }
  });
}

export function adminLoginView() {
  return `
  <div class="exam-shell">
    <div class="card card--gold stack">
      <h2>Acceso administrativo</h2>
      <p class="muted">Para roles operativos del POC (Administrador piloto). Acceso con credenciales.</p>
      <form id="admin-form" class="stack">
        <div class="field"><label for="username">Usuario</label>
          <input id="username" name="username" type="text" autocomplete="username" required></div>
        <div class="field"><label for="password">Contraseña</label>
          <input id="password" name="password" type="password" autocomplete="current-password" required></div>
        <div id="admin-error" role="alert" aria-live="assertive"></div>
        <button class="btn btn--primary btn--lg" type="submit">Ingresar</button>
        <p class="hint">Demo: <code class="kbd">admin</code> / <code class="kbd">sed.2024</code></p>
      </form>
    </div>
  </div>`;
}

export function bindAdminLogin() {
  const form = document.getElementById('admin-form');
  if (!form) return;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = document.getElementById('admin-error');
    errBox.innerHTML = '';
    try {
      const r = await api.post('/api/auth/admin', {
        username: document.getElementById('username').value.trim(),
        password: document.getElementById('password').value,
      });
      store.setSession(r.accessToken, r.user);
      toast('Sesión administrativa iniciada.', 'ok');
      navigate('/admin');
    } catch (err) {
      errBox.innerHTML = `<div class="notice notice--error">${esc(err.message || 'Credenciales inválidas.')}</div>`;
    }
  });
}

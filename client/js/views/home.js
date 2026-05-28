// Portada de bienvenida — lenguaje claro para estudiantes y docentes.
import { esc, separator, goldLine } from '../ui.js';

export function homeView() {
  return `
    <section class="cover" aria-labelledby="cover-title">
      <div class="cover__kicker">Sistema de Evaluacion - Yucatan · Piloto Etapa 1</div>
      <h1 id="cover-title">Bienvenido a la plataforma de evaluacion SED</h1>
      <p class="cover__lead">Aqui puedes presentar tu evaluacion de forma sencilla y segura, aunque no tengas internet estable. Solo necesitas el <strong>token de acceso</strong> que te dio tu docente o aplicador.</p>
      <div class="cover__actions">
        <a class="btn btn--gold btn--lg" href="#/ingresar">Soy estudiante — Ingresar</a>
        <a class="btn btn--ghost-light btn--lg" href="#/admin/ingresar">Soy docente / Administrador</a>
      </div>
    </section>

    <section class="section" aria-labelledby="info-estudiante">
      <h2 id="info-estudiante">¿Que hago aqui si soy estudiante?</h2>
      <div class="grid grid-3">
        <div class="card card--accent">
          <h3>1. Recibe tu token</h3>
          <p class="muted">Tu docente o aplicador te dara un codigo de acceso (token). No necesitas usuario ni contrasena.</p>
        </div>
        <div class="card card--accent">
          <h3>2. Presenta tu evaluacion</h3>
          <p class="muted">Responde las preguntas en tres momentos: primero escribes tu respuesta, luego eliges entre opciones y finalmente dices como resolviste el problema.</p>
        </div>
        <div class="card card--accent">
          <h3>3. Listo</h3>
          <p class="muted">Al terminar, tus respuestas se envian automaticamente. Si no hay internet, se guardan y se mandan en cuanto se recupere la conexion.</p>
        </div>
      </div>
    </section>

    ${goldLine()}

    <section class="section" aria-labelledby="info-docente">
      <h2 id="info-docente">¿Que hago aqui si soy docente o aplicador?</h2>
      <div class="grid grid-3">
        <div class="card">
          <h3>Genera tokens</h3>
          <p class="muted">Desde el Panel de administrador puedes generar los codigos de acceso para tus estudiantes. Cada token es de un solo uso y tiene vigencia limitada.</p>
        </div>
        <div class="card">
          <h3>Aplica la evaluacion</h3>
          <p class="muted">Comparte el token a cada estudiante al inicio de la sesion. No necesitan crear cuentas ni recordar contrasenas.</p>
        </div>
        <div class="card">
          <h3>Consulta resultados</h3>
          <p class="muted">Una vez que los estudiantes terminan, puedes ver los reportes desde la seccion de Reportes en el menu.</p>
        </div>
      </div>
      <p class="muted" style="margin-top:1rem;"><strong>¿Eres docente y no tienes acceso al panel?</strong> Pide a tu coordinador o administrador que te asigne un rol. El acceso para docentes estara disponible en la siguiente etapa del piloto.</p>
    </section>

    ${goldLine()}

    <section class="section" aria-labelledby="info-roles">
      <h2 id="info-roles">Roles disponibles en este piloto</h2>
      <div class="grid grid-2">
        <div class="card card--gold">
          <h3>Estudiante (activo)</h3>
          <p class="muted">Ingresa con un token de acceso y presenta su evaluacion. Sin usuario ni contrasena.</p>
        </div>
        <div class="card card--gold">
          <h3>Administrador piloto (activo)</h3>
          <p class="muted">Gestiona la sesion: genera tokens, revisa reportes y supervisa el avance del grupo.</p>
        </div>
        <div class="card">
          <h3>Docente (proximamente)</h3>
          <p class="muted">Podra crear y asignar evaluaciones a sus grupos desde su propio acceso. Disponible en la Etapa 2.</p>
        </div>
        <div class="card">
          <h3>Supervisor (proximamente)</h3>
          <p class="muted">Acceso de solo lectura para autoridades educativas. Disponible en la Etapa 2.</p>
        </div>
      </div>
    </section>
  `;
}

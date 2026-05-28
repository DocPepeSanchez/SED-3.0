// Portada institucional (formato manual de presentaciones, p.64) + visión general.
import { esc, separator, goldLine } from '../ui.js';

export function homeView() {
  return `
  <section class="cover" aria-labelledby="cover-title">
    <div class="cover__kicker">Expediente Técnico · Estudio de Factibilidad — Etapa 1</div>
    <h1 id="cover-title">Sistema de Evaluación Adaptativa Multi-Etapa</h1>
    <p class="cover__lead">Plataforma de evaluación diagnóstico-formativa con modelo Multi-Stage Testing híbrido,
      flujo cognitivo de tres pasos, operación <strong>offline-first</strong> y accesibilidad WCAG 2.2 AA.
      Soberanía tecnológica del Estado de Yucatán.</p>
    <div class="cover__actions">
      <a class="btn btn--gold btn--lg" href="#/ingresar">Ingresar como estudiante</a>
      <a class="btn btn--ghost-light btn--lg" href="#/admin/ingresar">Acceso administrativo</a>
    </div>
    <div class="cover__seal" aria-hidden="true"></div>
  </section>

  ${separator('01', 'Modelo evaluativo del SED', 'Triangulación cognitiva por reactivo: producción (1A), reconocimiento (1B) y autorreporte procedimental (1C), interpretados con el marco Facione · Pintrich · Anderson-Krathwohl.')}

  <div class="section-title"><h2>Capacidades de la plataforma</h2></div>
  <div class="grid grid-3">
    <div class="card card--accent"><h3>Flujo de tres pasos</h3><p class="muted">Cada reactivo captura evidencia generativa, discriminativa y procedimental con commit transaccional ACID atómico (INV-02/03).</p></div>
    <div class="card card--accent"><h3>Offline-first</h3><p class="muted">Descarga preventiva del módulo, persistencia local en IndexedDB y sincronización diferida idempotente. Equidad ante conectividad heterogénea.</p></div>
    <div class="card card--accent"><h3>Máquina de estados</h3><p class="muted">Autómata finito determinista con 12 estados, transiciones controladas y recuperación exacta tras interrupción (INV-05).</p></div>
    <div class="card card--gold"><h3>RBAC + ABAC</h3><p class="muted">Roles activos en POC (estudiante, administrador piloto) y diferidos; restricciones contextuales por ventana, pertenencia y estado.</p></div>
    <div class="card card--gold"><h3>Auditoría inmutable</h3><p class="muted">Bitácora append-only con cadena de hashes SHA-256 verificable (INV-06 / RN-AU).</p></div>
    <div class="card card--gold"><h3>Protección de NNA</h3><p class="muted">Minimización por diseño, consentimiento de tutores, anonimización irreversible y prohibición de usos de alto impacto (Salvaguardas 1–7).</p></div>
  </div>

  ${goldLine()}

  <div class="grid grid-2">
    <div class="card">
      <h3>Marco normativo</h3>
      <p class="muted">ISO/IEC 25010:2023 · ISO/IEC 27001/27002:2022 · WCAG 2.2 AA · OWASP Top 10:2021 ·
      Plan 2022 NEM (Educación Básica) · MCCEMS Acuerdo 21/08/25 (Media Superior) · LGPDPPSO e interés superior de la niñez.</p>
    </div>
    <div class="card">
      <h3>Alcance del POC (Etapa 1)</h3>
      <p class="muted">Hasta 500 usuarios registrados, 100 sesiones sincrónicas, validación documental sin TRI (Decisión A1),
      cohorte hispanohablante (Decisión A2). Conoce el detalle en <a href="#/gobernanza">Gobernanza y modelo</a>.</p>
    </div>
  </div>`;
}

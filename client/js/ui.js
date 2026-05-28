// Helpers de UI y componentes de marca institucional.

// Escapado HTML seguro.
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Atajo de creación de elementos desde HTML.
export function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

// Logo SVG institucional (sello berry/dorado, sin dependencias externas).
export const LOGO_SVG = `
<svg viewBox="0 0 48 48" width="26" height="26" role="img" aria-label="SED">
  <circle cx="24" cy="24" r="22" fill="none" stroke="#970E48" stroke-width="3"/>
  <path d="M14 30c4 2 8 2 10-1s-2-5-6-6 0-7 6-6 6 4 6 4" fill="none" stroke="#C2995C" stroke-width="3" stroke-linecap="round"/>
  <circle cx="24" cy="24" r="3" fill="#970E48"/>
</svg>`;

// Diapositiva separadora (fondo berry + acentos dorados).
export function separator(num, title, desc) {
  return `<section class="separator"><div class="separator__num">${esc(num)}</div>
    <h2>${esc(title)}</h2><p>${esc(desc)}</p></section>`;
}

// Línea dorada decorativa.
export const goldLine = () => `<hr class="gold-line" aria-hidden="true">`;

// Aviso/toast efímero.
export function toast(msg, kind = 'info') {
  const el = h(`<div class="notice notice--${kind}" role="status" style="position:fixed;right:16px;bottom:16px;max-width:340px;z-index:200;box-shadow:var(--shadow-lg)">${esc(msg)}</div>`);
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

// Pie de página institucional.
export function footerHtml() {
  return `<footer class="footer"><div class="container footer__inner">
    <div><strong>Renacimiento Maya / Yucatán 2024–2030</strong> · Sistema de Evaluación Adaptativa Multi-Etapa (SED)</div>
    <div class="pantone">Berry/Magenta · Pantone 7641 C &nbsp;|&nbsp; Dorado · Pantone 7562 C</div>
  </div></footer>`;
}

export function fmtTime(sec) {
  if (sec < 0) sec = 0;
  const m = Math.floor(sec / 60), s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

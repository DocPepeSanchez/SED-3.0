# Dr. Henry Dentista — Landing page

Landing page de una sola página, disruptiva y enfocada en **generación de citas** para
odontología especializada (implantes, estética dental y salud periodontal) en Mérida, Yucatán.

100 % autocontenida: HTML + CSS + JS vanilla, sin build ni dependencias.

## Ver la página

Abre `landing/index.html` en el navegador, o sírvela localmente:

```bash
cd landing
python3 -m http.server 8080   # → http://localhost:8080
```

## Estructura

```
landing/
├── index.html      # Estructura y contenido
├── css/styles.css  # Diseño (paleta, layout, animaciones, responsive)
└── js/main.js      # Interacciones + motor de citas
```

## Secciones

1. **Barra de anuncio** — promoción (valoración sin costo), cerrable.
2. **Navbar** sticky con menú móvil, botón *Llamar* y *Agendar*.
3. **Hero** — título, propuesta de valor, doble CTA (Agendar / WhatsApp) y métricas de confianza.
4. **Marquee** de distintivos técnicos (CBCT, cirugía guiada, etc.).
5. **Intro** — “Odontología con especialistas”.
6. **Servicios** — 3 tarjetas: Implantes, Estética, Salud Periodontal.
7. **Por qué elegirnos** — 4 diferenciadores.
8. **Proceso** — 4 pasos.
9. **Antes / Después** — comparador interactivo (arrastrable).
10. **Testimonios**.
11. **Agenda tu valoración** — formulario validado + WhatsApp directo + llamar.
12. **FAQ** — acordeón.
13. **CTA final** — Agendar por WhatsApp / Cómo llegar (Google Maps).
14. **Footer** — dirección, horario, contacto, redes, legales.
15. **Flotantes** — botón WhatsApp y volver arriba.
16. **Cookies** — banner + modal de preferencias (necesarias, funcionales, analíticas, publicidad).
17. **Aviso de privacidad** — modal (texto de ejemplo, sustituir por el definitivo).

## Motor de generación de citas

El formulario **valida** los datos y arma un mensaje con toda la información del paciente
(nombre, teléfono, correo, tratamiento, día y horario preferido, nota) que se envía por
**WhatsApp** con un clic. No requiere backend.

## Personalización rápida

| Qué | Dónde |
|-----|-------|
| Número de WhatsApp | `js/main.js` → `CONFIG.whatsapp` (formato `52999…`, sin `+`) |
| Teléfono para llamadas | `index.html` → enlaces `tel:` |
| Dirección / mapa | `index.html` → footer y enlaces `maps.google.com` |
| Colores de marca | `css/styles.css` → variables `:root` (`--teal-*`, `--coral`, `--gold`) |
| Textos, precios, servicios | `index.html` |
| Aviso de privacidad | `index.html` → `#privacyModal` |

> Sustituye los datos de contacto de ejemplo (`529990000000`, `999 000 0000`) por los reales
> antes de publicar.

# SED · Sistema de Evaluación Adaptativa Multi-Etapa — Plataforma POC (Etapa 1)

> **Renacimiento Maya / Yucatán 2024–2030** · Expediente Técnico — Estudio de Factibilidad
> Implementación funcional en línea de los entregables **E4 (Arquitectura)** y **E5 (Flujos funcionales)**.

Plataforma web de evaluación diagnóstico-formativa con **modelo Multi-Stage Testing híbrido**,
**flujo cognitivo de tres pasos por reactivo**, operación **offline-first**, **RBAC + ABAC**,
**bitácora inmutable** y **accesibilidad WCAG 2.2 AA**.

La plataforma es **100 % autocontenida**: se ejecuta sólo con Node.js ≥ 22.5 usando módulos nativos
(`node:sqlite`, `node:http`, `node:crypto`). **Sin dependencias externas, sin `npm install`, sin servidor de BD aparte.**

---

## Paleta cromática e identidad institucional

| Token | Valor | Uso |
|------|-------|-----|
| Berry / Magenta | `#970E48` (Pantone 7641 C) | Barra superior, encabezados, acentos principales |
| Dorado | `#C2995C` (Pantone 7562 C) | Líneas decorativas, separadores, acentos |
| Off-white | `#EFEDEA` | Fondo principal |
| Crema | `#E2DED7` | Fondo alterno |
| Texto oscuro | `#2B2622` | Conforme a lineamientos institucionales |

Elementos de marca implementados: barra superior berry con línea dorada, líneas doradas decorativas,
**pie de página institucional** “Renacimiento Maya / Yucatán 2024–2030”, **diapositivas separadoras**
(fondo berry + acentos dorados), **portada y cierre** según formato del manual (p. 64). Tipografía
**Calibri** (opción más cercana a Lato, tipografía complementaria del manual).

---

## Puesta en marcha

```bash
# 1) Poblar la base de datos con datos de demostración (bancos, reactivos, admin, instrumento)
npm run reset

# 2) Iniciar la plataforma en línea
npm start
#  → http://localhost:3000
```

### Credenciales de demostración

- **Administrador piloto** → usuario `admin` · contraseña `sed.2024`
- **Estudiantes** → el comando `npm run reset` imprime 3 tokens de acceso de un solo uso.
  También puedes generar más tokens desde el panel administrativo.

---

## Roles y permisos (RBAC + ABAC)

**Activos en POC:** `ROLE_STUDENT`, `ROLE_PILOT_ADMIN`.
**Diferidos a producción (E6):** docente, director, supervisor, autor, revisor, psicómetra,
auditor externo, soporte técnico, oficial de transparencia.

El control RBAC se complementa con restricciones contextuales **ABAC**: ventana de aplicación activa,
pertenencia al propio intento, estado válido del intento y MFA para operaciones críticas en producción.
Consulta la matriz completa en la sección **Gobernanza** de la plataforma.

---

## Flujo cognitivo de tres pasos

Cada reactivo captura tres evidencias y se persiste como **unidad atómica ACID** (INV-02 / INV-03):

1. **Paso 1A — Producción** (texto abierto, evidencia generativa) + telemetría conductual.
2. **Paso 1B — Reconocimiento** (opciones aleatorizadas Fisher-Yates seedadas por `intent_id`, evidencia discriminativa).
3. **Paso 1C — Autorreporte procedimental** (estrategia + justificación opcional, evidencia procedimental).

La calificación del 1B es determinista; la del 1C evalúa aptitud procedimental; la del **1A se difiere**
(Decisión B3, `PENDING_REVIEW`). La reportería organiza la evidencia por **Facione**, **Anderson-Krathwohl**
y **dimensión curricular**, con marca de confianza interpretativa y patrones P1–P8.

---

## Características técnicas destacadas

- **Offline-first**: descarga preventiva del módulo, persistencia en **IndexedDB**, **Service Worker**,
  cola de sincronización **idempotente** (`sync_event_id` único, INV-04) con backoff exponencial.
- **Máquina de estados** de 12 estados + estados ortogonales de red/sincronización (E5 §11).
- **Recuperación exacta** tras interrupción (INV-05): el intento se rehidrata en el paso preciso.
- **Bitácora inmutable** append-only con **cadena de hashes SHA-256** verificable (INV-06 / RN-AU).
- **Exportación anonimizada** CSV (UTF-8 con BOM) con hash SHA-256 y **autorización del Oficial de Datos NNA** (RN-EX).
- **Seguridad**: JWT HS256 + refresh rotatorio (cookie HttpOnly), scrypt para contraseñas,
  no-borrado físico, cabeceras de seguridad, validación server-side.

---

## Estructura del proyecto

```
server/            Backend Node nativo (API + servicio de la SPA)
  db/              Esquema SQL, conexión, data seeding
  lib/             jwt, password, crypto, rng (Fisher-Yates), audit (chain-hash), http
  domain/          rbac, fsm (máquina de estados), scoring (motor evaluativo)
  routes/          auth, intents (flujo 3 pasos), admin, reports, catalog
  middleware/      auth (JWT + RBAC/ABAC)
client/            SPA institucional (JavaScript vanilla, sin build)
  css/             tokens (paleta/tipografía) + componentes de marca
  js/              api, store, idb, sync, ui + views/
  sw.js            Service Worker offline-first
docs/              Trazabilidad a E4/E5
```

Consulta **[`docs/TRAZABILIDAD.md`](docs/TRAZABILIDAD.md)** para el mapeo entre requisitos del
expediente (ADR, invariantes, reglas de negocio, criterios EX, salvaguardas) y su implementación.

---

## Notas de alcance (POC, Etapa 1)

Conforme a las decisiones del expediente: validación documental **sin TRI** (A1), cohorte
**hispanohablante** (A2), ensamblado fijo **sin adaptatividad dinámica** (B1), calificación del
**1A diferida** sin NLP (B3), sin integración con sistemas SEGEY/CEEEY (B2). El modelo de datos
usa **SQLite** (`node:sqlite`) por portabilidad del POC; el expediente proyecta **MariaDB 10.11 LTS**
para producción (migración sin retrabajo del dominio).

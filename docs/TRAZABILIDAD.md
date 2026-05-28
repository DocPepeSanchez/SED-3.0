# Trazabilidad — Requisitos del expediente → Implementación

Mapeo entre los entregables **E4 (Arquitectura)** y **E5 (Flujos funcionales)** y los artefactos de código.

## Decisiones arquitectónicas (E4 §8)

| ADR | Decisión | Implementación |
|-----|----------|----------------|
| ADR-01 | Monolito modular hexagonal (dominio/aplicación/infraestructura) | Separación `server/domain` · `server/routes` · `server/lib`/`db` |
| ADR-02 | Modelo MST híbrido | Ensamblado fijo (`instruments` + `instrument_items`) + triangulación por reactivo |
| ADR-03 | Marco cognitivo Facione/Pintrich/Anderson-Krathwohl | Triple coordenada en `items` (`facione_skill`, `ak_process_level`, `ak_knowledge_type`) + `pintrich_component` en estrategias |
| ADR-04 | Paso 1B como reconocimiento objetivo (no autoevaluación) | `item_options` + calificación determinista `responses_step_b.is_correct` |
| ADR-05 | Bancos duales independientes | `banks` BANK_A / BANK_B; regla anti-mezcla (RN-BA-04/RN-BB-04) en `createInstrument` |
| ADR-07 | Decisión A2 (cohorte hispanohablante) | Salvaguarda 7; cohorte demostrativa en seed |
| ADR-09/10 | Persistencia local + sincronización diferida idempotente | `client/js/idb.js`, `client/js/sync.js`, `sync_queue` |

## Máquina de estados e invariantes (E5 §11)

| Artefacto | Implementación |
|-----------|----------------|
| 12 estados nucleares + terminales | `server/domain/fsm.js` (`STATES`, `TERMINAL`, `TRANSITIONS`) |
| Estados ortogonales red/sync | `client/js/sync.js` (`NETWORK`, `SYNC`), SyncIndicator en `exam.js` |
| INV-01 No regresión | `UNIQUE(intent_id,item_id)` en `responses_step_*` |
| INV-02/03 Completitud + atomicidad | Transacción `BEGIN/COMMIT/ROLLBACK` en `submitItem` |
| INV-04 Idempotencia | `sync_queue.sync_event_id` PRIMARY KEY; chequeo de duplicado |
| INV-05 Recuperación exacta | `idb.saveIntent/loadIntent` + rehidratación en `mountExam` |
| INV-06 Inmutabilidad de auditoría | `server/lib/audit.js` (append-only + chain-hash SHA-256) |

## RBAC / ABAC (E5 §10)

- Roles y matriz de permisos: `server/domain/rbac.js`.
- Aplicación: `server/middleware/auth.js` (`requireAuth(handler, permission)`).
- ABAC contextual: ventana activa, pertenencia y estado del intent en `routes/intents.js`.

## Reglas de negocio (E5 §14) — muestras implementadas

| Regla | Implementación |
|-------|----------------|
| RN-TR-02 (auditoría de operaciones críticas) | `appendAudit(...)` en cada ruta sensible |
| RN-TR-04 (no borrado físico) | `status`/`deleted_at`; sin `DELETE` de entidades |
| RN-MT-02 (orden fijo 1A→1B→1C) | FSM + flujo del cliente |
| RN-MT-03 (Fisher-Yates seedado) | `server/lib/rng.js` + `buildInstrumentConfig` |
| RN-MT-04 (prohibición de pegado en 1A) | `paste` deshabilitado en `exam.js` |
| RN-MT-05 (autoguardado del borrador) | `idb.saveDraft` en cada input del 1A |
| RN-SC-01/02/03 (scoring 1B/1C/1A) | `routes/intents.js` + `domain/scoring.js` |
| RN-SC-07 (sin decisiones individuales) | Sin endpoint de puntuación individual al estudiante |
| RN-SY-01..04 (sincronización) | `client/js/sync.js` + `sync_queue` |
| RN-EX-01..06 (exportación) | `routes/reports.js` `exportDataset` + `export_authorizations` |
| RN-AU-01/02/05 (auditoría) | `server/lib/audit.js` (`appendAudit`, `verifyAuditChain`) |

## Algoritmos del motor (E5 §15)

- Elegibilidad → `initIntent`. Fisher-Yates → `lib/rng.js`. Calificación 1B/1C → `submitItem`.
- Preservación diferida del 1A → `status='PENDING_REVIEW'`. Reportería diagnóstica → `domain/scoring.js`.

## Patrones inferenciales (E5 §16)

`inferPattern()` en `domain/scoring.js` implementa P1–P8 con marca de confianza; variantes `P*`
cuando el 1A está pendiente de revisión (POC).

## Criterios de éxito (E5 §20)

Reporte R-2 (`/api/reports/success`) enumera EX-01…EX-10 con umbrales y mecanismos. La integridad
de auditoría (insumo de EX-08/EX-10) se verifica con `/api/reports/audit/verify`.

## Salvaguardas éticas (E5 §19)

Materializadas como reglas técnicas: minimización (UUID), consentimiento (`consents`),
anonimización irreversible (export), prohibición de uso individual (sin endpoint de score individual),
auditoría inmutable, y preservación del compromiso de pertinencia maya. Visibles en la vista *Gobernanza*.

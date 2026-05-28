-- =====================================================================
-- SED · Sistema de Evaluación Adaptativa Multi-Etapa
-- Modelo de datos lógico (E4 §11) · POC Etapa 1
-- Política de NO BORRADO FÍSICO (RN-TR-04): soft delete por status/deleted_at
-- Bitácora append-only con chain-hash (INV-06 / RN-AU-01/02)
-- =====================================================================

PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

-- ----- Roles (RBAC, E5 §10) -----
CREATE TABLE IF NOT EXISTS roles (
  id          TEXT PRIMARY KEY,            -- ROLE_STUDENT, ROLE_PILOT_ADMIN, ...
  name        TEXT NOT NULL,
  active_poc  INTEGER NOT NULL DEFAULT 0,  -- 1 = activo en POC; 0 = diferido a producción (E6)
  description TEXT
);

-- ----- Usuarios -----
-- Minimización por diseño (RN-TR-05): identidad por UUID, sin CURP ni nombre real obligatorio.
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,          -- UUID
  role_id       TEXT NOT NULL REFERENCES roles(id),
  username      TEXT UNIQUE,               -- sólo para roles administrativos
  password_hash TEXT,                      -- scrypt (Argon2id en producción)
  display_label TEXT,                      -- etiqueta no identificadora (p.ej. "Estudiante 042")
  cohort        TEXT,                      -- cohorte del POC
  status        TEXT NOT NULL DEFAULT 'ACTIVE',  -- ACTIVE | DISABLED
  created_at    TEXT NOT NULL,
  deleted_at    TEXT
);

-- ----- Tokens prefirmados de un solo uso (estudiantes, WCAG 2.2 3.3.8) -----
CREATE TABLE IF NOT EXISTS access_tokens (
  token        TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id),
  instrument_id TEXT REFERENCES instruments(id),
  consumed_at  TEXT,                       -- NULL = no consumido
  expires_at   TEXT NOT NULL,
  created_at   TEXT NOT NULL,
  created_by   TEXT REFERENCES users(id)
);

-- ----- Refresh tokens rotatorios -----
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id),
  token_hash  TEXT NOT NULL,
  revoked     INTEGER NOT NULL DEFAULT 0,
  expires_at  TEXT NOT NULL,
  created_at  TEXT NOT NULL
);

-- ----- Bancos duales (ADR-05) -----
CREATE TABLE IF NOT EXISTS banks (
  id          TEXT PRIMARY KEY,            -- BANK_A | BANK_B
  name        TEXT NOT NULL,
  level       TEXT NOT NULL,               -- 'EDUCACION_BASICA' | 'EDUCACION_MEDIA_SUPERIOR'
  framework   TEXT NOT NULL,               -- 'Plan 2022 NEM' | 'MCCEMS Acuerdo 21/08/25'
  description TEXT
);

-- ----- Reactivos (items) con triple coordenada cognitiva (E5 §7.2.4) -----
CREATE TABLE IF NOT EXISTS items (
  id                 TEXT PRIMARY KEY,
  bank_id            TEXT NOT NULL REFERENCES banks(id),
  stem               TEXT NOT NULL,        -- enunciado
  context            TEXT,                 -- material/contexto asociado
  step_a_max_chars   INTEGER NOT NULL DEFAULT 1000,
  -- triple coordenada cognitiva
  facione_skill      TEXT NOT NULL,        -- interpretacion|analisis|evaluacion|inferencia|explicacion|autorregulacion
  ak_process_level   INTEGER NOT NULL,     -- 1..6 (recordar..crear)
  ak_knowledge_type  TEXT NOT NULL,        -- factual|conceptual|procedimental|metacognitivo
  -- alineación curricular
  curriculum_alignment TEXT,               -- campo formativo / recurso sociocognitivo, etc.
  curriculum_detail  TEXT,                 -- contenido / PDA / UAC
  status             TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at         TEXT NOT NULL,
  deleted_at         TEXT
);

-- Opciones del Paso 1B (reconocimiento) -----
CREATE TABLE IF NOT EXISTS item_options (
  id          TEXT PRIMARY KEY,
  item_id     TEXT NOT NULL REFERENCES items(id),
  label       TEXT NOT NULL,
  is_correct  INTEGER NOT NULL DEFAULT 0,
  ordinal     INTEGER NOT NULL DEFAULT 0
);

-- Estrategias del Paso 1C (autorreporte procedimental) -----
CREATE TABLE IF NOT EXISTS item_strategies (
  id                TEXT PRIMARY KEY,
  item_id           TEXT NOT NULL REFERENCES items(id),
  label             TEXT NOT NULL,
  procedurally_apt  INTEGER NOT NULL DEFAULT 0,
  pintrich_component TEXT,                 -- estrategia|tarea|self|planificacion|monitoreo|control|reflexion
  ordinal           INTEGER NOT NULL DEFAULT 0
);

-- ----- Instrumentos (ensamblado fijo, Decisión B1) + ventana evaluativa -----
CREATE TABLE IF NOT EXISTS instruments (
  id              TEXT PRIMARY KEY,
  bank_id         TEXT NOT NULL REFERENCES banks(id),
  title           TEXT NOT NULL,
  description     TEXT,
  time_limit_min  INTEGER NOT NULL DEFAULT 60,
  allow_manual_close INTEGER NOT NULL DEFAULT 1,
  window_start    TEXT,                    -- ISO; ventana de aplicación (ABAC)
  window_end      TEXT,
  status          TEXT NOT NULL DEFAULT 'DRAFT',  -- DRAFT | ACTIVE | CLOSED
  cohort          TEXT,
  created_at      TEXT NOT NULL,
  created_by      TEXT REFERENCES users(id)
);

-- Reactivos que componen un instrumento (ensamblado fijo) -----
CREATE TABLE IF NOT EXISTS instrument_items (
  instrument_id TEXT NOT NULL REFERENCES instruments(id),
  item_id       TEXT NOT NULL REFERENCES items(id),
  ordinal       INTEGER NOT NULL,
  PRIMARY KEY (instrument_id, item_id)
);

-- ----- Intentos (máquina de estados, E5 §11) -----
CREATE TABLE IF NOT EXISTS intents (
  id             TEXT PRIMARY KEY,         -- intent_id (semilla Fisher-Yates)
  user_id        TEXT NOT NULL REFERENCES users(id),
  instrument_id  TEXT NOT NULL REFERENCES instruments(id),
  state          TEXT NOT NULL DEFAULT 'EXAM_INITIALIZED',
  current_ordinal INTEGER NOT NULL DEFAULT 0,
  started_at     TEXT,                     -- marca de inicio del primer reactivo (RN-MT-09)
  finalized_at   TEXT,
  deadline_at    TEXT,                     -- started_at + time_limit
  terminal_reason TEXT,                    -- por qué se cerró (abandono, expiración)
  created_at     TEXT NOT NULL,
  UNIQUE (user_id, instrument_id)
);

-- ----- Respuestas Paso 1A (producción, evidencia generativa) -----
CREATE TABLE IF NOT EXISTS responses_step_a (
  id            TEXT PRIMARY KEY,
  intent_id     TEXT NOT NULL REFERENCES intents(id),
  item_id       TEXT NOT NULL REFERENCES items(id),
  response_text TEXT NOT NULL,
  char_count    INTEGER NOT NULL DEFAULT 0,
  edits_count   INTEGER NOT NULL DEFAULT 0,
  time_seconds  INTEGER NOT NULL DEFAULT 0,
  pauses_count  INTEGER NOT NULL DEFAULT 0,
  status        TEXT NOT NULL DEFAULT 'PENDING_REVIEW',  -- Decisión B3 (calificación diferida)
  created_at    TEXT NOT NULL,
  UNIQUE (intent_id, item_id)              -- INV-01 (no regresión / no reescritura)
);

-- ----- Respuestas Paso 1B (reconocimiento, evidencia discriminativa) -----
CREATE TABLE IF NOT EXISTS responses_step_b (
  id                 TEXT PRIMARY KEY,
  intent_id          TEXT NOT NULL REFERENCES intents(id),
  item_id            TEXT NOT NULL REFERENCES items(id),
  selected_option_id TEXT NOT NULL REFERENCES item_options(id),
  is_correct         INTEGER NOT NULL,     -- calificación determinista (RN-SC-01)
  time_seconds       INTEGER NOT NULL DEFAULT 0,
  created_at         TEXT NOT NULL,
  UNIQUE (intent_id, item_id)
);

-- ----- Respuestas Paso 1C (autorreporte procedimental) -----
CREATE TABLE IF NOT EXISTS responses_step_c (
  id                  TEXT PRIMARY KEY,
  intent_id           TEXT NOT NULL REFERENCES intents(id),
  item_id             TEXT NOT NULL REFERENCES items(id),
  selected_strategy_id TEXT NOT NULL REFERENCES item_strategies(id),
  procedure_apt       INTEGER NOT NULL,    -- RN-SC-02
  pintrich_component  TEXT,
  justification_text  TEXT,
  time_seconds        INTEGER NOT NULL DEFAULT 0,
  created_at          TEXT NOT NULL,
  UNIQUE (intent_id, item_id)
);

-- ----- Eventos de sesión (telemetría / session_events) -----
CREATE TABLE IF NOT EXISTS session_events (
  id          TEXT PRIMARY KEY,
  intent_id   TEXT REFERENCES intents(id),
  event_type  TEXT NOT NULL,
  payload     TEXT,
  created_at  TEXT NOT NULL
);

-- ----- Cola de sincronización idempotente (INV-04 / RN-SY) -----
CREATE TABLE IF NOT EXISTS sync_queue (
  sync_event_id TEXT PRIMARY KEY,          -- UUID v4 del cliente (UNIQUE → idempotencia)
  intent_id     TEXT REFERENCES intents(id),
  event_type    TEXT NOT NULL,
  processed_at  TEXT NOT NULL
);

-- ----- Resultados de calificación (scoring_results) -----
CREATE TABLE IF NOT EXISTS scoring_results (
  intent_id          TEXT PRIMARY KEY REFERENCES intents(id),
  aggregate_score_1b1c REAL,
  step_b_correct     INTEGER,
  step_b_total       INTEGER,
  step_c_apt         INTEGER,
  step_c_total       INTEGER,
  cognitive_profile  TEXT,                 -- JSON (perfil por dimensiones + patrones + confianza)
  scored_at          TEXT NOT NULL
);

-- ----- Bitácora inmutable con chain-hash (INV-06 / RN-AU) -----
CREATE TABLE IF NOT EXISTS audit_logs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id    TEXT,
  event_type  TEXT NOT NULL,
  detail      TEXT,
  ip          TEXT,
  prev_hash   TEXT NOT NULL,
  hash        TEXT NOT NULL,               -- SHA-256(prev_hash + payload)
  created_at  TEXT NOT NULL                -- precisión ms, NTP-ref (RN-TR-03/RN-AU-03)
);

-- ----- Registro de autorizaciones del Oficial de Datos NNA (RN-EX-01) -----
CREATE TABLE IF NOT EXISTS export_authorizations (
  id           TEXT PRIMARY KEY,
  instrument_id TEXT REFERENCES instruments(id),
  authorized_by TEXT NOT NULL REFERENCES users(id),
  justification TEXT,
  active       INTEGER NOT NULL DEFAULT 1,
  created_at   TEXT NOT NULL
);

-- ----- Consentimiento informado de tutores (Salvaguarda 3) -----
CREATE TABLE IF NOT EXISTS consents (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id),
  guardian_ref TEXT,                       -- referencia no identificadora del tutor
  signed      INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_intents_user ON intents(user_id);
CREATE INDEX IF NOT EXISTS idx_intents_instrument ON intents(instrument_id);
CREATE INDEX IF NOT EXISTS idx_items_bank ON items(bank_id);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_events_intent ON session_events(intent_id);

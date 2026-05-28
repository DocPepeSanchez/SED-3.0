// Data Seeding programático del POC (E5 §5.2: autoría por seeding, sin UI de autoría en POC).
import { existsSync, rmSync } from 'node:fs';
import { config } from '../config.js';
import { getDb, initSchema } from './connection.js';
import { ROLES } from '../domain/rbac.js';
import { uuid, nowIso, readableToken } from '../lib/crypto-util.js';
import { hashPassword } from '../lib/password.js';
import { appendAudit } from '../lib/audit.js';

// Puebla la base de datos. Idempotente: si ya hay datos y reset=false, no hace nada.
// Reutilizable desde la CLI y desde el arranque del servidor (auto-seed en hosting).
export function seedDatabase({ reset = false } = {}) {
  if (reset) {
    for (const ext of ['', '-wal', '-shm']) {
      const p = config.dbPath + ext;
      if (existsSync(p)) rmSync(p);
    }
    console.log('· Base de datos reiniciada.');
  }

  initSchema();
  const db = getDb();

  const count = (t) => db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n;
  if (count('roles') > 0 && !reset) {
    return null; // ya poblada
  }
  // Roles
  const insRole = db.prepare('INSERT OR IGNORE INTO roles (id, name, active_poc, description) VALUES (?,?,?,?)');
  for (const r of ROLES) insRole.run(r.id, r.name, r.active_poc, r.description);

  // Admin piloto
  const adminId = uuid();
  db.prepare(`INSERT INTO users (id, role_id, username, password_hash, display_label, status, created_at) VALUES (?, 'ROLE_PILOT_ADMIN', ?, ?, ?, 'ACTIVE', ?)`)
    .run(adminId, 'admin', hashPassword('sed.2024'), 'Administrador piloto', nowIso());

  // Bancos duales (ADR-05)
  db.prepare('INSERT INTO banks (id, name, level, framework, description) VALUES (?,?,?,?,?)')
    .run('BANK_A', 'Banco A — Educación Básica', 'EDUCACION_BASICA', 'Plan 2022 NEM', 'Reactivos alineados a campos formativos del Plan 2022 de la Nueva Escuela Mexicana.');
  db.prepare('INSERT INTO banks (id, name, level, framework, description) VALUES (?,?,?,?,?)')
    .run('BANK_B', 'Banco B — Educación Media Superior', 'EDUCACION_MEDIA_SUPERIOR', 'MCCEMS Acuerdo 21/08/25', 'Reactivos alineados a recursos sociocognitivos del MCCEMS (Acuerdo 21/08/25).');

  // ---- Reactivos del Banco A (Plan 2022 NEM) ----
  const itemsA = [
    {
      stem: 'Un huerto escolar tiene 24 plantas distribuidas en partes iguales en 4 surcos. Si se agrega un surco más con la misma cantidad de plantas, ¿cuántas plantas habrá en total? Explica cómo lo resolviste.',
      facione: 'inferencia', ak: 3, akt: 'procedimental', curr: 'Saberes y pensamiento científico', detail: 'Resolución de problemas multiplicativos',
      options: [['30 plantas', 1], ['28 plantas', 0], ['25 plantas', 0], ['48 plantas', 0]],
      strategies: [['Calculé plantas por surco (24÷4) y multipliqué por 5 surcos', 1, 'estrategia'], ['Sumé un surco más al total directamente', 0, 'tarea'], ['Estimé el orden de magnitud y verifiqué', 1, 'monitoreo'], ['Respondí por intuición sin procedimiento', 0, 'self'], ['Probé valores hasta que cuadró', 0, 'control']],
    },
    {
      stem: 'Lee el siguiente fragmento: "El viento susurraba entre las ceibas". ¿Qué recurso del lenguaje se emplea y con qué intención? Redacta tu respuesta.',
      facione: 'interpretacion', ak: 4, akt: 'conceptual', curr: 'Lenguajes', detail: 'Análisis de recursos literarios',
      options: [['Personificación, para dar vida a un elemento natural', 1], ['Rima, para dar musicalidad', 0], ['Hipérbole, para exagerar', 0], ['Comparación, para igualar dos cosas', 0]],
      strategies: [['Identifiqué que se atribuye una acción humana a algo no humano', 1, 'estrategia'], ['Busqué si las palabras riman', 0, 'tarea'], ['Reflexioné sobre la intención del autor', 1, 'reflexion'], ['Elegí la opción que sonaba conocida', 0, 'self']],
    },
    {
      stem: 'En tu comunidad se desperdicia agua en una fuga. Propón una acción colectiva para resolverlo y justifica por qué sería efectiva.',
      facione: 'evaluacion', ak: 5, akt: 'metacognitivo', curr: 'Ética, naturaleza y sociedades', detail: 'Participación y cuidado del entorno',
      options: [['Organizar a vecinos para reportar y dar seguimiento a la reparación', 1], ['Ignorar la fuga hasta que alguien más actúe', 0], ['Cerrar el agua de toda la comunidad permanentemente', 0], ['Esperar a la temporada de lluvias', 0]],
      strategies: [['Evalué qué acción genera mayor impacto colectivo', 1, 'estrategia'], ['Pensé en la solución más fácil para mí', 0, 'self'], ['Consideré consecuencias antes de decidir', 1, 'planificacion'], ['Elegí al azar', 0, 'control']],
    },
    {
      stem: '¿Por qué es importante escuchar distintas opiniones antes de tomar una decisión en grupo? Argumenta tu respuesta.',
      facione: 'explicacion', ak: 2, akt: 'conceptual', curr: 'De lo humano y lo comunitario', detail: 'Convivencia y toma de decisiones',
      options: [['Porque enriquece la decisión con diversas perspectivas', 1], ['Porque siempre gana la mayoría', 0], ['Porque acelera la decisión', 0], ['Porque evita hablar', 0]],
      strategies: [['Articulé razones que sustentan la afirmación', 1, 'estrategia'], ['Repetí lo que dijo alguien más', 0, 'tarea'], ['Reflexioné sobre experiencias propias', 1, 'reflexion'], ['Respondí sin pensarlo', 0, 'self']],
    },
    {
      stem: 'Observa la secuencia: 2, 4, 8, 16, ___. ¿Qué número sigue y cuál es la regla? Explica.',
      facione: 'analisis', ak: 4, akt: 'procedimental', curr: 'Saberes y pensamiento científico', detail: 'Patrones y regularidades',
      options: [['32, porque cada término se multiplica por 2', 1], ['18, porque se suma 2', 0], ['20, porque se suma 4', 0], ['24, porque se suma 8', 0]],
      strategies: [['Analicé la relación entre términos consecutivos', 1, 'estrategia'], ['Sumé la diferencia del último par', 0, 'tarea'], ['Verifiqué la regla con todos los términos', 1, 'monitoreo'], ['Adiviné el siguiente número', 0, 'self']],
    },
    {
      stem: 'Un compañero afirma que "todos los metales son magnéticos". ¿Esta afirmación es válida? Justifica con un ejemplo.',
      facione: 'autorregulacion', ak: 5, akt: 'metacognitivo', curr: 'Saberes y pensamiento científico', detail: 'Pensamiento crítico y evidencia',
      options: [['No, porque el aluminio y el cobre no son magnéticos', 1], ['Sí, porque son metales', 0], ['Sí, porque conducen electricidad', 0], ['No se puede saber', 0]],
      strategies: [['Busqué un contraejemplo para refutar la afirmación', 1, 'estrategia'], ['Acepté la afirmación porque parecía lógica', 0, 'self'], ['Revisé mi propio razonamiento (autocorrección)', 1, 'reflexion'], ['Respondí lo primero que pensé', 0, 'control']],
    },
  ];

  // ---- Reactivos del Banco B (MCCEMS 21/08/25) ----
  const itemsB = [
    {
      stem: 'Una población crece de 8,000 a 9,200 habitantes en un año. Calcula la tasa de crecimiento porcentual y explica tu procedimiento.',
      facione: 'inferencia', ak: 3, akt: 'procedimental', curr: 'Pensamiento matemático', detail: 'Razones, proporciones y porcentajes',
      options: [['15%', 1], ['12%', 0], ['1,200%', 0], ['8.7%', 0]],
      strategies: [['Calculé el incremento (1,200) y lo dividí entre la base (8,000)', 1, 'estrategia'], ['Dividí el total final entre el inicial', 0, 'tarea'], ['Estimé el orden de magnitud antes de calcular', 1, 'monitoreo'], ['Apliqué una fórmula recordada sin verificar', 0, 'self'], ['Respondí por intuición', 0, 'control']],
    },
    {
      stem: 'Analiza el siguiente argumento: "Si baja el desempleo, mejora la economía; el desempleo bajó, por lo tanto la economía mejoró." ¿Es válido el razonamiento? Explica.',
      facione: 'evaluacion', ak: 5, akt: 'conceptual', curr: 'Comunicación', detail: 'Análisis del discurso argumentativo',
      options: [['Es válido en su estructura lógica (modus ponens)', 1], ['Es inválido porque la economía no depende del empleo', 0], ['No es un argumento', 0], ['Es una opinión sin fundamento', 0]],
      strategies: [['Identifiqué la estructura premisa-conclusión y su validez formal', 1, 'estrategia'], ['Juzgué si la conclusión me parecía cierta', 0, 'self'], ['Distinguí validez lógica de verdad fáctica', 1, 'reflexion'], ['Elegí según mi opinión política', 0, 'control']],
    },
    {
      stem: 'Un conjunto de datos digitales se comparte sin verificar su fuente. Evalúa los riesgos de esta práctica y propón una alternativa responsable.',
      facione: 'evaluacion', ak: 5, akt: 'metacognitivo', curr: 'Cultura digital', detail: 'Ciudadanía digital y verificación de información',
      options: [['Verificar la fuente y contrastar antes de compartir', 1], ['Compartir rápido para informar a más gente', 0], ['No usar información digital nunca', 0], ['Confiar en cualquier fuente popular', 0]],
      strategies: [['Evalué credibilidad de la fuente y posibles consecuencias', 1, 'estrategia'], ['Asumí que si es popular es confiable', 0, 'self'], ['Planifiqué pasos de verificación', 1, 'planificacion'], ['Respondí sin analizar', 0, 'control']],
    },
    {
      stem: 'Relaciona un hecho histórico de tu región con un proceso nacional. Explica la conexión.',
      facione: 'analisis', ak: 4, akt: 'conceptual', curr: 'Conciencia histórica', detail: 'Pensamiento histórico y causalidad',
      options: [['Establecer una relación causal o de contexto entre lo local y lo nacional', 1], ['Mencionar fechas sin relación', 0], ['Copiar un evento de un libro', 0], ['Afirmar que no hay relación', 0]],
      strategies: [['Identifiqué causas y contexto compartido entre niveles', 1, 'estrategia'], ['Enumeré fechas sin conectarlas', 0, 'tarea'], ['Reflexioné sobre la multicausalidad', 1, 'reflexion'], ['Respondí genéricamente', 0, 'self']],
    },
    {
      stem: 'Diseña un experimento sencillo para comprobar si la temperatura afecta la disolución del azúcar en agua. Describe variables y procedimiento.',
      facione: 'inferencia', ak: 6, akt: 'procedimental', curr: 'Ciencias Naturales, Experimentales y Tecnología', detail: 'Método científico y control de variables',
      options: [['Variar solo la temperatura manteniendo constantes las demás variables', 1], ['Cambiar todo a la vez para ver qué pasa', 0], ['Usar solo agua fría', 0], ['No medir nada', 0]],
      strategies: [['Definí variable independiente, dependiente y controles', 1, 'estrategia'], ['Mezclé todo sin control', 0, 'tarea'], ['Anticipé resultados esperados (hipótesis)', 1, 'planificacion'], ['Improvisé sin método', 0, 'control']],
    },
    {
      stem: 'Reflexiona: ¿qué valor humanístico consideras más relevante para la convivencia social y por qué? Fundamenta tu postura.',
      facione: 'explicacion', ak: 5, akt: 'metacognitivo', curr: 'Humanidades', detail: 'Reflexión ética y valores',
      options: [['Una postura fundamentada con razones coherentes', 1], ['Una opinión sin justificación', 0], ['La repetición de una frase célebre', 0], ['No tengo postura', 0]],
      strategies: [['Construí una postura con argumentos coherentes', 1, 'estrategia'], ['Copié una cita conocida', 0, 'tarea'], ['Examiné mis propios supuestos', 1, 'reflexion'], ['Respondí sin reflexionar', 0, 'self']],
    },
  ];

  const insItem = db.prepare(
    `INSERT INTO items (id, bank_id, stem, step_a_max_chars, facione_skill, ak_process_level, ak_knowledge_type, curriculum_alignment, curriculum_detail, status, created_at)
     VALUES (?,?,?,?,?,?,?,?,?, 'ACTIVE', ?)`
  );
  const insOpt = db.prepare('INSERT INTO item_options (id, item_id, label, is_correct, ordinal) VALUES (?,?,?,?,?)');
  const insStr = db.prepare('INSERT INTO item_strategies (id, item_id, label, procedurally_apt, pintrich_component, ordinal) VALUES (?,?,?,?,?,?)');

  const seedItems = (list, bankId) => {
    const ids = [];
    for (const it of list) {
      const id = uuid();
      insItem.run(id, bankId, it.stem, 1000, it.facione, it.ak, it.akt, it.curr, it.detail, nowIso());
      it.options.forEach((o, i) => insOpt.run(uuid(), id, o[0], o[1], i));
      it.strategies.forEach((s, i) => insStr.run(uuid(), id, s[0], s[1], s[2], i));
      ids.push(id);
    }
    return ids;
  };

  const idsA = seedItems(itemsA, 'BANK_A');
  seedItems(itemsB, 'BANK_B');

  // Instrumento demo ACTIVO (Banco A) con ventana abierta amplia.
  const instId = uuid();
  const start = new Date(Date.now() - 3600_000).toISOString();
  const end = new Date(Date.now() + 90 * 24 * 3600_000).toISOString();
  db.prepare(
    `INSERT INTO instruments (id, bank_id, title, description, time_limit_min, allow_manual_close, window_start, window_end, status, cohort, created_at, created_by)
     VALUES (?, 'BANK_A', ?, ?, 45, 1, ?, ?, 'ACTIVE', 'Cohorte demostrativa hispanohablante', ?, ?)`
  ).run(instId, 'Evaluación diagnóstica · Educación Básica (demo)',
    'Instrumento de ensamblado fijo del Banco A para validación funcional del POC (Decisión A1/A2).',
    start, end, nowIso(), adminId);
  idsA.forEach((itemId, i) => db.prepare('INSERT INTO instrument_items (instrument_id, item_id, ordinal) VALUES (?,?,?)').run(instId, itemId, i));

  // 3 estudiantes demo con tokens prefirmados.
  const demoTokens = [];
  for (let i = 0; i < 3; i++) {
    const sid = uuid();
    const label = `Estudiante ${String(i + 1).padStart(3, '0')}`;
    db.prepare(`INSERT INTO users (id, role_id, display_label, cohort, status, created_at) VALUES (?, 'ROLE_STUDENT', ?, 'Cohorte demostrativa hispanohablante', 'ACTIVE', ?)`).run(sid, label, nowIso());
    db.prepare('INSERT INTO consents (id, user_id, guardian_ref, signed, created_at) VALUES (?,?,?,1,?)').run(uuid(), sid, `tutor-ref-${i + 1}`, nowIso());
    const token = readableToken();
    db.prepare('INSERT INTO access_tokens (token, user_id, instrument_id, expires_at, created_at, created_by) VALUES (?,?,?,?,?,?)')
      .run(token, sid, instId, end, nowIso(), adminId);
    demoTokens.push({ label, token });
  }

  // Autorización de exportación (Oficial de Datos NNA) registrada para demo (RN-EX-01).
  db.prepare('INSERT INTO export_authorizations (id, instrument_id, authorized_by, justification, active, created_at) VALUES (?,?,?,?,1,?)')
    .run(uuid(), instId, adminId, 'Autorización demostrativa del Oficial de Datos Personales de NNA para el POC.', nowIso());

  appendAudit({ actorId: adminId, eventType: 'SEED_COMPLETED', detail: { items: idsA.length + itemsB.length, instrument: instId } });

  return { demoTokens, instId };
}

// Ejecución como script de línea de comandos (npm run seed / npm run reset).
const isCli = process.argv[1] && process.argv[1].endsWith('seed.js');
if (isCli) {
  const result = seedDatabase({ reset: process.argv.includes('--reset') });
  if (!result) {
    console.log('· La base ya contiene datos. Usa "npm run reset" para reconstruir.');
  } else {
    console.log('\n  ✔ Seed completado.\n');
    console.log('  Admin piloto →  usuario: admin   contraseña: sed.2024');
    console.log('  Tokens de estudiantes demo:');
    for (const t of result.demoTokens) console.log(`    · ${t.label}: ${t.token}`);
    console.log('\n  Inicia la plataforma con:  npm start\n');
  }
}

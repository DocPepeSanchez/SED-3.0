// Control de Acceso Basado en Roles (E5 §10) + restricciones contextuales ABAC (§10.4).
// Roles activos en POC: ROLE_STUDENT, ROLE_PILOT_ADMIN.
// Roles diferidos a producción (E6): se catalogan para trazabilidad institucional.

export const ROLES = [
  { id: 'ROLE_STUDENT',          name: 'Estudiante piloto',           active_poc: 1, description: 'Sujeto de la inferencia evaluativa. Realiza intentos mediante el flujo de tres pasos.' },
  { id: 'ROLE_PILOT_ADMIN',      name: 'Administrador piloto',        active_poc: 1, description: 'Opera ventanas evaluativas, tokens, monitoreo, cierre y exportación.' },
  // Diferidos (E6)
  { id: 'ROLE_TEACHER',          name: 'Docente del plantel',         active_poc: 0, description: 'Consulta resultados diagnósticos agregados de su grupo.' },
  { id: 'ROLE_DIRECTOR',         name: 'Director de plantel',         active_poc: 0, description: 'Consulta resultados agregados del plantel.' },
  { id: 'ROLE_SUPERVISOR',       name: 'Supervisor de zona',          active_poc: 0, description: 'Consulta resultados agregados por zona.' },
  { id: 'ROLE_AUTHOR',           name: 'Autor de reactivos',          active_poc: 0, description: 'Diseño y autoría inicial de reactivos del banco.' },
  { id: 'ROLE_REVIEWER',         name: 'Revisor de reactivos',        active_poc: 0, description: 'Revisión psicométrica y curricular previa a la activación.' },
  { id: 'ROLE_PSYCHOMETRIST',    name: 'Especialista psicométrico',   active_poc: 0, description: 'Calibración formal con TRI; análisis de DIF; validación de equidad.' },
  { id: 'ROLE_EXTERNAL_AUDITOR', name: 'Auditor externo',             active_poc: 0, description: 'Lectura de audit_logs y evidencia consolidada.' },
  { id: 'ROLE_TECH_SUPPORT',     name: 'Soporte técnico',             active_poc: 0, description: 'Atención de incidentes técnicos.' },
  { id: 'ROLE_TRANSPARENCY',     name: 'Oficial de transparencia',    active_poc: 0, description: 'Atención a solicitudes de información pública; cumplimiento LGPDPPSO.' },
];

// Permisos por rol. Formato: 'recurso:accion'. '*' = comodín del recurso.
const PERMISSIONS = {
  ROLE_STUDENT: new Set([
    'intent:read_own',
    'intent:write_own',
    'intent:finalize_own',
    'item:read_in_active_intent',
  ]),
  ROLE_PILOT_ADMIN: new Set([
    'instrument:read', 'instrument:create', 'instrument:update', 'instrument:close',
    'item:read', 'bank:read',
    'user:read', 'user:create',
    'token:create',
    'intent:read_all',
    'window:configure',
    'progress:read',
    'report:read',
    'dataset:export',
    'audit:read',
    'consent:manage',
    'authorization:read',
  ]),
};

export function can(roleId, permission) {
  const set = PERMISSIONS[roleId];
  return !!set && set.has(permission);
}

export function roleMatrix() {
  // Matriz legible para la UI (RBAC + nota ABAC).
  return {
    roles: ROLES,
    permissions: Object.fromEntries(
      Object.entries(PERMISSIONS).map(([k, v]) => [k, [...v]])
    ),
  };
}

// Autenticación (JWT) + autorización RBAC/ABAC (E5 §10, RN-TR-01/07).
import { verifyJwt } from '../lib/jwt.js';
import { getDb } from '../db/connection.js';
import { can } from '../domain/rbac.js';
import { sendError } from '../lib/http.js';

// Extrae y valida el usuario del header Authorization: Bearer <jwt>.
export function authenticate(req) {
  const header = req.headers['authorization'] || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const payload = verifyJwt(token);
  if (!payload) return null;
  const db = getDb();
  const user = db.prepare(
    `SELECT id, role_id, username, display_label, cohort, status FROM users WHERE id = ? AND status = 'ACTIVE'`
  ).get(payload.sub);
  if (!user) return null;
  return user;
}

// Middleware de orden superior: exige autenticación y, opcionalmente, un permiso RBAC.
export function requireAuth(handler, permission = null) {
  return async (ctx) => {
    const user = authenticate(ctx.req);
    if (!user) return sendError(ctx.res, 401, 'UNAUTHENTICATED', 'Sesión inválida o expirada.');
    if (permission && !can(user.role_id, permission)) {
      return sendError(ctx.res, 403, 'FORBIDDEN', 'El rol no cuenta con el permiso requerido.');
    }
    ctx.user = user;
    return handler(ctx);
  };
}

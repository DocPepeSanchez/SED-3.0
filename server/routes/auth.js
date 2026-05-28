// Rutas de autenticación (E5 §13.1, §18).
import { getDb } from '../db/connection.js';
import { signJwt } from '../lib/jwt.js';
import { verifyPassword } from '../lib/password.js';
import { uuid, sha256, nowIso } from '../lib/crypto-util.js';
import { sendJson, sendError, readBody, parseCookies, clientIp } from '../lib/http.js';
import { appendAudit } from '../lib/audit.js';
import { config } from '../config.js';
import { authenticate } from '../middleware/auth.js';

function issueSession(res, user) {
  const access = signJwt({ sub: user.id, role: user.role_id });
  const refreshRaw = uuid() + uuid();
  const db = getDb();
  db.prepare(
    `INSERT INTO refresh_tokens (id, user_id, token_hash, revoked, expires_at, created_at)
     VALUES (?, ?, ?, 0, ?, ?)`
  ).run(uuid(), user.id, sha256(refreshRaw),
    new Date(Date.now() + config.refreshTokenTtlSec * 1000).toISOString(), nowIso());

  // Refresh en cookie HttpOnly Secure SameSite=Strict (E5 §18.2).
  res.setHeader('Set-Cookie',
    `sed_refresh=${refreshRaw}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${config.refreshTokenTtlSec}`);
  return access;
}

// POST /api/auth/student — token prefirmado de un solo uso (WCAG 2.2 3.3.8).
export const studentLogin = async ({ req, res }) => {
  let body;
  try { body = await readBody(req); } catch { return sendError(res, 400, 'BAD_REQUEST', 'Cuerpo inválido.'); }
  const token = (body.token || '').trim().toUpperCase();
  if (!token) return sendError(res, 400, 'TOKEN_REQUIRED', 'Ingresa tu token de acceso.');

  const db = getDb();
  const row = db.prepare('SELECT * FROM access_tokens WHERE token = ?').get(token);
  if (!row) {
    appendAudit({ eventType: 'USER_LOGIN_FAIL', detail: { reason: 'token_not_found' }, ip: clientIp(req) });
    return sendError(res, 401, 'INVALID_TOKEN', 'Token no reconocido.');
  }
  if (new Date(row.expires_at) < new Date()) {
    return sendError(res, 401, 'TOKEN_EXPIRED', 'El token ha expirado.');
  }
  // Reuso permitido dentro de la ventana para reanudación (E5 §13.5): se registra el reuso.
  const user = db.prepare(`SELECT * FROM users WHERE id = ? AND status = 'ACTIVE'`).get(row.user_id);
  if (!user) return sendError(res, 401, 'USER_DISABLED', 'Usuario no disponible.');

  if (!row.consumed_at) {
    db.prepare('UPDATE access_tokens SET consumed_at = ? WHERE token = ?').run(nowIso(), token);
    appendAudit({ actorId: user.id, eventType: 'USER_LOGIN_SUCCESS', detail: { method: 'one_time_token' }, ip: clientIp(req) });
  } else {
    appendAudit({ actorId: user.id, eventType: 'USER_LOGIN_REUSE', detail: { method: 'one_time_token' }, ip: clientIp(req) });
  }

  const access = issueSession(res, user);
  return sendJson(res, 200, {
    accessToken: access,
    user: { id: user.id, role: user.role_id, label: user.display_label },
    instrumentId: row.instrument_id,
  });
};

// POST /api/auth/admin — usuario + contraseña.
export const adminLogin = async ({ req, res }) => {
  let body;
  try { body = await readBody(req); } catch { return sendError(res, 400, 'BAD_REQUEST', 'Cuerpo inválido.'); }
  const { username, password } = body;
  if (!username || !password) return sendError(res, 400, 'CREDENTIALS_REQUIRED', 'Usuario y contraseña requeridos.');

  const db = getDb();
  const user = db.prepare(`SELECT * FROM users WHERE username = ? AND status = 'ACTIVE'`).get(username);
  if (!user || !verifyPassword(password, user.password_hash)) {
    appendAudit({ eventType: 'USER_LOGIN_FAIL', detail: { username, reason: 'bad_credentials' }, ip: clientIp(req) });
    return sendError(res, 401, 'INVALID_CREDENTIALS', 'Credenciales inválidas.');
  }
  appendAudit({ actorId: user.id, eventType: 'USER_LOGIN_SUCCESS', detail: { method: 'password' }, ip: clientIp(req) });
  const access = issueSession(res, user);
  return sendJson(res, 200, {
    accessToken: access,
    user: { id: user.id, role: user.role_id, label: user.display_label, username: user.username },
  });
};

// POST /api/auth/refresh — rotación de refresh token.
export const refresh = async ({ req, res }) => {
  const cookies = parseCookies(req);
  const raw = cookies.sed_refresh;
  if (!raw) return sendError(res, 401, 'NO_REFRESH', 'Sin token de refresco.');
  const db = getDb();
  const row = db.prepare(
    `SELECT * FROM refresh_tokens WHERE token_hash = ? AND revoked = 0`
  ).get(sha256(raw));
  if (!row || new Date(row.expires_at) < new Date()) {
    return sendError(res, 401, 'REFRESH_INVALID', 'Token de refresco inválido o expirado.');
  }
  db.prepare('UPDATE refresh_tokens SET revoked = 1 WHERE id = ?').run(row.id); // rotación
  const user = db.prepare(`SELECT * FROM users WHERE id = ? AND status='ACTIVE'`).get(row.user_id);
  if (!user) return sendError(res, 401, 'USER_DISABLED', 'Usuario no disponible.');
  const access = issueSession(res, user);
  return sendJson(res, 200, { accessToken: access, user: { id: user.id, role: user.role_id, label: user.display_label } });
};

// POST /api/auth/logout
export const logout = async ({ req, res }) => {
  const cookies = parseCookies(req);
  if (cookies.sed_refresh) {
    getDb().prepare('UPDATE refresh_tokens SET revoked = 1 WHERE token_hash = ?').run(sha256(cookies.sed_refresh));
  }
  res.setHeader('Set-Cookie', 'sed_refresh=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
  return sendJson(res, 200, { ok: true });
};

// GET /api/auth/me
export const me = async ({ req, res }) => {
  const user = authenticate(req);
  if (!user) return sendError(res, 401, 'UNAUTHENTICATED', 'Sesión inválida.');
  return sendJson(res, 200, { user: { id: user.id, role: user.role_id, label: user.display_label, username: user.username } });
};

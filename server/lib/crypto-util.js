// Utilidades criptográficas y de identificadores (node:crypto nativo).
import crypto from 'node:crypto';

export const uuid = () => crypto.randomUUID();

export const sha256 = (data) =>
  crypto.createHash('sha256').update(data).digest('hex');

export const nowIso = () => new Date().toISOString();

// Marca temporal con precisión de milisegundos (RN-TR-03 / RN-AU-03).
export const nowMs = () => new Date().toISOString();

// Token aleatorio legible para acceso de estudiantes (sin caracteres ambiguos).
export function readableToken(len = 10) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) out += alphabet[bytes[i] % alphabet.length];
  return `${out.slice(0, 5)}-${out.slice(5)}`;
}

// Base64url sin relleno (para JWT).
export const b64url = (buf) =>
  Buffer.from(buf).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');

export const b64urlDecode = (str) =>
  Buffer.from(str.replace(/-/g, '+').replace(/_/g, '/'), 'base64');

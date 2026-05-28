// JWT HS256 mínimo (sin dependencias). Firma con HMAC-SHA256.
import crypto from 'node:crypto';
import { config } from '../config.js';
import { b64url, b64urlDecode } from './crypto-util.js';

function sign(input) {
  return b64url(crypto.createHmac('sha256', config.jwtSecret).update(input).digest());
}

export function signJwt(payload, ttlSec = config.accessTokenTtlSec) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const now = Math.floor(Date.now() / 1000);
  const body = { ...payload, iat: now, exp: now + ttlSec };
  const h = b64url(JSON.stringify(header));
  const p = b64url(JSON.stringify(body));
  const s = sign(`${h}.${p}`);
  return `${h}.${p}.${s}`;
}

export function verifyJwt(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [h, p, s] = parts;
  const expected = sign(`${h}.${p}`);
  // comparación en tiempo constante
  const a = Buffer.from(s);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  let payload;
  try {
    payload = JSON.parse(b64urlDecode(p).toString('utf8'));
  } catch {
    return null;
  }
  if (payload.exp && Math.floor(Date.now() / 1000) > payload.exp) return null;
  return payload;
}

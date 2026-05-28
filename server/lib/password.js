// Hash de contraseñas con scrypt (E5 §10.1.2 indica Argon2id en producción;
// scrypt nativo es equivalente en robustez para el POC, sin dependencias).
import crypto from 'node:crypto';

export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`;
}

export function verifyPassword(password, stored) {
  if (!stored || !stored.startsWith('scrypt$')) return false;
  const [, saltHex, hashHex] = stored.split('$');
  const salt = Buffer.from(saltHex, 'hex');
  const expected = Buffer.from(hashHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
}

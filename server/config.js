// Configuración central del SED. Sin dependencias externas.
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import crypto from 'node:crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(__dirname, '..');

export const config = {
  port: process.env.PORT ? Number(process.env.PORT) : 3000,
  host: process.env.HOST || '0.0.0.0',
  dbPath: process.env.SED_DB || join(ROOT, 'data', 'sed.db'),
  clientDir: join(ROOT, 'client'),
  exportsDir: join(ROOT, 'data', 'exports'),

  // Secreto de firma JWT. En producción se inyecta por variable de entorno / KMS.
  jwtSecret: process.env.SED_JWT_SECRET || crypto.createHash('sha256').update('sed-poc-dev-secret').digest('hex'),

  // E4 §12.3.2 — JWT de acceso de vida corta; refresh rotatorio.
  accessTokenTtlSec: 60 * 60 * 4,        // 4 h máx. para POC
  refreshTokenTtlSec: 60 * 60 * 12,      // 12 h
  studentTokenTtlSec: 60 * 60 * 24 * 7,  // token prefirmado válido durante la ventana
};

// Marca institucional (referencia compartida con el cliente).
export const BRAND = {
  primary: '#970E48',   // Berry/Magenta — Pantone 7641 C
  secondary: '#C2995C', // Dorado — Pantone 7562 C
  offwhite: '#EFEDEA',
  cream: '#E2DED7',
  footer: 'Renacimiento Maya / Yucatán 2024–2030',
};

// Servidor HTTP del SED (node:http nativo). Sirve la API y la SPA del cliente.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, normalize, extname } from 'node:path';
import { config } from './config.js';
import { initSchema, getDb } from './db/connection.js';
import { seedDatabase } from './db/seed.js';
import { sendError, sendJson } from './lib/http.js';
import { requireAuth } from './middleware/auth.js';

import * as auth from './routes/auth.js';
import * as intents from './routes/intents.js';
import * as admin from './routes/admin.js';
import * as reports from './routes/reports.js';
import * as catalog from './routes/catalog.js';

initSchema();

// Auto-seed en el primer arranque (clave para hosting con disco efímero).
// Si la base está vacía, se puebla con los datos de demostración del POC.
try {
  const empty = getDb().prepare('SELECT COUNT(*) AS n FROM roles').get().n === 0;
  if (empty) {
    const r = seedDatabase();
    if (r) {
      console.log('  · Base poblada automáticamente (datos de demostración).');
      console.log('  · Admin: admin / sed.2024');
      console.log('  · Tokens demo:', r.demoTokens.map((t) => t.token).join(', '));
    }
  }
} catch (e) {
  console.error('Aviso: no se pudo auto-poblar la base:', e.message);
}

// ---- Definición de rutas: [método, patrón, handler] ----
const routes = [
  // Auth
  ['POST', '/api/auth/student', auth.studentLogin],
  ['POST', '/api/auth/admin', auth.adminLogin],
  ['POST', '/api/auth/refresh', auth.refresh],
  ['POST', '/api/auth/logout', auth.logout],
  ['GET',  '/api/auth/me', auth.me],

  // Catálogo
  ['GET',  '/api/catalog/banks', requireAuth(catalog.listBanks, 'bank:read')],
  ['GET',  '/api/catalog/items', requireAuth(catalog.listItems, 'item:read')],
  ['GET',  '/api/catalog/rbac', requireAuth(catalog.rbac)],
  ['GET',  '/api/catalog/fsm', requireAuth(catalog.fsm)],
  ['GET',  '/api/catalog/brand', catalog.brand],
  ['GET',  '/api/catalog/my-instrument', requireAuth(catalog.myInstrument)],

  // Intentos (estudiante)
  ['POST', '/api/intents/init', requireAuth(intents.initIntent, 'intent:write_own')],
  ['POST', '/api/intents/:id/start', requireAuth(intents.startIntent, 'intent:write_own')],
  ['POST', '/api/intents/:id/submit', requireAuth(intents.submitItem, 'intent:write_own')],
  ['POST', '/api/intents/:id/finalize', requireAuth(intents.finalizeIntent, 'intent:finalize_own')],

  // Administración (ROLE_PILOT_ADMIN)
  ['GET',  '/api/admin/instruments', requireAuth(admin.listInstruments, 'instrument:read')],
  ['POST', '/api/admin/instruments', requireAuth(admin.createInstrument, 'instrument:create')],
  ['POST', '/api/admin/instruments/:id/close', requireAuth(admin.closeWindow, 'instrument:close')],
  ['POST', '/api/admin/tokens', requireAuth(admin.generateTokens, 'token:create')],
  ['GET',  '/api/admin/progress', requireAuth(admin.progress, 'progress:read')],
  ['GET',  '/api/admin/students', requireAuth(admin.listStudents, 'user:read')],
  ['POST', '/api/admin/authorizations', requireAuth(admin.createAuthorization, 'authorization:read')],

  // Reportería
  ['GET',  '/api/reports/window', requireAuth(reports.reportWindow, 'report:read')],
  ['GET',  '/api/reports/coverage', requireAuth(reports.reportCoverage, 'report:read')],
  ['GET',  '/api/reports/success', requireAuth(reports.reportSuccess, 'report:read')],
  ['GET',  '/api/reports/audit/verify', requireAuth(reports.verifyAudit, 'audit:read')],
  ['GET',  '/api/reports/export', requireAuth(reports.exportDataset, 'dataset:export')],
];

// Compila patrones con parámetros (:id) a regex.
const compiled = routes.map(([method, pattern, handler]) => {
  const keys = [];
  const rx = new RegExp('^' + pattern.replace(/:[^/]+/g, (m) => { keys.push(m.slice(1)); return '([^/]+)'; }) + '$');
  return { method, rx, keys, handler };
});

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
};

async function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const safe = normalize(rel).replace(/^(\.\.[/\\])+/, '');
  let filePath = join(config.clientDir, safe);
  try {
    let s = await stat(filePath);
    if (s.isDirectory()) { filePath = join(filePath, 'index.html'); s = await stat(filePath); }
    const data = await readFile(filePath);
    const headers = { 'Content-Type': MIME[extname(filePath)] || 'application/octet-stream' };
    // El service worker debe poder controlar el scope raíz.
    if (filePath.endsWith('sw.js')) headers['Cache-Control'] = 'no-cache';
    res.writeHead(200, headers);
    res.end(data);
  } catch {
    // SPA fallback: cualquier ruta no-API devuelve index.html.
    try {
      const data = await readFile(join(config.clientDir, 'index.html'));
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(data);
    } catch {
      sendError(res, 404, 'NOT_FOUND', 'Recurso no encontrado.');
    }
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  // Cabeceras de seguridad básicas (defensa en profundidad).
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');

  if (pathname.startsWith('/api/')) {
    for (const r of compiled) {
      if (r.method !== req.method) continue;
      const m = r.rx.exec(pathname);
      if (!m) continue;
      const params = {};
      r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
      try {
        return await r.handler({ req, res, params, query: url.searchParams });
      } catch (e) {
        console.error('Route error', pathname, e);
        return sendError(res, 500, 'INTERNAL', 'Error interno del servidor.');
      }
    }
    return sendError(res, 404, 'NOT_FOUND', 'Endpoint no encontrado.');
  }

  return serveStatic(req, res, pathname);
});

server.listen(config.port, config.host, () => {
  console.log(`\n  SED · Plataforma POC en línea`);
  console.log(`  Renacimiento Maya / Yucatán 2024–2030`);
  console.log(`  → http://${config.host}:${config.port}\n`);
});

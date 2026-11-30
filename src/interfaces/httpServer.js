import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, normalize, resolve } from 'node:path';
import { DomainError, ValidationError } from '../domain/errors.js';

const MAX_BODY_BYTES = 64 * 1024;

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
});

function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'",
  );
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

async function readJsonBody(req) {
  let total = 0;
  const chunks = [];
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_BODY_BYTES) {
      throw new ValidationError('El tamaño de la solicitud excede el límite permitido (64 KB).');
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) {
    return {};
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new ValidationError('El cuerpo de la solicitud no es JSON válido.');
  }
}

function serveStaticFile(publicDir, pathname, res) {
  const target = pathname === '/' ? '/index.html' : pathname;
  const safeRelative = normalize(target).replace(/^(\.\.(\/|\\|$))+/, '');
  const fullPath = resolve(publicDir, `.${safeRelative}`);
  if (!fullPath.startsWith(resolve(publicDir)) || !existsSync(fullPath)) {
    return false;
  }
  const ext = extname(fullPath);
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': contentType });
  res.end(readFileSync(fullPath));
  return true;
}

// URL pública que se codifica en las etiquetas QR. PUBLIC_BASE_URL tiene prioridad (útil en red local o nube);
// si no existe, se usa el encabezado Host solo cuando cumple un formato estricto de host[:puerto].
export function resolvePublicBaseUrl(req) {
  const configured = String(process.env.PUBLIC_BASE_URL || '').trim();
  if (/^https?:\/\/[A-Za-z0-9.\-]+(:\d{1,5})?\/?$/.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  const host = String(req.headers?.host || '').trim();
  return /^[A-Za-z0-9.\-]+(:\d{1,5})?$/.test(host) ? `http://${host}` : '';
}

export function createLabFlowRequestHandler({ service, logger, publicDir }) {
  return async (req, res) => {
    const startMs = Date.now();
    const requestId = randomUUID().slice(0, 8);
    setSecurityHeaders(res);
    res.setHeader('X-Request-Id', requestId);

    const parsedUrl = new URL(req.url || '/', 'http://localhost');
    const pathname = parsedUrl.pathname;
    const method = req.method || 'GET';

    try {
      if (method === 'GET' && pathname === '/health') {
        const health = service.getHealthStatus();
        sendJson(res, health.storageOk ? 200 : 503, health);
      } else if (method === 'GET' && pathname === '/api/equipment') {
        const items = service.listEquipment({
          query: parsedUrl.searchParams.get('q') || '',
          category: parsedUrl.searchParams.get('category') || '',
          status: parsedUrl.searchParams.get('status') || '',
        });
        sendJson(res, 200, { items, count: items.length });
      } else if (method === 'POST' && pathname === '/api/equipment') {
        const body = await readJsonBody(req);
        const created = service.createEquipment(body);
        sendJson(res, 201, created);
      } else if (method === 'GET' && /^\/api\/equipment\/[^/]+\/qr$/.test(pathname)) {
        const code = decodeURIComponent(pathname.split('/')[3]);
        const svg = service.getEquipmentQrSvg(code, { baseUrl: resolvePublicBaseUrl(req) });
        res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8' });
        res.end(svg);
      } else if (method === 'GET' && pathname === '/api/loans') {
        const activeOnly = parsedUrl.searchParams.get('active') === 'true';
        const items = service.listLoans({ activeOnly });
        sendJson(res, 200, { items, count: items.length });
      } else if (method === 'POST' && pathname === '/api/loans') {
        const body = await readJsonBody(req);
        const created = service.createExpressLoan(body);
        sendJson(res, 201, created);
      } else if (method === 'POST' && /^\/api\/loans\/[^/]+\/return$/.test(pathname)) {
        const loanId = decodeURIComponent(pathname.split('/')[3]);
        const body = await readJsonBody(req);
        const closed = service.returnLoan(loanId, body);
        sendJson(res, 200, closed);
      } else if (method === 'GET' && pathname === '/api/dashboard') {
        sendJson(res, 200, service.getDashboardSummary());
      } else if (method === 'GET' && !pathname.startsWith('/api/')) {
        const served = serveStaticFile(publicDir, pathname, res);
        if (!served) {
          sendJson(res, 404, { error: 'NOT_FOUND', message: 'Recurso no encontrado.' });
        }
      } else {
        sendJson(res, 404, { error: 'NOT_FOUND', message: `Ruta no soportada: ${method} ${pathname}` });
      }
    } catch (error) {
      if (error instanceof DomainError) {
        sendJson(res, error.statusCode, { error: error.code, message: error.message });
      } else {
        logger.error('unhandled_http_error', { requestId, method, path: pathname, message: error.message });
        sendJson(res, 500, { error: 'INTERNAL_ERROR', message: 'Error interno al procesar la solicitud.' });
      }
    } finally {
      logger.info('http_request', {
        requestId,
        method,
        path: pathname,
        statusCode: res.statusCode,
        durationMs: Date.now() - startMs,
      });
    }
  };
}

export function createLabFlowHttpServer(deps) {
  return createServer(createLabFlowRequestHandler(deps));
}

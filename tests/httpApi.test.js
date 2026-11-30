import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { LabFlowService } from '../src/application/labflowService.js';
import { JsonFileRepository } from '../src/infrastructure/jsonFileRepository.js';
import { StructuredLogger } from '../src/infrastructure/logger.js';
import { createLabFlowRequestHandler } from '../src/interfaces/httpServer.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const publicDir = resolve(__dirname, '../public');

async function invokeHttp(handler, method, url, payload = null) {
  const bodyBuffer = payload !== null ? Buffer.from(JSON.stringify(payload), 'utf8') : Buffer.alloc(0);
  const req = Readable.from(bodyBuffer.length > 0 ? [bodyBuffer] : []);
  req.method = method;
  req.url = url;
  req.headers = { 'content-type': 'application/json' };

  const headers = new Map();
  let statusCode = 200;
  let rawBody = '';

  const res = {
    get statusCode() {
      return statusCode;
    },
    setHeader(name, value) {
      headers.set(name.toLowerCase(), value);
    },
    writeHead(code, extraHeaders = {}) {
      statusCode = code;
      for (const [k, v] of Object.entries(extraHeaders)) {
        headers.set(k.toLowerCase(), v);
      }
    },
    end(chunk = '') {
      rawBody += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk);
    },
  };

  await handler(req, res);
  return {
    status: statusCode,
    headers,
    text: rawBody,
    json() {
      return JSON.parse(rawBody);
    },
  };
}

describe('LabFlow HTTP API — Pruebas de Integración E2E y Smoke Test', () => {
  let handler;
  let tempDir;
  let logLines;

  before(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'labflow-test-'));
    logLines = [];
    const repository = new JsonFileRepository(join(tempDir, 'db.json'));
    const logger = new StructuredLogger({
      level: 'info',
      sink: (line) => logLines.push(line),
    });
    const service = new LabFlowService({ repository, logger, appVersion: '1.0.0-e2e' });
    handler = createLabFlowRequestHandler({ service, logger, publicDir });
  });

  after(() => {
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('GET /health responde 200 OK con cabeceras de seguridad, almacenamiento sano y logs JSON', async () => {
    const res = await invokeHttp(handler, 'GET', '/health');
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.ok(res.headers.get('x-request-id'));
    const body = res.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.storageOk, true);
    assert.ok(body.equipmentCount >= 8);
    assert.ok(logLines.some((line) => line.includes('"event":"http_request"') && line.includes('"/health"')));
  });

  it('ejecuta recorrido E2E completo: Catálogo -> QR -> Préstamo Express -> Bloqueo 409 -> Devolución -> Dashboard', async () => {
    const qrRes = await invokeHttp(handler, 'GET', '/api/equipment/EQ-NET-03/qr');
    assert.equal(qrRes.status, 200);
    assert.ok(qrRes.text.includes('EQ-NET-03'));

    const loanRes = await invokeHttp(handler, 'POST', '/api/loans', {
      equipmentCode: 'EQ-NET-03',
      borrowerName: 'Miguel Ángel Monroy Cárdenas',
      borrowerCode: 'ISIS-2026500',
      borrowerEmail: 'miguel.monroy@universidad.edu.co',
      durationHours: 2,
      checkoutCondition: 'OPTIMO',
      checkoutNotes: 'Cable de consola incluido',
      checkoutSeconds: 16,
    });
    assert.equal(loanRes.status, 201);
    const createdLoan = loanRes.json();
    assert.ok(createdLoan.id.startsWith('LN-'));

    const dupRes = await invokeHttp(handler, 'POST', '/api/loans', {
      equipmentCode: 'EQ-NET-03',
      borrowerName: 'Otro Usuario',
      borrowerCode: 'ISIS-2026501',
      durationHours: 2,
      checkoutCondition: 'OPTIMO',
    });
    assert.equal(dupRes.status, 409);

    const retRes = await invokeHttp(handler, 'POST', `/api/loans/${createdLoan.id}/return`, {
      returnCondition: 'OPTIMO',
      returnNotes: 'Switch devuelto sin novedad',
    });
    assert.equal(retRes.status, 200);
    const returned = retRes.json();
    assert.equal(returned.equipmentNewStatus, 'DISPONIBLE');
    assert.equal(returned.returnedOnTime, true);

    const dashRes = await invokeHttp(handler, 'GET', '/api/dashboard');
    assert.equal(dashRes.status, 200);
    const dash = dashRes.json();
    // Solo cuentan préstamos reales cronometrados: el duplicado rechazado (409) y la semilla no suman.
    assert.equal(dash.valueMetrics.measuredLoansCount, 1);
    assert.equal(dash.valueMetrics.observedAvgCheckoutSeconds, 16);
  });

  it('sirve la interfaz web principal y bloquea intentos de path traversal', async () => {
    const indexRes = await invokeHttp(handler, 'GET', '/');
    assert.equal(indexRes.status, 200);
    assert.ok(indexRes.text.includes('LabFlow'));

    const traversalRes = await invokeHttp(handler, 'GET', '/../package.json');
    assert.equal(traversalRes.status, 404);
  });
});

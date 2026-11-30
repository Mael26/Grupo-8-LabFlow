import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildEquipmentQrPayload, generateEquipmentQrSvg } from '../src/domain/equipment.js';
import { encodeQr } from '../src/domain/qrEncoder.js';
import { resolvePublicBaseUrl } from '../src/interfaces/httpServer.js';

// Vector de referencia generado con una implementación independiente (librería Python `qrcode` 8.x:
// versión 1, nivel M, máscara 2, modo byte, contenido "EQ-OSC-01"). Si nuestro codificador produce
// exactamente la misma matriz, cualquier lector estándar puede decodificar la etiqueta.
const REFERENCE_EQ_OSC_01_V1_M_MASK2 = [
  '111111100011101111111',
  '100000100110101000001',
  '101110101101001011101',
  '101110101010001011101',
  '101110101100101011101',
  '100000101011001000001',
  '111111101010101111111',
  '000000001010000000000',
  '101111100011001111100',
  '100101000111100010110',
  '101111100010100101110',
  '110101000111100000110',
  '110110110100111010010',
  '000000001000100111000',
  '111111100001010101110',
  '100000101010000011110',
  '101110101011000100101',
  '101110101011111101000',
  '101110101110101001000',
  '100000100001111011100',
  '111111101000100101110',
];

const toRows = (modules) => modules.map((row) => row.map((dark) => (dark ? '1' : '0')).join(''));

describe('Codificador QR (ISO/IEC 18004, nivel M) — criterio: etiqueta legible por un lector estándar', () => {
  it('reproduce bit a bit el vector de referencia de una implementación independiente', () => {
    const qr = encodeQr('EQ-OSC-01', { mask: 2 });
    assert.equal(qr.version, 1);
    assert.equal(qr.size, 21);
    assert.deepEqual(toRows(qr.modules), REFERENCE_EQ_OSC_01_V1_M_MASK2);
  });

  it('elige la versión mínima según la longitud y conserva patrones de posición y temporización', () => {
    const qr = encodeQr('http://127.0.0.1:3080/?equipo=EQ-OSC-01');
    assert.equal(qr.version, 3);
    assert.equal(qr.size, 29);
    assert.ok(qr.mask >= 0 && qr.mask <= 7);
    const finder = ['1111111', '1000001', '1011101', '1011101', '1011101', '1000001', '1111111'];
    const rows = toRows(qr.modules);
    assert.deepEqual(rows.slice(0, 7).map((r) => r.slice(0, 7)), finder);
    assert.deepEqual(rows.slice(0, 7).map((r) => r.slice(-7)), finder);
    assert.deepEqual(rows.slice(-7).map((r) => r.slice(0, 7)), finder);
    assert.equal(rows[6].slice(8, 21), '1010101010101');
  });

  it('rechaza contenidos que exceden la capacidad de la versión 10-M', () => {
    assert.throws(() => encodeQr('X'.repeat(300)), RangeError);
  });

  it('codifica en la etiqueta un enlace que abre Préstamo Express con el equipo precargado', () => {
    const equipment = { code: 'EQ-OSC-01', name: 'Osciloscopio Digital' };
    assert.equal(buildEquipmentQrPayload(equipment, 'http://127.0.0.1:3080/'), 'http://127.0.0.1:3080/?equipo=EQ-OSC-01');
    assert.equal(buildEquipmentQrPayload(equipment, 'javascript:alert(1)'), 'LABFLOW:EQ-OSC-01');
    const svg = generateEquipmentQrSvg(equipment, { baseUrl: 'http://192.168.0.25:3080' });
    assert.ok(svg.includes('data-qr-payload="http://192.168.0.25:3080/?equipo=EQ-OSC-01"'));
    assert.ok(svg.includes('data-qr-version="3"'));
  });

  it('solo acepta hosts con formato estricto para construir la URL del QR (evita inyección por Host)', () => {
    const previous = process.env.PUBLIC_BASE_URL;
    delete process.env.PUBLIC_BASE_URL;
    try {
      assert.equal(resolvePublicBaseUrl({ headers: { host: '127.0.0.1:3080' } }), 'http://127.0.0.1:3080');
      assert.equal(resolvePublicBaseUrl({ headers: { host: 'evil.com/<script>' } }), '');
      process.env.PUBLIC_BASE_URL = 'http://192.168.0.25:3080/';
      assert.equal(resolvePublicBaseUrl({ headers: { host: '127.0.0.1:3080' } }), 'http://192.168.0.25:3080');
    } finally {
      if (previous === undefined) {
        delete process.env.PUBLIC_BASE_URL;
      } else {
        process.env.PUBLIC_BASE_URL = previous;
      }
    }
  });
});

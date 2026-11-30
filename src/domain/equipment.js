import { ValidationError } from './errors.js';
import { encodeQr } from './qrEncoder.js';

export const EQUIPMENT_STATUS = Object.freeze({
  DISPONIBLE: 'DISPONIBLE',
  PRESTADO: 'PRESTADO',
  MANTENIMIENTO: 'MANTENIMIENTO',
});

const CODE_PATTERN = /^[A-Z0-9-]{4,24}$/;

export function normalizeEquipmentCode(rawCode) {
  return String(rawCode ?? '').trim().toUpperCase();
}

export function createEquipmentRecord(input, nowIso) {
  const code = normalizeEquipmentCode(input?.code);
  const name = String(input?.name ?? '').trim();
  const category = String(input?.category ?? '').trim();
  const location = String(input?.location ?? 'Lab. Ingeniería').trim();

  if (!CODE_PATTERN.test(code)) {
    throw new ValidationError('El código del equipo debe tener 4-24 caracteres alfanuméricos o guiones (ej. EQ-OSC-01).');
  }
  if (name.length < 3 || name.length > 80) {
    throw new ValidationError('El nombre del equipo debe tener entre 3 y 80 caracteres.');
  }
  if (category.length < 2 || category.length > 40) {
    throw new ValidationError('La categoría del equipo es obligatoria (2 a 40 caracteres).');
  }

  return {
    code,
    name,
    category,
    location,
    status: EQUIPMENT_STATUS.DISPONIBLE,
    condition: 'OPTIMO',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

/**
 * Construye el contenido que codifica la etiqueta: un enlace que abre LabFlow con el equipo precargado
 * en Préstamo Express. Si no hay URL base válida, codifica un identificador legible (LABFLOW:<código>).
 */
export function buildEquipmentQrPayload(equipment, baseUrl = '') {
  const code = encodeURIComponent(equipment.code);
  const base = String(baseUrl || '').replace(/\/+$/, '');
  return /^https?:\/\/[A-Za-z0-9.\-]+(:\d{1,5})?$/.test(base) ? `${base}/?equipo=${code}` : `LABFLOW:${equipment.code}`;
}

/**
 * Genera una etiqueta SVG imprimible con un código QR estándar (ISO/IEC 18004, nivel M) legible por
 * cualquier cámara de celular. Incluye la zona de silencio de 4 módulos que exige el estándar.
 */
export function generateEquipmentQrSvg(equipment, { baseUrl = '' } = {}) {
  const payload = buildEquipmentQrPayload(equipment, baseUrl);
  const qr = encodeQr(payload);
  const quiet = 4;
  const cell = Math.max(4, Math.floor(200 / (qr.size + quiet * 2)));
  const matrixPx = (qr.size + quiet * 2) * cell;
  const width = matrixPx;
  const height = width + 44;

  const rects = [];
  qr.modules.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) {
        rects.push(`<rect x="${(x + quiet) * cell}" y="${(y + quiet) * cell}" width="${cell}" height="${cell}" fill="#0f172a"/>`);
      }
    });
  });

  const safeCode = escapeXml(equipment.code);
  const safeName = escapeXml(equipment.name.slice(0, 28));
  const safePayload = escapeXml(payload);

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Código QR ${safeCode}" data-qr-version="${qr.version}" data-qr-payload="${safePayload}" shape-rendering="crispEdges">`,
    `<rect width="100%" height="100%" fill="#ffffff"/>`,
    ...rects,
    `<text x="${width / 2}" y="${width + 16}" text-anchor="middle" font-family="monospace" font-size="14" font-weight="700" fill="#0f172a">${safeCode}</text>`,
    `<text x="${width / 2}" y="${width + 34}" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#475569">${safeName}</text>`,
    `</svg>`,
  ].join('');
}

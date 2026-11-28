import { createHash } from 'node:crypto';
import { ValidationError } from './errors.js';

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

function isFinderCell(row, col, size) {
  const inTopLeft = row < 7 && col < 7;
  const inTopRight = row < 7 && col >= size - 7;
  const inBottomLeft = row >= size - 7 && col < 7;
  if (!inTopLeft && !inTopRight && !inBottomLeft) {
    return null;
  }
  const r = inBottomLeft ? row - (size - 7) : row;
  const c = inTopRight ? col - (size - 7) : col;
  const onOuter = r === 0 || r === 6 || c === 0 || c === 6;
  const inInner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
  return onOuter || inInner;
}

export function generateEquipmentQrSvg(equipment) {
  const size = 21;
  const cell = 8;
  const pad = 16;
  const matrixPx = size * cell;
  const width = matrixPx + pad * 2;
  const height = width + 52;
  const hash = createHash('sha256').update(`LABFLOW:${equipment.code}`).digest();

  const rects = [];
  let bitIndex = 0;
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      const finder = isFinderCell(row, col, size);
      let dark = false;
      if (finder !== null) {
        dark = finder;
      } else {
        const byte = hash[Math.floor(bitIndex / 8) % hash.length];
        dark = ((byte >> (bitIndex % 8)) & 1) === 1;
        bitIndex += 1;
      }
      if (dark) {
        rects.push(`<rect x="${pad + col * cell}" y="${pad + row * cell}" width="${cell}" height="${cell}" fill="#0f172a"/>`);
      }
    }
  }

  const safeCode = escapeXml(equipment.code);
  const safeName = escapeXml(equipment.name.slice(0, 28));

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Código QR ${safeCode}">`,
    `<rect width="100%" height="100%" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>`,
    ...rects,
    `<text x="${width / 2}" y="${width + 18}" text-anchor="middle" font-family="monospace" font-size="14" font-weight="700" fill="#0f172a">${safeCode}</text>`,
    `<text x="${width / 2}" y="${width + 36}" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#475569">${safeName}</text>`,
    `</svg>`,
  ].join('');
}

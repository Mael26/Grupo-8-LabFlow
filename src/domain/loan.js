import { randomUUID } from 'node:crypto';
import { ValidationError } from './errors.js';

export const CHECKOUT_CONDITIONS = Object.freeze(['OPTIMO', 'CON_OBSERVACION']);
export const RETURN_CONDITIONS = Object.freeze(['OPTIMO', 'CON_OBSERVACION', 'DANADO']);

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const STUDENT_ID_PATTERN = /^[A-Za-z0-9-]{4,20}$/;

export function createLoanRecord(input, equipment, nowDate) {
  const borrowerName = String(input?.borrowerName ?? '').trim();
  const borrowerCode = String(input?.borrowerCode ?? '').trim().toUpperCase();
  const borrowerEmail = String(input?.borrowerEmail ?? '').trim().toLowerCase();
  const durationHours = Number(input?.durationHours ?? 2);
  const checkoutCondition = String(input?.checkoutCondition ?? 'OPTIMO').trim().toUpperCase();
  const checkoutNotes = String(input?.checkoutNotes ?? '').trim().slice(0, 200);
  // Tiempo medido por el cronómetro de la interfaz. Si el cliente no lo envía, queda null (no medido):
  // nunca se inventa un valor por defecto que luego contamine el promedio observado.
  const rawCheckoutSeconds = input?.checkoutSeconds === undefined || input?.checkoutSeconds === null
    ? Number.NaN
    : Number(input.checkoutSeconds);
  const checkoutSeconds = Number.isFinite(rawCheckoutSeconds)
    ? Math.max(1, Math.min(600, Math.round(rawCheckoutSeconds)))
    : null;

  if (borrowerName.length < 3 || borrowerName.length > 80) {
    throw new ValidationError('El nombre del estudiante es obligatorio (3 a 80 caracteres).');
  }
  if (!STUDENT_ID_PATTERN.test(borrowerCode)) {
    throw new ValidationError('El código estudiantil debe tener 4 a 20 caracteres alfanuméricos.');
  }
  if (borrowerEmail && !EMAIL_PATTERN.test(borrowerEmail)) {
    throw new ValidationError('El correo institucional no tiene un formato válido.');
  }
  if (!Number.isFinite(durationHours) || durationHours < 1 || durationHours > 72) {
    throw new ValidationError('La duración del préstamo debe estar entre 1 y 72 horas.');
  }
  if (!CHECKOUT_CONDITIONS.includes(checkoutCondition)) {
    throw new ValidationError('La condición de entrega debe ser OPTIMO o CON_OBSERVACION.');
  }
  if (checkoutCondition === 'CON_OBSERVACION' && checkoutNotes.length < 4) {
    throw new ValidationError('Cuando el equipo sale CON_OBSERVACION debe registrar una nota breve.');
  }

  const createdAt = nowDate.toISOString();
  const dueAt = new Date(nowDate.getTime() + durationHours * 3600 * 1000).toISOString();

  return {
    id: `LN-${randomUUID().slice(0, 8).toUpperCase()}`,
    equipmentCode: equipment.code,
    equipmentName: equipment.name,
    borrowerName,
    borrowerCode,
    borrowerEmail,
    checkoutCondition,
    checkoutNotes,
    checkoutSeconds,
    createdAt,
    dueAt,
    returnedAt: null,
    returnCondition: null,
    returnNotes: null,
    returnedOnTime: null,
  };
}

export function validateReturnInput(input) {
  const returnCondition = String(input?.returnCondition ?? 'OPTIMO').trim().toUpperCase();
  const returnNotes = String(input?.returnNotes ?? '').trim().slice(0, 240);

  if (!RETURN_CONDITIONS.includes(returnCondition)) {
    throw new ValidationError('La condición de devolución debe ser OPTIMO, CON_OBSERVACION o DANADO.');
  }
  if (returnCondition !== 'OPTIMO' && returnNotes.length < 4) {
    throw new ValidationError('Debe registrar una breve observación cuando el equipo regresa con novedad o dañado.');
  }

  return { returnCondition, returnNotes };
}

export function computeTrafficLight(loan, nowDate) {
  if (loan.returnedAt) {
    return 'DEVUELTO';
  }
  const msRemaining = new Date(loan.dueAt).getTime() - nowDate.getTime();
  if (msRemaining < 0) {
    return 'VENCIDO';
  }
  if (msRemaining <= 60 * 60 * 1000) {
    return 'PROXIMO_A_VENCER';
  }
  return 'AL_DIA';
}

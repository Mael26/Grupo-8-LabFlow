import {
  EQUIPMENT_STATUS,
  createEquipmentRecord,
  generateEquipmentQrSvg,
  normalizeEquipmentCode,
} from '../domain/equipment.js';
import {
  computeTrafficLight,
  createLoanRecord,
  validateReturnInput,
} from '../domain/loan.js';
import { ConflictError, NotFoundError } from '../domain/errors.js';

export class LabFlowService {
  constructor({ repository, logger, clock = () => new Date(), appVersion = '1.0.0' }) {
    this.repository = repository;
    this.logger = logger;
    this.clock = clock;
    this.appVersion = appVersion;
    this.startedAtMs = Date.now();
  }

  listEquipment({ query = '', category = '', status = '' } = {}) {
    const db = this.repository.read();
    const q = String(query).trim().toLowerCase();
    const cat = String(category).trim().toLowerCase();
    const st = String(status).trim().toUpperCase();

    return db.equipment.filter((item) => {
      if (cat && item.category.toLowerCase() !== cat) {
        return false;
      }
      if (st && item.status !== st) {
        return false;
      }
      if (q) {
        const haystack = `${item.code} ${item.name} ${item.category} ${item.location}`.toLowerCase();
        return haystack.includes(q);
      }
      return true;
    });
  }

  createEquipment(input) {
    const nowIso = this.clock().toISOString();
    const record = createEquipmentRecord(input, nowIso);
    const db = this.repository.read();
    if (db.equipment.some((item) => item.code === record.code)) {
      throw new ConflictError(`Ya existe un equipo registrado con el código ${record.code}.`);
    }
    db.equipment.push(record);
    this.repository.write(db);
    this.logger.info('equipment_created', { code: record.code, category: record.category });
    return record;
  }

  getEquipmentQrSvg(rawCode, { baseUrl = '' } = {}) {
    const code = normalizeEquipmentCode(rawCode);
    const db = this.repository.read();
    const equipment = db.equipment.find((item) => item.code === code);
    if (!equipment) {
      throw new NotFoundError(`No se encontró el equipo con código ${code}.`);
    }
    return generateEquipmentQrSvg(equipment, { baseUrl });
  }

  listLoans({ activeOnly = false } = {}) {
    const now = this.clock();
    const db = this.repository.read();
    const enriched = db.loans.map((loan) => ({
      ...loan,
      trafficLight: computeTrafficLight(loan, now),
    }));
    const filtered = activeOnly ? enriched.filter((loan) => !loan.returnedAt) : enriched;
    return filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  createExpressLoan(input) {
    const now = this.clock();
    const code = normalizeEquipmentCode(input?.equipmentCode);
    const db = this.repository.read();
    const equipment = db.equipment.find((item) => item.code === code);

    if (!equipment) {
      throw new NotFoundError(`El equipo ${code || '(vacío)'} no existe en el catálogo.`);
    }
    if (equipment.status !== EQUIPMENT_STATUS.DISPONIBLE) {
      throw new ConflictError(
        `El equipo ${equipment.code} no está disponible (estado actual: ${equipment.status}).`,
      );
    }

    const loan = createLoanRecord(input, equipment, now);
    equipment.status = EQUIPMENT_STATUS.PRESTADO;
    equipment.condition = loan.checkoutCondition;
    equipment.updatedAt = now.toISOString();
    db.loans.push(loan);
    this.repository.write(db);

    this.logger.info('loan_created', {
      loanId: loan.id,
      equipmentCode: equipment.code,
      borrowerCode: loan.borrowerCode,
      checkoutSeconds: loan.checkoutSeconds,
    });

    return {
      ...loan,
      trafficLight: computeTrafficLight(loan, now),
    };
  }

  returnLoan(loanId, input) {
    const now = this.clock();
    const { returnCondition, returnNotes } = validateReturnInput(input);
    const db = this.repository.read();
    const loan = db.loans.find((item) => item.id === loanId);

    if (!loan) {
      throw new NotFoundError(`No se encontró el préstamo ${loanId}.`);
    }
    if (loan.returnedAt) {
      throw new ConflictError(`El préstamo ${loanId} ya fue cerrado el ${loan.returnedAt}.`);
    }

    const equipment = db.equipment.find((item) => item.code === loan.equipmentCode);
    loan.returnedAt = now.toISOString();
    loan.returnCondition = returnCondition;
    loan.returnNotes = returnNotes;
    loan.returnedOnTime = now.getTime() <= new Date(loan.dueAt).getTime();

    if (equipment) {
      equipment.condition = returnCondition;
      equipment.status =
        returnCondition === 'DANADO' ? EQUIPMENT_STATUS.MANTENIMIENTO : EQUIPMENT_STATUS.DISPONIBLE;
      equipment.updatedAt = loan.returnedAt;
    }

    this.repository.write(db);
    this.logger.info('loan_returned', {
      loanId: loan.id,
      equipmentCode: loan.equipmentCode,
      returnCondition,
      returnedOnTime: loan.returnedOnTime,
    });

    return {
      ...loan,
      trafficLight: 'DEVUELTO',
      equipmentNewStatus: equipment ? equipment.status : null,
    };
  }

  getDashboardSummary() {
    const now = this.clock();
    const db = this.repository.read();
    const loansWithSla = db.loans.map((loan) => ({
      ...loan,
      trafficLight: computeTrafficLight(loan, now),
    }));

    const activeLoans = loansWithSla.filter((l) => !l.returnedAt);
    // Las métricas de valor excluyen los préstamos semilla de demostración (isDemoSeed).
    const realLoans = loansWithSla.filter((l) => !l.isDemoSeed);
    const measuredLoans = realLoans.filter((l) => Number.isFinite(l.checkoutSeconds));
    const closedLoans = realLoans.filter((l) => Boolean(l.returnedAt));
    const avgCheckoutSeconds = measuredLoans.length > 0
      ? Math.round(measuredLoans.reduce((sum, l) => sum + l.checkoutSeconds, 0) / measuredLoans.length)
      : null;
    const onTimeCount = closedLoans.filter((l) => l.returnedOnTime).length;
    const onTimeRatePct = closedLoans.length > 0 ? Math.round((onTimeCount / closedLoans.length) * 100) : null;

    return {
      equipment: {
        total: db.equipment.length,
        available: db.equipment.filter((e) => e.status === EQUIPMENT_STATUS.DISPONIBLE).length,
        loaned: db.equipment.filter((e) => e.status === EQUIPMENT_STATUS.PRESTADO).length,
        maintenance: db.equipment.filter((e) => e.status === EQUIPMENT_STATUS.MANTENIMIENTO).length,
      },
      trafficLight: {
        activeTotal: activeLoans.length,
        onTrack: activeLoans.filter((l) => l.trafficLight === 'AL_DIA').length,
        dueSoon: activeLoans.filter((l) => l.trafficLight === 'PROXIMO_A_VENCER').length,
        overdue: activeLoans.filter((l) => l.trafficLight === 'VENCIDO').length,
      },
      valueMetrics: {
        baselineManualSeconds: 540,
        baselineIsEstimate: true,
        targetExpressSeconds: 30,
        observedAvgCheckoutSeconds: avgCheckoutSeconds,
        measuredLoansCount: measuredLoans.length,
        excludedDemoLoansCount: loansWithSla.length - realLoans.length,
        closedLoansCount: closedLoans.length,
        onTimeReturnRatePct: onTimeRatePct,
      },
      generatedAt: now.toISOString(),
    };
  }

  getHealthStatus() {
    const storageOk = this.repository.isHealthy();
    const db = storageOk ? this.repository.read() : { equipment: [], loans: [] };
    return {
      status: storageOk ? 'ok' : 'degraded',
      service: 'labflow-mvp',
      version: this.appVersion,
      uptimeSeconds: Math.floor((Date.now() - this.startedAtMs) / 1000),
      storageOk,
      equipmentCount: db.equipment.length,
      activeLoansCount: db.loans.filter((l) => !l.returnedAt).length,
      timestamp: this.clock().toISOString(),
    };
  }
}

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LabFlowService } from '../src/application/labflowService.js';
import { ConflictError, NotFoundError, ValidationError } from '../src/domain/errors.js';
import { InMemoryRepository, buildInitialSeed } from '../src/infrastructure/jsonFileRepository.js';
import { StructuredLogger } from '../src/infrastructure/logger.js';

function createFixture(fixedNow = new Date('2026-11-20T15:00:00.000Z')) {
  const logger = new StructuredLogger({ level: 'silent' });
  const repository = new InMemoryRepository(buildInitialSeed(fixedNow));
  const service = new LabFlowService({
    repository,
    logger,
    clock: () => fixedNow,
    appVersion: '1.0.0-test',
  });
  return { service, repository, fixedNow };
}

describe('LabFlowService — Reglas de Dominio y Casos de Uso', () => {
  it('lista equipos filtrando por estado y búsqueda textual', () => {
    const { service } = createFixture();
    const available = service.listEquipment({ status: 'DISPONIBLE' });
    assert.ok(available.length >= 4);
    assert.ok(available.every((e) => e.status === 'DISPONIBLE'));

    const osc = service.listEquipment({ query: 'Tektronix' });
    assert.equal(osc.length, 1);
    assert.equal(osc[0].code, 'EQ-OSC-01');
  });

  it('genera etiqueta QR SVG determinista para un equipo existente', () => {
    const { service } = createFixture();
    const svg = service.getEquipmentQrSvg('eq-osc-01');
    assert.ok(svg.startsWith('<svg'));
    assert.ok(svg.includes('EQ-OSC-01'));
    assert.throws(() => service.getEquipmentQrSvg('NO-EXISTE'), NotFoundError);
  });

  it('registra Préstamo Express y bloquea atómicamente el doble préstamo (409)', () => {
    const { service } = createFixture();
    const loan = service.createExpressLoan({
      equipmentCode: 'EQ-OSC-01',
      borrowerName: 'Miguel Ángel Monroy',
      borrowerCode: 'ISIS-2026999',
      borrowerEmail: 'miguel.monroy@universidad.edu.co',
      durationHours: 2,
      checkoutCondition: 'OPTIMO',
      checkoutSeconds: 17,
    });

    assert.equal(loan.equipmentCode, 'EQ-OSC-01');
    assert.equal(loan.trafficLight, 'AL_DIA');
    assert.equal(loan.checkoutSeconds, 17);

    assert.throws(
      () =>
        service.createExpressLoan({
          equipmentCode: 'EQ-OSC-01',
          borrowerName: 'Otro Estudiante',
          borrowerCode: 'ISIS-2026111',
          durationHours: 2,
          checkoutCondition: 'OPTIMO',
        }),
      ConflictError,
    );
  });

  it('exige observación cuando el equipo sale o regresa con novedad y pasa equipo DANADO a MANTENIMIENTO', () => {
    const { service } = createFixture();
    assert.throws(
      () =>
        service.createExpressLoan({
          equipmentCode: 'EQ-RPI-02',
          borrowerName: 'Ana Torres',
          borrowerCode: 'ISIS-2026300',
          checkoutCondition: 'CON_OBSERVACION',
          checkoutNotes: '',
        }),
      ValidationError,
    );

    const loan = service.createExpressLoan({
      equipmentCode: 'EQ-RPI-02',
      borrowerName: 'Ana Torres',
      borrowerCode: 'ISIS-2026300',
      checkoutCondition: 'OPTIMO',
      durationHours: 2,
    });

    const returned = service.returnLoan(loan.id, {
      returnCondition: 'DANADO',
      returnNotes: 'Conector USB-C flojo al finalizar práctica',
    });

    assert.equal(returned.trafficLight, 'DEVUELTO');
    assert.equal(returned.equipmentNewStatus, 'MANTENIMIENTO');
    assert.equal(returned.returnedOnTime, true);

    const eq = service.listEquipment({ query: 'EQ-RPI-02' })[0];
    assert.equal(eq.status, 'MANTENIMIENTO');
  });

  it('no inventa tiempos: un préstamo sin cronómetro queda como no medido y no altera el promedio', () => {
    const { service } = createFixture();
    const loan = service.createExpressLoan({
      equipmentCode: 'EQ-ESP-09',
      borrowerName: 'Usuario Sin Cronometro',
      borrowerCode: 'ISIS-2026777',
      durationHours: 2,
      checkoutCondition: 'OPTIMO',
    });
    assert.equal(loan.checkoutSeconds, null);
    const summary = service.getDashboardSummary();
    assert.equal(summary.valueMetrics.measuredLoansCount, 0);
    assert.equal(summary.valueMetrics.observedAvgCheckoutSeconds, null);
  });

  it('calcula correctamente el semáforo operativo (AL_DIA, PROXIMO_A_VENCER, VENCIDO) y /health', () => {
    const { service } = createFixture();
    const summary = service.getDashboardSummary();
    assert.equal(summary.trafficLight.activeTotal, 2);
    assert.equal(summary.trafficLight.dueSoon, 1);
    assert.equal(summary.trafficLight.overdue, 1);
    // Los préstamos semilla son de demostración: no deben producir un "promedio observado".
    assert.equal(summary.valueMetrics.observedAvgCheckoutSeconds, null);
    assert.equal(summary.valueMetrics.measuredLoansCount, 0);
    assert.equal(summary.valueMetrics.excludedDemoLoansCount, 3);
    assert.equal(summary.valueMetrics.baselineIsEstimate, true);

    const health = service.getHealthStatus();
    assert.equal(health.status, 'ok');
    assert.equal(health.storageOk, true);
    assert.equal(health.version, '1.0.0-test');
  });
});

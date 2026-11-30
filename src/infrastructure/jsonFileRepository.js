import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

// Datos de DEMOSTRACIÓN para que la interfaz arranque con ejemplos. Los préstamos semilla se marcan con
// isDemoSeed=true y NO cuentan en las métricas de valor (no son mediciones de usuarios reales).
export function buildInitialSeed(now = new Date()) {
  const iso = (offsetMinutes) => new Date(now.getTime() + offsetMinutes * 60 * 1000).toISOString();

  return {
    equipment: [
      { code: 'EQ-OSC-01', name: 'Osciloscopio Digital Tektronix TBS1052C', category: 'Electrónica', location: 'Lab. Electrónica B201', status: 'DISPONIBLE', condition: 'OPTIMO', createdAt: iso(-1440), updatedAt: iso(-1440) },
      { code: 'EQ-ARD-04', name: 'Kit Arduino Mega 2560 + 24 Sensores', category: 'Microcontroladores', location: 'Lab. Embebidos B204', status: 'PRESTADO', condition: 'OPTIMO', createdAt: iso(-1440), updatedAt: iso(-90) },
      { code: 'EQ-RPI-02', name: 'Raspberry Pi 5 (8 GB) + Fuente USB-C', category: 'Computación', location: 'Lab. Embebidos B204', status: 'DISPONIBLE', condition: 'OPTIMO', createdAt: iso(-1440), updatedAt: iso(-1440) },
      { code: 'EQ-MUL-07', name: 'Multímetro Digital Fluke 117 True-RMS', category: 'Medición', location: 'Lab. Electrónica B201', status: 'PRESTADO', condition: 'CON_OBSERVACION', createdAt: iso(-1440), updatedAt: iso(-210) },
      { code: 'EQ-NET-03', name: 'Switch Cisco Catalyst 2960 Prácticas', category: 'Redes', location: 'Lab. Telemática C102', status: 'DISPONIBLE', condition: 'OPTIMO', createdAt: iso(-1440), updatedAt: iso(-1440) },
      { code: 'EQ-ESP-09', name: 'Kit IoT ESP32 Wi-Fi + Protoboard', category: 'Microcontroladores', location: 'Lab. Embebidos B204', status: 'DISPONIBLE', condition: 'OPTIMO', createdAt: iso(-1440), updatedAt: iso(-1440) },
      { code: 'EQ-LOG-05', name: 'Analizador Lógico USB 8 Canales', category: 'Medición', location: 'Lab. Electrónica B201', status: 'DISPONIBLE', condition: 'OPTIMO', createdAt: iso(-1440), updatedAt: iso(-1440) },
      { code: 'EQ-CAM-01', name: 'Cámara Documental HDMI 4K', category: 'Audiovisual', location: 'Sala Prototipos A105', status: 'MANTENIMIENTO', condition: 'DANADO', createdAt: iso(-1440), updatedAt: iso(-600) },
    ],
    loans: [
      {
        id: 'LN-DEMO0001',
        isDemoSeed: true,
        equipmentCode: 'EQ-ARD-04',
        equipmentName: 'Kit Arduino Mega 2560 + 24 Sensores',
        borrowerName: 'Laura Valentina Pérez (demo)',
        borrowerCode: 'ISIS-2026101',
        borrowerEmail: 'laura.perez@universidad.edu.co',
        checkoutCondition: 'OPTIMO',
        checkoutNotes: 'Cables completos y caja sellada',
        checkoutSeconds: 21,
        createdAt: iso(-90),
        dueAt: iso(35),
        returnedAt: null,
        returnCondition: null,
        returnNotes: null,
        returnedOnTime: null,
      },
      {
        id: 'LN-DEMO0002',
        isDemoSeed: true,
        equipmentCode: 'EQ-MUL-07',
        equipmentName: 'Multímetro Digital Fluke 117 True-RMS',
        borrowerName: 'Camilo Andrés Rojas (demo)',
        borrowerCode: 'ISIS-2026142',
        borrowerEmail: 'camilo.rojas@universidad.edu.co',
        checkoutCondition: 'CON_OBSERVACION',
        checkoutNotes: 'Punta negra con leve desgaste en funda',
        checkoutSeconds: 24,
        createdAt: iso(-210),
        dueAt: iso(-30),
        returnedAt: null,
        returnCondition: null,
        returnNotes: null,
        returnedOnTime: null,
      },
      {
        id: 'LN-DEMO0003',
        isDemoSeed: true,
        equipmentCode: 'EQ-OSC-01',
        equipmentName: 'Osciloscopio Digital Tektronix TBS1052C',
        borrowerName: 'Sofía Morales Díaz (demo)',
        borrowerCode: 'ISIS-2026088',
        borrowerEmail: 'sofia.morales@universidad.edu.co',
        checkoutCondition: 'OPTIMO',
        checkoutNotes: 'Dos sondas verificadas',
        checkoutSeconds: 19,
        createdAt: iso(-480),
        dueAt: iso(-300),
        returnedAt: iso(-320),
        returnCondition: 'OPTIMO',
        returnNotes: 'Devuelto completo y calibrado',
        returnedOnTime: true,
      },
    ],
  };
}

export class InMemoryRepository {
  constructor(initialData = buildInitialSeed()) {
    this.data = structuredClone(initialData);
  }

  read() {
    return structuredClone(this.data);
  }

  write(nextData) {
    this.data = structuredClone(nextData);
  }

  isHealthy() {
    return Boolean(this.data && Array.isArray(this.data.equipment));
  }
}

export class JsonFileRepository {
  constructor(filePath) {
    this.filePath = filePath;
    this.ensureInitialized();
  }

  ensureInitialized() {
    const dir = dirname(this.filePath);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    if (!existsSync(this.filePath)) {
      this.write(buildInitialSeed());
    }
  }

  read() {
    const raw = readFileSync(this.filePath, 'utf8');
    return JSON.parse(raw);
  }

  write(nextData) {
    const tmpPath = `${this.filePath}.${process.pid}.tmp`;
    writeFileSync(tmpPath, JSON.stringify(nextData, null, 2), 'utf8');
    renameSync(tmpPath, this.filePath);
  }

  isHealthy() {
    try {
      const parsed = this.read();
      return Array.isArray(parsed.equipment) && Array.isArray(parsed.loans);
    } catch {
      return false;
    }
  }
}

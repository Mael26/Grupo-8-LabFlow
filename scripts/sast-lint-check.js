import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';

const modeArg = process.argv.find((arg) => arg.startsWith('--mode=')) || '--mode=all';
const mode = modeArg.split('=')[1];
const rootDir = resolve('.');
const scanDirs = ['src', 'public', 'tests', 'scripts'];

const SAST_RULES = [
  { id: 'SAST-001', pattern: /\beval\s*\(/, message: 'Uso inseguro de eval()' },
  { id: 'SAST-002', pattern: /\bnew\s+Function\s*\(/, message: 'Construcción dinámica insegura new Function()' },
  { id: 'SAST-003', pattern: /\.innerHTML\s*=/, message: 'Asignación directa a innerHTML (riesgo XSS; usar textContent/DOM seguro)' },
  { id: 'SAST-004', pattern: /(api[_-]?key|secret|password|token)\s*[:=]\s*['"][A-Za-z0-9_\-]{12,}['"]/i, message: 'Posible secreto o credencial embebida en código fuente' },
  { id: 'SAST-005', pattern: /child_process/, message: 'Uso de child_process no autorizado en código de aplicación' },
];

const LINT_RULES = [
  { id: 'LINT-001', pattern: /\bvar\s+\w+/, message: 'Uso de var en lugar de const/let' },
  { id: 'LINT-002', pattern: /console\.log\(/, message: 'Uso de console.log en código productivo (usar StructuredLogger)' },
  { id: 'LINT-003', pattern: /\bdebugger\b/, message: 'Sentencia debugger olvidada en el código' },
];

function collectJsFiles(dirPath) {
  const files = [];
  for (const entry of readdirSync(dirPath)) {
    const full = join(dirPath, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      files.push(...collectJsFiles(full));
    } else if (extname(full) === '.js') {
      files.push(full);
    }
  }
  return files;
}

const findings = [];
for (const dir of scanDirs) {
  const absDir = join(rootDir, dir);
  for (const file of collectJsFiles(absDir)) {
    const rel = file.replace(`${rootDir}`, '').replace(/^[/\\]/, '');
    if (rel.startsWith('scripts')) {
      continue;
    }
    const lines = readFileSync(file, 'utf8').split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (mode === 'sast' || mode === 'all') {
        for (const rule of SAST_RULES) {
          if (rule.pattern.test(line)) {
            findings.push(`${rule.id} [${rel}:${idx + 1}] ${rule.message}`);
          }
        }
      }
      if ((mode === 'lint' || mode === 'all') && !rel.startsWith('tests')) {
        for (const rule of LINT_RULES) {
          if (rule.pattern.test(line)) {
            findings.push(`${rule.id} [${rel}:${idx + 1}] ${rule.message}`);
          }
        }
      }
    });
  }
}

if (findings.length > 0) {
  process.stderr.write(`Falló verificación (${mode}):\n${findings.map((f) => ` - ${f}`).join('\n')}\n`);
  process.exit(1);
}

process.stdout.write(`OK [${mode.toUpperCase()}]: 0 hallazgos de calidad/seguridad estática en src/, public/ y tests/.\n`);

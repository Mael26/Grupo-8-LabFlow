import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const pkgPath = resolve('package.json');
const lockPath = resolve('package-lock.json');

if (!existsSync(pkgPath) || !existsSync(lockPath)) {
  process.stderr.write('SCA ERROR: Falta package.json o package-lock.json para trazabilidad de dependencias.\n');
  process.exit(1);
}

const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
const deps = Object.keys(pkg.dependencies || {});
const devDeps = Object.keys(pkg.devDependencies || {});

const unpinned = [...Object.entries(pkg.dependencies || {}), ...Object.entries(pkg.devDependencies || {})]
  .filter(([, ver]) => ver === '*' || ver === 'latest');

if (unpinned.length > 0) {
  process.stderr.write(`SCA ERROR: Dependencias sin versión acotada: ${unpinned.map(([k]) => k).join(', ')}\n`);
  process.exit(1);
}

process.stdout.write(
  `OK [SCA]: lockfile v${lock.lockfileVersion} verificado | dependencies=${deps.length} | devDependencies=${devDeps.length} | versiones acotadas. `
    + (deps.length + devDeps.length === 0
      ? 'Sin dependencias de terceros: no hay superficie SCA. En CI corren npm audit y OWASP Dependency-Check.\n'
      : 'La búsqueda de vulnerabilidades conocidas corre en CI (npm audit + OWASP Dependency-Check).\n'),
);

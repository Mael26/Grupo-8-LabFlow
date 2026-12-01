# LabFlow — Préstamo Express de Equipos de Laboratorio vía Código QR

> **Proyecto Final Integrador — `PLAG_M`** (*Pensamiento Lean y Prácticas Ágiles para el Desarrollo de Soluciones de TI*)
> **Grupo**: Grupo 8 (modalidad individual)
> **Autor**: Miguel Ángel Monroy Cárdenas — Ingeniería de Sistemas
> **Docentes**: Andrea Restrepo e Iván Sánchez
> **Versión actual**: `v1.1.0` (ver `git tag -l`)

## 1. Problema y propuesta de valor
En los laboratorios universitarios, prestar un osciloscopio, un kit Arduino o un multímetro suele implicar fila, planilla en papel o Excel y retención del carné, sin saber antes si el equipo está libre. La duración del trámite manual se **estima** en 8–12 minutos; ese valor **todavía no se ha cronometrado** con usuarios reales (ver `docs/09_Protocolo_Validacion_Real.md`).

**LabFlow** concentra el valor en 4 funcionalidades nucleares:
1. **Catálogo en tiempo real + etiqueta QR imprimible**: el QR sigue el estándar ISO/IEC 18004 (nivel M), se lee con la cámara de cualquier celular y abre LabFlow con el equipo precargado en Préstamo Express.
2. **Préstamo Express con cronómetro**: 3 pasos sin retención de carné, checklist físico inicial y bloqueo de doble préstamo (`HTTP 409`).
3. **Devolución verificada**: condición de retorno (`OPTIMO`, `CON_OBSERVACION`, `DANADO`); un equipo `DANADO` pasa automáticamente a `MANTENIMIENTO`.
4. **Panel semáforo + observabilidad**: préstamos al día / próximos a vencer / vencidos, tiempo medido de préstamo, logs JSON y `GET /health`.

## 2. Ejecución reproducible
- **Prerrequisito único**: Node.js `>= 22.5.0` (desarrollado con Node.js 24). Cero dependencias de terceros: no hay `npm install` ni base de datos externa.

```bash
cd 10_Proyecto_Final_Grupo_8_LabFlow/app
npm run verify          # Lint + SAST + SCA + pruebas automatizadas
npm start               # http://127.0.0.1:3080
```

Para escanear las etiquetas QR desde un celular en la misma red Wi-Fi:
```bash
# Windows PowerShell
$env:HOST="0.0.0.0"; $env:PUBLIC_BASE_URL="http://<IP-de-tu-PC>:3080"; npm start
```

Al primer arranque se crea `data/labflow-db.json` con **datos de demostración** (8 equipos y 3 préstamos marcados como `demo`). Esos préstamos **no cuentan** en las métricas de valor del panel. La carpeta `data/` está en `.gitignore`.

## 3. Verificación operativa (`/health` y logs)
```bash
curl http://127.0.0.1:3080/health
```
Respuesta esperada (`HTTP 200`): `{"status":"ok","service":"labflow-mvp","version":"1.1.0","storageOk":true,...}`.
Cada petición emite un log JSON por `stdout` con `requestId`, `method`, `path`, `statusCode` y `durationMs`; los campos sensibles (`password`, `token`, `secret`, `authorization`, `apikey`) se redactan.

## 4. Calidad, pruebas y pipeline DevSecOps
| Comando | Qué hace |
|---|---|
| `npm test` | 14 pruebas: dominio (`labflowService.test.js`), API HTTP + smoke (`httpApi.test.js`) y codificador QR con vector de referencia (`qrEncoder.test.js`). |
| `npm run test:coverage` | Cobertura del código de `src/` (excluye `tests/`). |
| `npm run lint` / `npm run security:sast` | Reglas estáticas locales (`eval`, `new Function`, `innerHTML`, secretos embebidos, `child_process`, `var`, `console.log`). |
| `npm run security:sca` | Verifica lockfile y versiones acotadas. Con 0 dependencias no hay superficie SCA; en CI corren `npm audit` y OWASP Dependency-Check. |
| `npm run metrics:flow` | Cycle Time y Throughput calculados desde el historial Git real. |

El workflow `.github/workflows/ci-devsecops.yml` ejecuta lint, pruebas con cobertura (lcov), smoke test de `/health`, CodeQL, SonarCloud (si existe el secreto `SONAR_TOKEN`), `npm audit`, OWASP Dependency-Check y empaqueta un artefacto versionado. Dependabot está configurado en `.github/dependabot.yml`.

**Configuración externa sin exponer secretos**: SonarCloud requiere crear el proyecto en sonarcloud.io y guardar el token en *GitHub → Settings → Secrets and variables → Actions → `SONAR_TOKEN`*. Ningún valor secreto vive en el repositorio (`.env` está ignorado; ver `.env.example`).

## 5. Estrategia de rollback (proporcional al tamaño del MVP)
- Volver a la última versión etiquetada que funcionaba: `git checkout v1.0.0-sprint2 && npm run verify && npm start`.
- Revertir un cambio en `main` sin reescribir historial: `git revert -m 1 <sha_del_merge> --no-edit && npm run verify`.
- Los datos viven en `data/labflow-db.json`: copiar el archivo antes de un cambio y restaurarlo si hace falta.

## 6. Transparencia: historial, datos y uso de IA
- **Historial Git**: cada historia se trabajó en su rama `feat/hu-01..04` y el historial se consolidó en el repositorio el 2026-11-27, por eso esas marcas de tiempo están muy próximas y no reflejan la duración de cada iteración. Las ramas `fix/*` y `chore/*` del 2026-11-30 corrigen hallazgos de una revisión de calidad.
- **Integración**: los merges `--no-ff` titulados "Merge pull request #N" son integraciones locales; los Pull Requests en GitHub se usan desde la publicación del repositorio.
- **Datos de validación**: la validación con usuarios reales está pendiente. El protocolo y la plantilla de registro están en `docs/09_Protocolo_Validacion_Real.md`.
- **Uso de IA**: el código, las pruebas y la documentación se construyeron con asistencia de agentes de IA (Claude), gobernados por `AGENTS.md` y `ARCHITECTURE.md`, ramas aisladas y compuertas automáticas (`npm run verify`, CodeQL). El autor es responsable de comprender y sustentar cada decisión.
- **Licencia**: MIT. Sin código de terceros; el codificador QR es una implementación propia del algoritmo público ISO/IEC 18004.

# LabFlow — Préstamo Express de Equipos de Laboratorio vía Código QR (<30 s)

> **Proyecto Final Integrador — `PLAG_M`** (*Pensamiento Lean y Prácticas Ágiles para el Desarrollo de Soluciones de TI*)  
> **Grupo**: Grupo 8 (Modalidad Individual)  
> **Autor**: Miguel Ángel Monroy Cárdenas — Ingeniería de Sistemas  
> **Docentes**: Andrea Restrepo e Iván Sánchez  

## 1. Problema y Propuesta de Valor (Océano Azul)
En los laboratorios universitarios, prestar un osciloscopio, kit Arduino o multímetro tarda entre **8 y 12 minutos** entre filas, formularios en papel/Excel y retención física del carné estudiantil, sin visibilidad previa de disponibilidad ni registro claro del estado físico al entregar o devolver.

**LabFlow** concentra todo el valor en **4 funcionalidades nucleares 100 % terminadas y verificables**:
1. **Catálogo en tiempo real + Etiqueta QR nativa (SVG)**: consulta instantánea de disponibilidad antes de ir al laboratorio.
2. **Préstamo Express en `<30 segundos`**: 3 pasos sin retención de carné, con cronómetro integrado, validación atómica contra doble préstamo y checklist físico inicial.
3. **Devolución verificada con trazabilidad de estado**: registro de condición física de retorno (`Óptimo`, `Con observación`, `Dañado → Mantenimiento automático`) y cálculo de puntualidad.
4. **Panel Semáforo SLA + Observabilidad DevOps**: visibilidad en vivo de préstamos *Al día*, *Próximos a vencer* y *Vencidos*, métricas de tiempo de atención, logs JSON estructurados y endpoint `/health`.

## 2. Requisitos y Ejecución Reproducible (Paso a Paso)
- **Prerrequisito único**: Node.js `>= 20.0.0` (probado en Node.js `v24.17.0`). **No requiere base de datos externa ni instalación de dependencias pesadas** (cero dependencias de terceros en producción, superficie de ataque SCA mínima).

```bash
# 1. Ubicarse en la carpeta de la aplicación
cd 10_Proyecto_Final_Grupo_8_LabFlow/app

# 2. (Opcional) Revisar variables de entorno disponibles en .env.example
#    Por defecto usa PORT=3080, HOST=127.0.0.1 y LABFLOW_DATA_PATH=./data/labflow-db.json

# 3. Ejecutar la suite completa de verificación (Lint + SAST + SCA + Pruebas automatizadas)
npm run verify

# 4. Iniciar la aplicación
npm start
```
Abrir en el navegador: `http://127.0.0.1:3080`

## 3. Verificación Operativa (`/health` y Logs)
Con el servidor en ejecución, comprobar salud y observabilidad:
```bash
curl http://127.0.0.1:3080/health
```
Respuesta esperada (`HTTP 200`):
```json
{
  "status": "ok",
  "service": "labflow-mvp",
  "version": "1.0.0",
  "uptimeSeconds": 12,
  "storageOk": true,
  "equipmentCount": 8,
  "activeLoansCount": 2,
  "timestamp": "2026-11-27T..."
}
```
Cada solicitud HTTP y operación de dominio emite logs JSON estructurados por `stdout` con `requestId`, `method`, `path`, `statusCode` y `durationMs`.

## 4. Calidad, Pruebas y Pipeline DevSecOps
- **Pruebas automatizadas (`npm test` / `npm run test:coverage`)**: pruebas unitarias de reglas de dominio (`tests/labflowService.test.js`) y pruebas de integración HTTP + Smoke Tests (`tests/httpApi.test.js`).
- **SAST y Lint (`npm run lint` y `npm run security:sast`)**: reglas estáticas locales + **GitHub CodeQL** y **SonarCloud** (`sonar-project.properties`) en `.github/workflows/ci-devsecops.yml`.
- **SCA (`npm run security:sca`)**: verificación de lockfile + `npm audit` + **OWASP Dependency-Check** + `.github/dependabot.yml`.
- **Contexto para IA (Vibe Engineering)**: `AGENTS.md`, `CLAUDE.md` y `ARCHITECTURE.md`.

## 5. Estrategia de Rollback
Ante una falla tras integrar cambios:
- Restaurar release anterior etiquetado: `git checkout v0.1.0-sprint1 && npm run verify && npm start`
- O revertir de forma segura en `main`: `git revert <sha_commit> --no-edit && npm run verify`

## 6. Reconocimiento de Uso de IA y Licencias
- Código desarrollado desde cero en JavaScript moderno (ESM) bajo licencia **MIT** sin código propietario de terceros.
- Se utilizó asistencia de IA bajo el enfoque *Vibe Engineering* (`AGENTS.md`, especificación previa por historias, revisión manual línea por línea y validación obligatoria mediante pruebas automatizadas, SAST y SCA).

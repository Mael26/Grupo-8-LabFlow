# Arquitectura y Operación — LabFlow MVP

## 1. Diseño por Capas (SOLID)
```text
[ Navegador Web (public/) ]
           │  HTTP / JSON + SVG QR
           ▼
[ Interfaces: src/interfaces/httpServer.js ]  <-- Seguridad HTTP, rutas, /health, logs
           │
           ▼
[ Aplicación: src/application/labflowService.js ] <-- Casos de uso (DIP/SRP)
           │
     ┌─────┴───────────────┐
     ▼                     ▼
[ Dominio: src/domain/ ]  [ Infraestructura: src/infrastructure/ ]
 - equipment.js + QR SVG    - jsonFileRepository.js (escritura atómica)
 - loan.js + SLA semáforo   - logger.js (JSON estructurado)
 - errors.js (tipados)
```

## 2. Contrato de Endpoints REST y Observabilidad
| Método y Ruta | Propósito | Códigos HTTP |
|---|---|---|
| `GET /health` | Comprobación operativa de salud (versión, uptime, almacenamiento, contadores) | `200`, `503` |
| `GET /api/equipment` | Catálogo en tiempo real filtrable por `?q=`, `?category=`, `?status=` | `200` |
| `POST /api/equipment` | Alta de nuevo equipo con código único normalizado | `201`, `400`, `409` |
| `GET /api/equipment/:code/qr` | Etiqueta SVG imprimible con QR estándar ISO/IEC 18004 nivel M (`src/domain/qrEncoder.js`) que codifica `http://<host>/?equipo=<código>` | `200`, `404` |
| `GET /api/loans` | Listado de préstamos (`?active=true` para activos con semáforo SLA) | `200` |
| `POST /api/loans` | Préstamo Express `<30 s` con checklist físico inicial y bloqueo atómico | `201`, `400`, `404`, `409` |
| `POST /api/loans/:id/return` | Devolución verificada con estado físico (`OPTIMO`, `CON_OBSERVACION`, `DANADO`) | `200`, `400`, `404`, `409` |
| `GET /api/dashboard` | Panel operativo: semáforo SLA, tiempos promedio express y cumplimiento | `200` |

## 3. Seguridad y Controles Implementados
- Cabeceras defensivas en todas las respuestas: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Content-Security-Policy`, `Referrer-Policy: no-referrer`.
- Límite estricto de tamaño de payload JSON (`64 KB`) y protección contra *path traversal* al servir `public/`.
- Escapado seguro en frontend (`textContent` / construcción DOM controlada) evitando XSS reflejado o almacenado.
- Cero secretos en código fuente; configuración exclusiva vía variables de entorno.

## 4. Plan de Recuperación (*Rollback*)
Se evita sobreingeniería (sin combinar Blue-Green + Feature Flags innecesariamente en un MVP compacto). Ante un fallo detectado por `/health` o *Smoke Test* tras un despliegue:
1. **Rollback por etiqueta Git versionada**:
   ```bash
   git tag -l
   git checkout v0.1.0-sprint1
   npm run verify && npm start
   ```
2. **Rollback sin reescribir historial en `main`**:
   ```bash
   git revert <commit_defectuoso> --no-edit
   npm run verify
   ```
3. **Respaldo de datos**: antes de actualizar versión, copiar `data/labflow-db.json` a `data/backup-<fecha>.json` para restaurar estado en segundos si fuese necesario.

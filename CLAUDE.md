# CLAUDE.md — Guía Operativa de Contexto del Proyecto LabFlow

Este repositorio implementa **LabFlow (Grupo 8 — PLAG_M)**, MVP de préstamo express de equipos de laboratorio universitario vía código QR en `<30 s`.

## Reglas Rápidas
- Lee y respeta obligatoriamente `AGENTS.md` y `ARCHITECTURE.md` antes de proponer cambios.
- Mantén el alcance enfocado en las **4 funcionalidades nucleares**: Catálogo + QR, Préstamo Express `<30 s`, Devolución con checklist de estado físico y Panel Semáforo + `/health`.
- Ejecuta `npm run verify` tras cada cambio; no se acepta código que falle pruebas, linter o reglas SAST/SCA.
- No agregues secretos, tokens ni dependencias externas no justificadas.
- Al modificar contratos de API, actualiza `ARCHITECTURE.md` y las pruebas de integración en `tests/httpApi.test.js`.

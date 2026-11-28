# AGENTS.md — Harness de Ingeniería para Asistentes y Agentes de IA (LabFlow)

> Principio rector (*Vibe Engineering*, `Agente = Modelo + Harness`): ningún código generado por IA se integra sin especificación previa (SDD), cumplimiento de arquitectura SOLID, pruebas automatizadas en verde (TDD) y revisión consciente humana (*Human-in-the-Loop*).

## 1. Arquitectura Obligatoria (Clean Architecture + SOLID)
- `src/domain/`: Entidades, validaciones puras y errores tipados. **Prohibido** importar `node:http`, `node:fs` o detalles de infraestructura.
- `src/application/`: Casos de uso (`LabFlowService`) con inyección de dependencias (`repository`, `logger`, `clock`) respetando **DIP** y **SRP**.
- `src/infrastructure/`: Persistencia atómica en archivo JSON (`JsonFileRepository`), repositorio en memoria para pruebas (`InMemoryRepository`) y logger JSON estructurado (`Logger`).
- `src/interfaces/`: Capa HTTP (`httpServer.js`) encargada únicamente de ruteo, cabeceras de seguridad, serialización JSON y servicio de archivos estáticos.
- `public/`: Interfaz web responsiva desacoplada consumiendo exclusivamente la API REST (`/api/*` y `/health`).

## 2. Reglas de Seguridad y Calidad (Quality Gates No Negociables)
1. **Cero secretos en código o repositorio**: toda configuración dinámica se lee por variables de entorno (`PORT`, `HOST`, `LABFLOW_DATA_PATH`, `APP_VERSION`).
2. **Prevención de vulnerabilidades**: prohibido usar `eval`, `new Function`, interpolación insegura en `innerHTML` con datos de usuario o acceso de rutas fuera de `public/`.
3. **Validación atómica de dominio**: jamás permitir doble préstamo sobre un equipo cuyo estado no sea `DISPONIBLE`.
4. **Cero dependencias innecesarias**: priorizar módulos nativos de Node.js (`node:http`, `node:test`, `node:fs`, `node:crypto`) para minimizar superficie de ataque SCA.

## 3. Flujo de Trabajo SDD + Git
1. Toda tarea parte de una Historia de Usuario con criterios de aceptación verificables (`Dado/Cuando/Entonces`) y se implementa en una **rama aislada** (`feat/hu-XX-...`, `fix/...`).
2. Escribir o actualizar pruebas en `tests/` verificando caso feliz y casos de error/borde antes de abrir Pull Request.
3. Antes de fusionar a `main`, ejecutar obligatoriamente `npm run verify` (`lint` + `security:sast` + `security:sca` + `test`) con código de salida `0`.
4. Mantener cambios pequeños y comprensibles para preservar el *DevEx* y evitar fatiga de revisión.

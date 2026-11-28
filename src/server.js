import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LabFlowService } from './application/labflowService.js';
import { JsonFileRepository } from './infrastructure/jsonFileRepository.js';
import { StructuredLogger } from './infrastructure/logger.js';
import { createLabFlowHttpServer } from './interfaces/httpServer.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');

const PORT = Number(process.env.PORT || 3080);
const HOST = process.env.HOST || '127.0.0.1';
const APP_VERSION = process.env.APP_VERSION || '1.0.0';
const LOG_LEVEL = process.env.LOG_LEVEL || 'info';
const DATA_PATH = resolve(rootDir, process.env.LABFLOW_DATA_PATH || './data/labflow-db.json');
const PUBLIC_DIR = resolve(rootDir, './public');

const logger = new StructuredLogger({ level: LOG_LEVEL });
const repository = new JsonFileRepository(DATA_PATH);
const service = new LabFlowService({ repository, logger, appVersion: APP_VERSION });
const server = createLabFlowHttpServer({ service, logger, publicDir: PUBLIC_DIR });

server.listen(PORT, HOST, () => {
  logger.info('server_started', {
    url: `http://${HOST}:${PORT}`,
    version: APP_VERSION,
    dataPath: DATA_PATH,
  });
});

function shutdown(signal) {
  logger.info('server_shutdown_requested', { signal });
  server.close(() => {
    logger.info('server_stopped', { signal });
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

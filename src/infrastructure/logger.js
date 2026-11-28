const SENSITIVE_KEYS = ['password', 'token', 'secret', 'authorization', 'apikey'];

function sanitizePayload(payload = {}) {
  const clean = {};
  for (const [key, value] of Object.entries(payload)) {
    const isSensitive = SENSITIVE_KEYS.some((word) => key.toLowerCase().includes(word));
    clean[key] = isSensitive ? '[REDACTED]' : value;
  }
  return clean;
}

export class StructuredLogger {
  constructor({ level = 'info', sink = (line) => process.stdout.write(`${line}\n`) } = {}) {
    this.level = level;
    this.sink = sink;
  }

  log(level, event, payload = {}) {
    if (this.level === 'silent') {
      return;
    }
    const entry = {
      timestamp: new Date().toISOString(),
      level,
      service: 'labflow-mvp',
      event,
      ...sanitizePayload(payload),
    };
    this.sink(JSON.stringify(entry));
  }

  info(event, payload) {
    this.log('info', event, payload);
  }

  warn(event, payload) {
    this.log('warn', event, payload);
  }

  error(event, payload) {
    this.log('error', event, payload);
  }
}

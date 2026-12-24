const LEVELS = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
}

const REDACTED_KEYS = new Set([
  'email',
  'recipient',
  'to',
  'phone',
  'message',
  'projectbrief',
  'topic',
  'name',
  'authorname',
  'token',
  'trackingtoken',
  'managetoken',
  'password',
  'passwordhash',
  'authorization',
  'cookie',
  'api-key',
  'apikey',
  'brevo_api_key',
  'token_pepper',
  'turnstile_secret',
  'ip',
  'useragent',
  'user-agent',
  'database_url',
])

function redactValue(value, depth = 0) {
  if (depth > 4) return '[TRUNCATED]'
  if (value === null || value === undefined) return value
  if (value instanceof Error) {
    return {
      name: value.name,
      code: value.code,
      message: value.message,
    }
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item, depth + 1))
  }
  if (typeof value === 'object') {
    const out = {}
    for (const [key, item] of Object.entries(value)) {
      if (REDACTED_KEYS.has(key.toLowerCase())) {
        out[key] = '[REDACTED]'
      } else {
        out[key] = redactValue(item, depth + 1)
      }
    }
    return out
  }
  return value
}

export function createLogger(level = 'info', sink = (line) => process.stdout.write(`${line}\n`)) {
  const threshold = LEVELS[level] ?? LEVELS.info

  function emit(entryLevel, message, fields = {}) {
    if ((LEVELS[entryLevel] ?? LEVELS.info) < threshold) return
    const record = {
      ts: new Date().toISOString(),
      level: entryLevel,
      msg: message,
      ...redactValue(fields),
    }
    sink(JSON.stringify(record))
  }

  return {
    debug: (message, fields) => emit('debug', message, fields),
    info: (message, fields) => emit('info', message, fields),
    warn: (message, fields) => emit('warn', message, fields),
    error: (message, fields) => emit('error', message, fields),
  }
}

export const silentLogger = {
  debug() {},
  info() {},
  warn() {},
  error() {},
}

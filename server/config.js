import fs from 'node:fs'
import path from 'node:path'
import dotenv from 'dotenv'
import { z } from 'zod'

dotenv.config({ path: '.env.backend', quiet: true })

const configSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  DATABASE_URL: z.string().optional().default(''),
  PGSSL: z.enum(['require', 'disable', 'auto']).optional().default('auto'),
  PG_POOL_MAX: z.coerce.number().int().min(1).max(20).default(5),
  SQLITE_PATH: z.string().optional().default('./data/dev.sqlite'),
  SQLITE_DATABASE: z.string().optional().default(''),
  PUBLIC_SITE_URL: z.string().url().optional(),
  SITE_URL: z.string().url().optional(),
  CORS_ORIGINS: z.string().optional(),
  CORS_ORIGIN: z.string().optional(),
  TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(1),
  TIMEZONE: z.string().optional(),
  DEFAULT_TIMEZONE: z.string().optional(),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  TOKEN_PEPPER: z.string().optional().default(''),
  EMAIL_PROVIDER: z.enum(['console', 'brevo']).default('console'),
  BREVO_API_KEY: z.string().optional().default(''),
  EMAIL_FROM_ADDRESS: z.string().optional().default(''),
  EMAIL_FROM_NAME: z.string().optional().default('Ismail Software House'),
  OWNER_NOTIFY_EMAIL: z.string().optional().default(''),
  ADMIN_NOTIFY_EMAIL: z.string().optional().default(''),
  ADMIN_EMAIL: z.string().optional().default(''),
  ADMIN_PASSWORD_HASH: z.string().optional().default(''),
  TURNSTILE_SECRET: z.string().optional().default(''),
  SEED_ON_START: z.enum(['true', 'false', '']).optional().default(''),
  SENTRY_DSN: z.string().optional().default(''),
  OUTBOX_POLL_MS: z.coerce.number().int().min(1000).max(300000).default(15000),
})

function isValidTimeZone(value) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value }).format()
    return true
  } catch {
    return false
  }
}

export function loadServerConfig(env = process.env) {
  const parsed = configSchema.safeParse(env)
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join('.') || 'env').join(', ')
    throw new Error(`Invalid server configuration: ${fields}`)
  }

  const data = parsed.data
  const siteUrl = (data.PUBLIC_SITE_URL || data.SITE_URL || 'http://localhost:5173').replace(/\/$/, '')
  const rawCors = data.CORS_ORIGINS ?? data.CORS_ORIGIN ?? siteUrl
  const corsOrigins = rawCors
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean)
  const timezone = data.TIMEZONE || data.DEFAULT_TIMEZONE || 'Asia/Karachi'
  const ownerNotifyEmail = (data.OWNER_NOTIFY_EMAIL || data.ADMIN_NOTIFY_EMAIL || '').trim()
  const sqlitePath = path.resolve(data.SQLITE_DATABASE || data.SQLITE_PATH || './data/dev.sqlite')
  const seedOnStart = data.SEED_ON_START === '' ? data.NODE_ENV !== 'production' : data.SEED_ON_START === 'true'

  if (!isValidTimeZone(timezone)) {
    throw new Error(`Invalid TIMEZONE: ${timezone}`)
  }

  if (data.NODE_ENV === 'production') {
    if (!data.DATABASE_URL) {
      throw new Error('DATABASE_URL is required in production')
    }
    if (!data.TOKEN_PEPPER || data.TOKEN_PEPPER.length < 32) {
      throw new Error('TOKEN_PEPPER must contain at least 32 characters in production')
    }
    if (corsOrigins.includes('*')) {
      throw new Error('CORS_ORIGINS cannot contain wildcard * in production')
    }
    if (data.EMAIL_PROVIDER === 'brevo' && (!data.BREVO_API_KEY || !data.EMAIL_FROM_ADDRESS)) {
      throw new Error('BREVO_API_KEY and EMAIL_FROM_ADDRESS are required when EMAIL_PROVIDER=brevo')
    }
  }

  return {
    NODE_ENV: data.NODE_ENV,
    PORT: data.PORT,
    DATABASE_URL: data.DATABASE_URL,
    PGSSL: data.PGSSL,
    PG_POOL_MAX: data.PG_POOL_MAX,
    SQLITE_PATH: data.SQLITE_PATH,
    sqlitePath,
    PUBLIC_SITE_URL: siteUrl,
    CORS_ORIGINS: rawCors,
    corsOrigins,
    TRUST_PROXY: data.TRUST_PROXY,
    TIMEZONE: timezone,
    LOG_LEVEL: data.LOG_LEVEL,
    TOKEN_PEPPER: data.TOKEN_PEPPER || 'local-development-token-pepper-not-for-production',
    EMAIL_PROVIDER: data.EMAIL_PROVIDER,
    BREVO_API_KEY: data.BREVO_API_KEY,
    EMAIL_FROM_ADDRESS: data.EMAIL_FROM_ADDRESS,
    EMAIL_FROM_NAME: data.EMAIL_FROM_NAME || 'Ismail Software House',
    OWNER_NOTIFY_EMAIL: ownerNotifyEmail,
    ADMIN_EMAIL: data.ADMIN_EMAIL.trim(),
    ADMIN_PASSWORD_HASH: data.ADMIN_PASSWORD_HASH.trim(),
    TURNSTILE_SECRET: data.TURNSTILE_SECRET.trim(),
    seedOnStart,
    SENTRY_DSN: data.SENTRY_DSN.trim(),
    OUTBOX_POLL_MS: data.OUTBOX_POLL_MS,
  }
}

export function ensureDataDirectory(databasePath) {
  if (databasePath === ':memory:') return
  fs.mkdirSync(path.dirname(databasePath), { recursive: true })
}

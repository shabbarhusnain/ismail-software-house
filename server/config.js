import fs from 'node:fs'
import path from 'node:path'
import dotenv from 'dotenv'
import { z } from 'zod'

dotenv.config({ path: '.env.backend' })

const configSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  DATABASE_URL: z.string().optional(),
  SQLITE_PATH: z.string().default('./data/dev.sqlite'),
  PUBLIC_SITE_URL: z.string().url().default('http://localhost:5173'),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  TIMEZONE: z.string().default('Asia/Karachi'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  TOKEN_PEPPER: z.string().optional(),
})

export function loadServerConfig(env = process.env) {
  const parsed = configSchema.safeParse(env)
  if (!parsed.success) {
    throw new Error(`Invalid server configuration: ${parsed.error.issues.map((issue) => issue.path.join('.')).join(', ')}`)
  }
  if (parsed.data.NODE_ENV === 'production') {
    if (!parsed.data.DATABASE_URL) throw new Error('DATABASE_URL is required in production')
    if (!parsed.data.TOKEN_PEPPER || parsed.data.TOKEN_PEPPER.length < 32) {
      throw new Error('TOKEN_PEPPER must contain at least 32 characters in production')
    }
  }
  return {
    ...parsed.data,
    sqlitePath: path.resolve(parsed.data.SQLITE_PATH),
  }
}

export function ensureDataDirectory(databasePath) {
  fs.mkdirSync(path.dirname(databasePath), { recursive: true })
}

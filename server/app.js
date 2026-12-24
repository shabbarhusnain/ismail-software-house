import { loadServerConfig } from './config.js'
import { createApp } from './createApp.js'
import { runMigrations } from './db/migrations.js'
import { createPostgresDb } from './db/postgres.js'
import { seedDatabase } from './db/seed.js'
import { createSqliteDb } from './db/sqlite.js'
import { createLogger } from './logger.js'

const config = loadServerConfig()
const logger = createLogger(config.LOG_LEVEL)

const db = config.DATABASE_URL
  ? createPostgresDb(config)
  : createSqliteDb(config.sqlitePath)

logger.info('db_connecting', { dialect: db.dialect })
await runMigrations(db)
if (config.seedOnStart) {
  const seeded = await seedDatabase(db, { onlyIfEmpty: true })
  if (seeded.seeded) logger.info('db_seeded', { dialect: db.dialect })
}

const { app, outbox } = createApp({ db, config, logger })
const stopWorker = outbox.startWorker(config.OUTBOX_POLL_MS)

// Recover any pending outbox items left from a previous restart
void outbox.processPending()

const server = app.listen(config.PORT, () => {
  logger.info('server_listening', {
    port: config.PORT,
    env: config.NODE_ENV,
    dialect: db.dialect,
    emailProvider: config.EMAIL_PROVIDER,
  })
})
server.requestTimeout = 30000
server.headersTimeout = 35000

async function shutdown(signal) {
  logger.info('server_shutting_down', { signal })
  stopWorker()
  server.close(async () => {
    try {
      await db.close()
    } catch {
      // ignore close errors during exit
    }
    logger.info('server_stopped')
    process.exit(0)
  })
  setTimeout(() => process.exit(1), 10000).unref()
}

process.on('SIGTERM', () => void shutdown('SIGTERM'))
process.on('SIGINT', () => void shutdown('SIGINT'))

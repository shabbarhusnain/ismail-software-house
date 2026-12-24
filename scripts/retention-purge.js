import { loadServerConfig } from '../server/config.js'
import { createPostgresDb } from '../server/db/postgres.js'
import { createSqliteDb } from '../server/db/sqlite.js'

const config = loadServerConfig()
const db = config.DATABASE_URL
  ? createPostgresDb(config)
  : createSqliteDb(config.sqlitePath)

const cutoff = new Date()
cutoff.setUTCMonth(cutoff.getUTCMonth() - 24)
const cutoffIso = cutoff.toISOString()

const bookings = await db.run('DELETE FROM bookings WHERE created_at < ?', [cutoffIso])
const leads = await db.run('DELETE FROM leads WHERE created_at < ?', [cutoffIso])
await db.close()

process.stdout.write(JSON.stringify({
  cutoff: cutoffIso,
  deletedBookings: bookings.changes,
  deletedLeads: leads.changes,
}) + '\n')

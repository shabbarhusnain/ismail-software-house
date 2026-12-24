import { runMigrations } from './db/migrations.js'
import { createPostgresDb } from './db/postgres.js'
import { loadServerConfig } from './config.js'

export async function migrate(pool) {
  const config = loadServerConfig()
  const db = pool
    ? {
      dialect: 'postgres',
      exec: (sql) => pool.query(sql),
      all: async (sql, params = []) => {
        let i = 0
        const pgSql = sql.replace(/\?/g, () => `$${(i += 1)}`)
        return (await pool.query(pgSql, params)).rows
      },
      run: async (sql, params = []) => {
        let i = 0
        const pgSql = sql.replace(/\?/g, () => `$${(i += 1)}`)
        const r = await pool.query(pgSql, params)
        return { changes: Number(r.rowCount || 0) }
      },
    }
    : createPostgresDb(config)
  await runMigrations(db)
  if (!pool) await db.close()
}

import { seedDatabase } from './db/seed.js'
import { createPostgresDb } from './db/postgres.js'
import { loadServerConfig } from './config.js'

export async function seed(pool) {
  const config = loadServerConfig()
  const db = pool
    ? {
      dialect: 'postgres',
      get: async (sql, params = []) => {
        let i = 0
        const pgSql = sql.replace(/\?/g, () => `$${(i += 1)}`)
        return (await pool.query(pgSql, params)).rows[0] || null
      },
      run: async (sql, params = []) => {
        let i = 0
        const pgSql = sql.replace(/\?/g, () => `$${(i += 1)}`)
        const r = await pool.query(pgSql, params)
        return { changes: Number(r.rowCount || 0) }
      },
      transaction: async (fn) => {
        const client = await pool.connect()
        const tx = {
          dialect: 'postgres',
          get: async (sql, params = []) => {
            let i = 0
            const pgSql = sql.replace(/\?/g, () => `$${(i += 1)}`)
            return (await client.query(pgSql, params)).rows[0] || null
          },
          run: async (sql, params = []) => {
            let i = 0
            const pgSql = sql.replace(/\?/g, () => `$${(i += 1)}`)
            const r = await client.query(pgSql, params)
            return { changes: Number(r.rowCount || 0) }
          },
        }
        try {
          await client.query('BEGIN')
          const res = await fn(tx)
          await client.query('COMMIT')
          return res
        } catch (err) {
          await client.query('ROLLBACK').catch(() => {})
          throw err
        } finally {
          client.release()
        }
      },
    }
    : createPostgresDb(config)
  const result = await seedDatabase(db, { onlyIfEmpty: false })
  if (!pool) await db.close()
  return result
}

import { DatabaseSync } from 'node:sqlite'
import { ensureDataDirectory } from '../config.js'

export function createSqliteDb(sqlitePath) {
  ensureDataDirectory(sqlitePath)
  const raw = new DatabaseSync(sqlitePath)
  raw.exec('PRAGMA foreign_keys = ON')
  raw.exec('PRAGMA journal_mode = WAL')
  raw.exec('PRAGMA busy_timeout = 5000')

  function bindParams(params = []) {
    return params.map((value) => {
      if (value === undefined) return null
      if (typeof value === 'boolean') return value ? 1 : 0
      if (value instanceof Date) return value.toISOString()
      return value
    })
  }

  let txChain = Promise.resolve()

  const adapter = {
    dialect: 'sqlite',
    raw,
    async exec(sql) {
      raw.exec(sql)
    },
    async get(sql, params = []) {
      const stmt = raw.prepare(sql)
      return stmt.get(...bindParams(params)) || null
    },
    async all(sql, params = []) {
      const stmt = raw.prepare(sql)
      return stmt.all(...bindParams(params))
    },
    async run(sql, params = []) {
      const stmt = raw.prepare(sql)
      const result = stmt.run(...bindParams(params))
      return { changes: Number(result.changes || 0) }
    },
    transaction(fn, { immediate = false } = {}) {
      const runTx = async () => {
        raw.exec(immediate ? 'BEGIN IMMEDIATE' : 'BEGIN')
        try {
          const result = await fn(adapter)
          raw.exec('COMMIT')
          return result
        } catch (error) {
          try {
            raw.exec('ROLLBACK')
          } catch {
            // Ignore rollback failure when transaction already ended
          }
          throw error
        }
      }
      const next = txChain.then(runTx, runTx)
      txChain = next.then(() => undefined, () => undefined)
      return next
    },
    async ping() {
      const row = raw.prepare('SELECT 1 AS ok').get()
      return row?.ok === 1
    },
    async close() {
      raw.close()
    },
  }

  return adapter
}

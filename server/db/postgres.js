import pg from 'pg'

const { Pool } = pg

export function convertPlaceholders(sql) {
  let index = 0
  let inSingle = false
  let inDouble = false
  let out = ''

  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i]
    const next = sql[i + 1]
    if (ch === "'" && !inDouble) {
      out += ch
      if (inSingle && next === "'") {
        out += next
        i += 1
      } else {
        inSingle = !inSingle
      }
      continue
    }
    if (ch === '"' && !inSingle) {
      out += ch
      inDouble = !inDouble
      continue
    }
    if (ch === '?' && !inSingle && !inDouble) {
      index += 1
      out += `$${index}`
      continue
    }
    out += ch
  }
  return out
}

function isTransientConnectionError(error) {
  const code = error?.code || ''
  const message = String(error?.message || '').toLowerCase()
  return (
    ['ECONNRESET', 'ETIMEDOUT', '57P01', '57P02', '57P03', '08000', '08003', '08006'].includes(code)
    || message.includes('connection terminated')
    || message.includes('timeout')
  )
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function createRunner(executor) {
  async function execQuery(sql, params = [], retry = true) {
    const pgSql = convertPlaceholders(sql)
    let attempt = 0
    while (true) {
      try {
        return await executor.query(pgSql, params)
      } catch (error) {
        if (retry && attempt < 2 && isTransientConnectionError(error)) {
          attempt += 1
          await delay(150 * attempt)
          continue
        }
        throw error
      }
    }
  }

  return {
    dialect: 'postgres',
    async exec(sql) {
      await executor.query(sql)
    },
    async get(sql, params = []) {
      const result = await execQuery(sql, params)
      return result.rows[0] || null
    },
    async all(sql, params = []) {
      const result = await execQuery(sql, params)
      return result.rows
    },
    async run(sql, params = []) {
      const result = await execQuery(sql, params)
      return { changes: Number(result.rowCount || 0) }
    },
  }
}

export function createPostgresDb(config) {
  const ssl = config.PGSSL === 'disable'
    ? false
    : config.PGSSL === 'require' || config.DATABASE_URL.includes('sslmode=require')
      ? { rejectUnauthorized: true }
      : config.NODE_ENV === 'production'
        ? { rejectUnauthorized: true }
        : false

  const pool = new Pool({
    connectionString: config.DATABASE_URL,
    ssl,
    max: config.PG_POOL_MAX || 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    statement_timeout: 10000,
  })

  const base = createRunner(pool)

  return {
    ...base,
    pool,
    async transaction(fn) {
      const client = await pool.connect()
      const txBase = createRunner(client)
      const tx = {
        ...txBase,
        async advisoryLock(key) {
          await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [String(key)])
        },
        async transaction(innerFn) {
          return innerFn(tx)
        },
      }
      try {
        await client.query('BEGIN')
        const result = await fn(tx)
        await client.query('COMMIT')
        return result
      } catch (error) {
        try {
          await client.query('ROLLBACK')
        } catch {
          // Ignore rollback failure when connection dropped
        }
        throw error
      } finally {
        client.release()
      }
    },
    async ping() {
      const result = await base.get('SELECT 1 AS ok')
      return result?.ok === 1
    },
    async close() {
      await pool.end()
    },
  }
}

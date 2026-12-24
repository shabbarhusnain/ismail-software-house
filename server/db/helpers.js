export function boolParam(db, value) {
  return db.dialect === 'postgres' ? Boolean(value) : (value ? 1 : 0)
}

export function isTrue(value) {
  return value === true || value === 1 || value === '1' || value === 't' || value === 'true'
}

export function parseJsonArray(value) {
  if (Array.isArray(value)) return value.map(String)
  if (typeof value !== 'string' || !value.trim()) return []
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed.map(String) : []
  } catch {
    return []
  }
}

export function parseJsonObject(value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value
  if (typeof value !== 'string' || !value.trim()) return {}
  try {
    const parsed = JSON.parse(value)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

export function boolSql(db, value) {
  return db.dialect === 'postgres' ? (value ? 'true' : 'false') : (value ? '1' : '0')
}

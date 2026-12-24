export function isValidTimeZone(timeZone) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format()
    return true
  } catch {
    return false
  }
}

export function localDateString(timeZone = 'Asia/Karachi', date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}`
}

export function addDays(dateString, days) {
  const date = new Date(`${dateString}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function weekdayForDate(dateString) {
  return new Date(`${dateString}T00:00:00Z`).getUTCDay()
}

export function dateTimeInZone(dateString, timeString, timeZone = 'Asia/Karachi') {
  if (!isValidTimeZone(timeZone)) return null
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString)
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(timeString)
  if (!dateMatch || !timeMatch) return null
  const year = Number(dateMatch[1])
  const month = Number(dateMatch[2])
  const day = Number(dateMatch[3])
  const hour = Number(timeMatch[1])
  const minute = Number(timeMatch[2])
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return null

  const target = Date.UTC(year, month - 1, day, hour, minute)
  let candidate = target
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })

  for (let i = 0; i < 4; i += 1) {
    const parts = formatter.formatToParts(new Date(candidate))
    const values = Object.fromEntries(parts.map((part) => [part.type, Number(part.value)]))
    const shown = Date.UTC(values.year, values.month - 1, values.day, values.hour, values.minute)
    candidate += target - shown
  }

  const finalParts = formatter.formatToParts(new Date(candidate))
  const finalValues = Object.fromEntries(finalParts.map((part) => [part.type, Number(part.value)]))
  if (
    finalValues.year !== year
    || finalValues.month !== month
    || finalValues.day !== day
    || finalValues.hour !== hour
    || finalValues.minute !== minute
  ) {
    return null
  }
  return new Date(candidate)
}

export function formatInZone(dateInput, timeZone = 'Asia/Karachi') {
  const date = new Date(dateInput)
  if (!Number.isFinite(date.getTime())) return ''
  const formatted = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date)
  const label = timeZone === 'Asia/Karachi' ? 'Pakistan time' : timeZone
  return `${formatted} (${label})`
}

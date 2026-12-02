import { createHash, randomInt } from 'node:crypto'
import nodemailer from 'nodemailer'
import { Client, Databases, Permission, Query, Role } from 'node-appwrite'

export function response(res, status, body) {
  return res.json(body, status)
}

export function parseBody(req) {
  if (typeof req.bodyJson === 'object' && req.bodyJson !== null) return req.bodyJson
  return JSON.parse(req.body || '{}')
}

export function getDatabases() {
  const missing = ['APPWRITE_ENDPOINT', 'APPWRITE_PROJECT_ID', 'APPWRITE_API_KEY', 'APPWRITE_DATABASE_ID']
    .filter((name) => !process.env[name])
  if (missing.length) throw new Error(`Missing Appwrite variables: ${missing.join(', ')}`)

  const client = new Client()
    .setEndpoint(process.env.APPWRITE_ENDPOINT)
    .setProject(process.env.APPWRITE_PROJECT_ID)
    .setKey(process.env.APPWRITE_API_KEY)
  return new Databases(client)
}

export function sha256(value) {
  return createHash('sha256').update(value).digest('hex')
}

export function getRequestHash(req, email) {
  const forwardedIp = req.headers?.['x-forwarded-for']?.split(',')[0]?.trim()
    || req.headers?.['x-appwrite-user-ip']
  return sha256(forwardedIp || email)
}

export async function withinRateLimit(databases, collectionId, requestHash, email) {
  const databaseId = process.env.APPWRITE_DATABASE_ID
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString()
  const [byIp, byEmail] = await Promise.all([
    databases.listDocuments({
      databaseId,
      collectionId,
      queries: [Query.equal('requestHash', requestHash), Query.orderDesc('$createdAt'), Query.limit(5)],
    }),
    databases.listDocuments({
      databaseId,
      collectionId,
      queries: [Query.equal('email', email), Query.orderDesc('$createdAt'), Query.limit(3)],
    }),
  ])
  const recent = (documents) => documents.filter((document) => document.$createdAt >= since).length
  return recent(byIp.documents) < 5 && recent(byEmail.documents) < 3
}

export async function uniqueReference(databases, collectionId, prefix) {
  const year = new Date().getUTCFullYear()
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const suffix = String(randomInt(0, 10000)).padStart(4, '0')
    const ref = `ISH-${prefix}-${year}-${suffix}`
    const result = await databases.listDocuments({
      databaseId: process.env.APPWRITE_DATABASE_ID,
      collectionId,
      queries: [Query.equal('ref', ref), Query.limit(1)],
    })
    if (!result.total) return ref
  }
  throw new Error(`Unable to allocate a unique ${prefix} reference.`)
}

export function internalPermissions() {
  const missing = ['APPWRITE_TEAM_ADMINS', 'APPWRITE_TEAM_STAFF'].filter((name) => !process.env[name])
  if (missing.length) throw new Error(`Missing team variables: ${missing.join(', ')}`)
  return [
    Permission.read(Role.team(process.env.APPWRITE_TEAM_ADMINS)),
    Permission.update(Role.team(process.env.APPWRITE_TEAM_ADMINS)),
    Permission.delete(Role.team(process.env.APPWRITE_TEAM_ADMINS)),
    Permission.read(Role.team(process.env.APPWRITE_TEAM_STAFF)),
    Permission.update(Role.team(process.env.APPWRITE_TEAM_STAFF)),
  ]
}

export function adminPermissions() {
  if (!process.env.APPWRITE_TEAM_ADMINS) throw new Error('Missing APPWRITE_TEAM_ADMINS.')
  return [
    Permission.read(Role.team(process.env.APPWRITE_TEAM_ADMINS)),
    Permission.update(Role.team(process.env.APPWRITE_TEAM_ADMINS)),
    Permission.delete(Role.team(process.env.APPWRITE_TEAM_ADMINS)),
  ]
}

export function createMailer() {
  const required = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD', 'MAIL_FROM_SALES', 'ADMIN_NOTIFY_EMAIL']
  const missing = required.filter((name) => !process.env[name])
  if (missing.length) throw new Error(`Missing mail variables: ${missing.join(', ')}`)
  const port = Number(process.env.SMTP_PORT)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('SMTP_PORT must be a valid TCP port.')
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
  })
}

export function assertSiteUrl() {
  if (!process.env.SITE_URL) throw new Error('Missing SITE_URL.')
  let url
  try {
    url = new URL(process.env.SITE_URL)
  } catch {
    throw new Error('SITE_URL must be an absolute website URL.')
  }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('SITE_URL must be an HTTP(S) origin without credentials, query, or fragment.')
  }
  return url.origin
}

export function isValidTimeZone(timeZone) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format()
    return true
  } catch {
    return false
  }
}

function localParts(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  return Object.fromEntries(parts.map(({ type, value }) => [type, Number(value)]))
}

export function dateTimeInZone(date, time, timeZone) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  const timeMatch = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(time)
  if (!match || !timeMatch || !isValidTimeZone(timeZone)) return null
  const [, year, month, day] = match
  const [, hour, minute, second = '0'] = timeMatch
  if (Number(hour) > 23 || Number(minute) > 59 || Number(second) > 59) return null
  const target = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second))
  const desired = { year: Number(year), month: Number(month), day: Number(day), hour: Number(hour), minute: Number(minute), second: Number(second) }
  if (new Date(target).getUTCFullYear() !== desired.year || new Date(target).getUTCMonth() + 1 !== desired.month || new Date(target).getUTCDate() !== desired.day) return null

  let candidate = target
  for (let iteration = 0; iteration < 4; iteration += 1) {
    const shown = localParts(new Date(candidate), timeZone)
    const represented = Date.UTC(shown.year, shown.month - 1, shown.day, shown.hour, shown.minute, shown.second)
    candidate += target - represented
  }

  const finalParts = localParts(new Date(candidate), timeZone)
  return Object.keys(desired).every((key) => finalParts[key] === desired[key]) ? new Date(candidate) : null
}

export function dateInZone(date, timeZone) {
  const parts = localParts(date, timeZone)
  return `${String(parts.year).padStart(4, '0')}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`
}

export function zoneDayBounds(date, timeZone) {
  const start = dateTimeInZone(date, '00:00', timeZone)
  const next = new Date(`${date}T00:00:00Z`)
  next.setUTCDate(next.getUTCDate() + 1)
  const nextDate = next.toISOString().slice(0, 10)
  const end = dateTimeInZone(nextDate, '00:00', timeZone)
  if (!start || !end) return null
  return { start, end }
}

export function generateSlots({ date, durationMin, rules, bookings = [], blocked = [], timeZone, now = new Date() }) {
  if (!Number.isInteger(durationMin) || durationMin <= 0 || durationMin % 15 !== 0) return []
  const slots = new Map()
  for (const rule of rules) {
    const bufferMin = Math.min(480, Math.max(0, Number(rule.bufferMin) || 0))
    if (bufferMin % 15 !== 0) continue
    const startMinute = Number(rule.startTime?.slice(3, 5))
    const endMinute = Number(rule.endTime?.slice(3, 5))
    if (startMinute % 15 !== 0 || endMinute % 15 !== 0) continue
    const startBoundary = dateTimeInZone(date, rule.startTime, timeZone)
    const endBoundary = dateTimeInZone(date, rule.endTime, timeZone)
    if (!startBoundary || !endBoundary || endBoundary <= startBoundary) continue
    const step = (durationMin + bufferMin) * 60_000
    for (let startsAt = startBoundary.getTime(); startsAt + durationMin * 60_000 <= endBoundary.getTime(); startsAt += step) {
      const endsAt = startsAt + durationMin * 60_000
      if (startsAt <= now.getTime()) continue
      const overlapsBooking = bookings.some((booking) => {
        if (!['pending', 'confirmed', 'rescheduled'].includes(booking.status)) return false
        const busyStart = Date.parse(booking.startsAt)
        const busyEnd = Date.parse(booking.endsAt) + Math.max(0, Number(booking.bufferMin) || 0) * 60_000
        return startsAt < busyEnd && endsAt + bufferMin * 60_000 > busyStart
      })
      if (overlapsBooking) continue
      const overlapsBlock = blocked.some((exception) => {
        if (!exception.startTime || !exception.endTime) return true
        const blockStart = dateTimeInZone(date, exception.startTime, timeZone)?.getTime()
        const blockEnd = dateTimeInZone(date, exception.endTime, timeZone)?.getTime()
        return blockStart === undefined || blockEnd === undefined || (startsAt < blockEnd && endsAt > blockStart)
      })
      if (!overlapsBlock) {
        const start = new Date(startsAt)
        const existing = slots.get(start.toISOString())
        slots.set(start.toISOString(), {
          startsAt: start.toISOString(),
          endsAt: new Date(endsAt).toISOString(),
          bufferMin: Math.max(existing?.bufferMin || 0, bufferMin),
        })
      }
    }
  }
  return [...slots.values()].sort((left, right) => left.startsAt.localeCompare(right.startsAt))
}

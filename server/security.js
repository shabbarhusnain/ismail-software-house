import crypto from 'node:crypto'

const CROCKFORD_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

export function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex')
}

export function pepperHash(value, pepper) {
  return sha256(`${value}:${pepper}`)
}

export function safeEqual(a, b) {
  const bufA = Buffer.from(String(a), 'utf8')
  const bufB = Buffer.from(String(b), 'utf8')
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA)
    return false
  }
  return crypto.timingSafeEqual(bufA, bufB)
}

export function generateToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url')
}

export function generateReference() {
  const random = crypto.randomBytes(5).toString('hex')
  let value = BigInt(`0x${random}`)
  let suffix = ''
  for (let i = 0; i < 6; i += 1) {
    suffix = CROCKFORD_ALPHABET[Number(value % 32n)] + suffix
    value /= 32n
  }
  return `ISH-${suffix}`
}

export function generateMeetingUrl() {
  const room = crypto.randomBytes(16).toString('hex')
  return `https://meet.jit.si/ish-consult-${room}`
}

export function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100)
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function stripHeaderChars(value) {
  return String(value ?? '').replace(/[\r\n\0]+/g, ' ').trim()
}

export function sanitizeCsvCell(value) {
  const str = String(value ?? '')
  const trimmed = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str
  if (/[",\r\n]/.test(trimmed)) {
    return `"${trimmed.replace(/"/g, '""')}"`
  }
  return trimmed
}

export function escapeIcs(value = '') {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;')
}

function formatIcsDate(value) {
  return new Date(value).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

export function buildIcs(booking, meetingName, siteUrl = 'http://localhost:5173', cancelled = false) {
  let host = 'ismailsoftwarehouse.local'
  try {
    host = new URL(siteUrl).hostname
  } catch {
    host = 'ismailsoftwarehouse.local'
  }
  const startsAt = booking.starts_at || booking.startsAt
  const endsAt = booking.ends_at || booking.endsAt
  const meetingUrl = booking.meeting_url || booking.meetingUrl || ''
  const ref = booking.ref || booking.reference || ''
  const uid = `${booking.id || ref}@${host}`
  const summary = `Ismail Software House consultation — ${meetingName}`
  const description = ref
    ? `Consultation with Ismail Software House (Reference: ${ref})\nJoin: ${meetingUrl}`
    : `Consultation with Ismail Software House\nJoin: ${meetingUrl}`

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Ismail Software House//Consultation//EN',
    'CALSCALE:GREGORIAN',
    `METHOD:${cancelled ? 'CANCEL' : 'PUBLISH'}`,
    'BEGIN:VEVENT',
    `UID:${escapeIcs(uid)}`,
    `DTSTAMP:${formatIcsDate(new Date())}`,
    `DTSTART:${formatIcsDate(startsAt)}`,
    `DTEND:${formatIcsDate(endsAt)}`,
    `STATUS:${cancelled ? 'CANCELLED' : 'CONFIRMED'}`,
    `SUMMARY:${escapeIcs(summary)}`,
    `DESCRIPTION:${escapeIcs(description)}`,
    `LOCATION:${escapeIcs(meetingUrl)}`,
    `URL:${escapeIcs(meetingUrl)}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}

export async function verifyTurnstile({ token, secret, remoteIp }) {
  if (!secret) return { ok: true, skipped: true }
  if (!token || typeof token !== 'string') return { ok: false, reason: 'missing' }
  try {
    const body = new URLSearchParams({ secret, response: token })
    if (remoteIp) body.set('remoteip', remoteIp)
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) return { ok: false, reason: 'provider_error' }
    const payload = await response.json()
    return { ok: Boolean(payload?.success), reason: payload?.success ? undefined : 'invalid' }
  } catch {
    return { ok: false, reason: 'provider_unreachable' }
  }
}

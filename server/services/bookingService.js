import crypto from 'node:crypto'
import { boolParam, isTrue, parseJsonArray } from '../db/helpers.js'
import {
  buildIcs,
  generateMeetingUrl,
  generateReference,
  generateToken,
  pepperHash,
  safeEqual,
} from '../security.js'
import { addDays, dateTimeInZone, formatInZone, localDateString, weekdayForDate } from '../time.js'

const ACTIVE_STATUSES = new Set(['pending', 'confirmed', 'rescheduled'])

export class BookingError extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}

export async function getBookingSettings(db, defaultTimezone = 'Asia/Karachi') {
  const rows = await db.all('SELECT key, value FROM settings')
  const map = Object.fromEntries(rows.map((row) => [row.key, row.value]))
  return {
    companyName: map.company_name || 'Ismail Software House',
    timezone: defaultTimezone,
    minNoticeHours: Math.max(0, Number(map.min_notice_hours ?? 24) || 24),
    maxDaysAhead: Math.max(1, Number(map.max_days_ahead ?? 60) || 60),
  }
}

async function isDateBlocked(db, dateString) {
  const rows = await db.all('SELECT date, end_date FROM blocked_dates')
  return rows.some((row) => {
    const start = row.date
    const end = row.end_date || row.date
    return dateString >= start && dateString <= end
  })
}

export function overlapsWithBuffer(startA, endA, bufferAMin, startB, endB, bufferBMin) {
  const aStart = startA
  const aEnd = endA + Math.max(0, bufferAMin) * 60000
  const bStart = startB
  const bEnd = endB + Math.max(0, bufferBMin) * 60000
  return aStart < bEnd && aEnd > bStart
}

export async function uniqueReference(db, table) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const ref = generateReference()
    const found = await db.get(`SELECT 1 AS found FROM ${table} WHERE ref = ? LIMIT 1`, [ref])
    if (!found) return ref
  }
  throw new Error('Unable to allocate unique reference')
}

export async function listBookingOptions(db, config) {
  const settings = await getBookingSettings(db, config.TIMEZONE)
  const rows = await db.all(
    `SELECT id, name, duration_min, buffer_min, description FROM meeting_types WHERE active = ? ORDER BY name ASC`,
    [boolParam(db, true)],
  )
  return {
    timezone: settings.timezone,
    minNoticeHours: settings.minNoticeHours,
    maxDaysAhead: settings.maxDaysAhead,
    meetingTypes: rows.map((row) => ({
      id: row.id,
      name: row.name,
      durationMin: Number(row.duration_min),
      bufferMin: Number(row.buffer_min ?? 15),
      description: row.description || '',
    })),
  }
}

export async function computeAvailableSlots({ db, date, meetingTypeId, timezone, nowMs = Date.now() }) {
  const settings = await getBookingSettings(db, timezone)
  const effectiveZone = settings.timezone

  const meeting = await db.get(
    `SELECT id, name, duration_min, buffer_min FROM meeting_types WHERE id = ? AND active = ?`,
    [meetingTypeId, boolParam(db, true)],
  )
  if (!meeting) {
    throw new BookingError(404, 'NOT_FOUND', 'Meeting type not found.')
  }

  const today = localDateString(effectiveZone, new Date(nowMs))
  const latest = addDays(today, settings.maxDaysAhead)
  if (date < today || date > latest) {
    return { slots: [], timezone: effectiveZone }
  }

  if (await isDateBlocked(db, date)) {
    return { slots: [], timezone: effectiveZone }
  }

  const weekday = weekdayForDate(date)
  const rules = await db.all(
    `SELECT * FROM availability_rules WHERE weekday = ? AND active = ?`,
    [weekday, boolParam(db, true)],
  )
  const exceptions = await db.all(
    `SELECT * FROM availability_exceptions WHERE date = ?`,
    [date],
  )

  const dayStart = dateTimeInZone(date, '00:00', effectiveZone)
  const dayEnd = dateTimeInZone(addDays(date, 1), '00:00', effectiveZone)
  if (!dayStart || !dayEnd) return { slots: [], timezone: effectiveZone }

  const activeBookings = await db.all(
    `SELECT starts_at, ends_at, status, buffer_min FROM bookings WHERE starts_at < ? AND ends_at > ?`,
    [new Date(dayEnd.getTime() + 4 * 3600000).toISOString(), new Date(dayStart.getTime() - 4 * 3600000).toISOString()],
  )
  const blockingBookings = activeBookings.filter((b) => ACTIVE_STATUSES.has(b.status))

  const durationMin = Number(meeting.duration_min)
  const meetingBufferMin = Number(meeting.buffer_min ?? 15)
  const minNoticeMs = settings.minNoticeHours * 3600000
  const slots = new Map()

  for (const rule of rules) {
    const allowedTypes = parseJsonArray(rule.meeting_type_ids)
    if (allowedTypes.length > 0 && !allowedTypes.includes(meetingTypeId)) continue

    const start = dateTimeInZone(date, rule.start_time, effectiveZone)
    const end = dateTimeInZone(date, rule.end_time, effectiveZone)
    if (!start || !end || end.getTime() <= start.getTime()) continue

    const bufferMin = Math.max(meetingBufferMin, Number(rule.buffer_min ?? 0))
    const stepMs = (durationMin + bufferMin) * 60000

    for (let cursor = start.getTime(); cursor + durationMin * 60000 <= end.getTime(); cursor += stepMs) {
      const slotStart = cursor
      const slotEnd = cursor + durationMin * 60000
      if (slotStart <= nowMs + minNoticeMs) continue

      const blockedByException = exceptions.some((item) => {
        if (item.type !== 'blocked' || !item.start_time || !item.end_time) return false
        const exStart = dateTimeInZone(date, item.start_time, effectiveZone)
        const exEnd = dateTimeInZone(date, item.end_time, effectiveZone)
        return exStart && exEnd && slotStart < exEnd.getTime() && slotEnd > exStart.getTime()
      })
      if (blockedByException) continue

      const conflicts = blockingBookings.some((b) => overlapsWithBuffer(
        slotStart,
        slotEnd,
        bufferMin,
        new Date(b.starts_at).getTime(),
        new Date(b.ends_at).getTime(),
        Number(b.buffer_min ?? 0),
      ))
      if (conflicts) continue

      const isoStart = new Date(slotStart).toISOString()
      const isoEnd = new Date(slotEnd).toISOString()
      slots.set(isoStart, {
        startsAt: isoStart,
        endsAt: isoEnd,
        label: formatInZone(isoStart, effectiveZone),
      })
    }
  }

  return {
    timezone: effectiveZone,
    slots: [...slots.values()].sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
  }
}

export async function createBookingAtomic({
  db,
  outbox,
  config,
  input,
  requestHash,
  ipHash,
  userAgentHash,
}) {
  const email = input.email.trim().toLowerCase()
  const settings = await getBookingSettings(db, config.TIMEZONE)
  const timezone = settings.timezone

  if (input.timezone !== timezone) {
    throw new BookingError(400, 'VALIDATION_FAILED', 'The selected timezone is not available for bookings.')
  }

  const startsAt = new Date(input.startsAt)
  if (!Number.isFinite(startsAt.getTime())) {
    throw new BookingError(400, 'VALIDATION_FAILED', 'Choose a valid consultation time.')
  }

  const nowMs = Date.now()
  const minNoticeMs = settings.minNoticeHours * 3600000
  const maxDate = new Date(nowMs + settings.maxDaysAhead * 86400000)

  if (startsAt.getTime() <= nowMs + minNoticeMs) {
    throw new BookingError(409, 'SLOT_TAKEN', 'That time is no longer available. Please choose a later slot.')
  }
  if (startsAt > maxDate) {
    throw new BookingError(409, 'SLOT_TAKEN', 'That date is outside the booking window.')
  }

  const slotLocalDate = localDateString(timezone, startsAt)
  if (await isDateBlocked(db, slotLocalDate)) {
    throw new BookingError(409, 'SLOT_TAKEN', 'That date is unavailable.')
  }

  const meeting = await db.get(
    `SELECT id, name, duration_min, buffer_min FROM meeting_types WHERE id = ? AND active = ?`,
    [input.meetingTypeId, boolParam(db, true)],
  )
  if (!meeting) {
    throw new BookingError(404, 'NOT_FOUND', 'Meeting type not found.')
  }

  const durationMin = Number(meeting.duration_min)
  const bufferMin = Number(meeting.buffer_min ?? 15)
  const endsAt = new Date(startsAt.getTime() + durationMin * 60000)

  const created = await db.transaction(async (tx) => {
    if (typeof tx.advisoryLock === 'function') {
      const firstBucket = Math.floor(startsAt.getTime() / 900000) * 900000
      const lastBucket = endsAt.getTime() + bufferMin * 60000
      for (let cursor = firstBucket; cursor < lastBucket; cursor += 900000) {
        await tx.advisoryLock(`booking-slot:${cursor}`)
      }
    }

    const candidates = await tx.all(
      `SELECT id, starts_at, ends_at, status, buffer_min FROM bookings WHERE starts_at < ? AND ends_at > ?`,
      [
        new Date(endsAt.getTime() + (bufferMin + 120) * 60000).toISOString(),
        new Date(startsAt.getTime() - (bufferMin + 120) * 60000).toISOString(),
      ],
    )

    const conflict = candidates.some((b) => ACTIVE_STATUSES.has(b.status) && overlapsWithBuffer(
      startsAt.getTime(),
      endsAt.getTime(),
      bufferMin,
      new Date(b.starts_at).getTime(),
      new Date(b.ends_at).getTime(),
      Number(b.buffer_min ?? 0),
    ))
    if (conflict) {
      throw new BookingError(409, 'SLOT_TAKEN', 'That time was just booked. Please choose another slot.')
    }

    const ref = await uniqueReference(tx, 'bookings')
    const leadRef = await uniqueReference(tx, 'leads')
    const leadId = crypto.randomUUID()
    const bookingId = crypto.randomUUID()
    const manageToken = generateToken(32)
    const manageTokenHash = pepperHash(manageToken, config.TOKEN_PEPPER)
    const meetingUrl = generateMeetingUrl()
    const nowIso = new Date().toISOString()
    const manageExpiresAt = new Date(endsAt.getTime() + 90 * 86400000).toISOString()
    const topic = [
      input.service,
      input.budgetRange ? `Budget: ${input.budgetRange}` : '',
      '',
      input.projectBrief,
    ].filter((line, idx) => idx !== 2 || line === '').join('\n').replace(/\n{3,}/g, '\n\n')

    await tx.run(
      `INSERT INTO leads (id, ref, name, email, phone, company, source, service, message, status, consent_at, request_hash, ip_hash, user_agent_hash, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'booking', ?, ?, 'new', ?, ?, ?, ?, ?, ?)`,
      [leadId, leadRef, input.name, email, input.phone, input.company, input.service, input.projectBrief, nowIso, requestHash, ipHash, userAgentHash, nowIso, nowIso],
    )

    await tx.run(
      `INSERT INTO bookings (id, ref, lead_id, meeting_type_id, starts_at, ends_at, timezone, name, email, phone, company, service, budget_range, topic, meeting_url, status, manage_token_hash, manage_expires_at, consent_at, request_hash, ip_hash, user_agent_hash, buffer_min, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        bookingId,
        ref,
        leadId,
        meeting.id,
        startsAt.toISOString(),
        endsAt.toISOString(),
        timezone,
        input.name,
        email,
        input.phone,
        input.company,
        input.service,
        input.budgetRange || '',
        topic,
        meetingUrl,
        manageTokenHash,
        manageExpiresAt,
        nowIso,
        requestHash,
        ipHash,
        userAgentHash,
        bufferMin,
        nowIso,
        nowIso,
      ],
    )

    const bookingRow = {
      id: bookingId,
      ref,
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
      timezone,
      name: input.name,
      email,
      topic,
      meeting_url: meetingUrl,
      status: 'confirmed',
    }
    const ics = buildIcs(bookingRow, meeting.name, config.PUBLIC_SITE_URL, false)
    const formattedTime = formatInZone(startsAt.toISOString(), timezone)
    const manageUrl = `${config.PUBLIC_SITE_URL}/booking/manage?reference=${encodeURIComponent(ref)}&token=${encodeURIComponent(manageToken)}`

    await outbox.enqueue(email, 'booking_confirmation', {
      ref,
      name: input.name,
      meetingType: meeting.name,
      formattedTime,
      meetingUrl,
      manageUrl,
      ics,
    }, {}, tx)

    if (config.OWNER_NOTIFY_EMAIL) {
      await outbox.enqueue(config.OWNER_NOTIFY_EMAIL, 'owner_booking_alert', {
        ref,
        name: input.name,
        email,
        service: input.service,
        budgetRange: input.budgetRange || '',
        formattedTime,
        meetingUrl,
        projectBrief: input.projectBrief,
      }, {}, tx)
    }

    const reminderAt = startsAt.getTime() - 24 * 3600000
    if (reminderAt > nowMs + 15 * 60000) {
      await outbox.enqueue(email, 'booking_reminder', {
        ref,
        name: input.name,
        formattedTime,
        meetingUrl,
        manageUrl,
      }, { nextAttemptAt: new Date(reminderAt).toISOString() }, tx)
    }

    return {
      ref,
      reference: ref,
      status: 'confirmed',
      meetingType: meeting.name,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      formattedTime,
      timezone,
      name: input.name,
      email,
      service: input.service,
      budgetRange: input.budgetRange || '',
      topic,
      meetingUrl,
      manageToken,
      manageUrl,
      ics,
      emailSent: false,
    }
  }, { immediate: true })

  void outbox.processPending()
  return created
}

export async function findBookingByReferenceAndToken(db, config, reference, token) {
  const tokenHash = pepperHash(token, config.TOKEN_PEPPER)
  const nowIso = new Date().toISOString()
  const row = reference
    ? await db.get(
      `SELECT b.*, m.name AS meeting_name FROM bookings b JOIN meeting_types m ON m.id = b.meeting_type_id
       WHERE UPPER(b.ref) = UPPER(?) AND b.manage_expires_at > ? LIMIT 1`,
      [reference, nowIso],
    )
    : await db.get(
      `SELECT b.*, m.name AS meeting_name FROM bookings b JOIN meeting_types m ON m.id = b.meeting_type_id
       WHERE b.manage_token_hash = ? AND b.manage_expires_at > ? LIMIT 1`,
      [tokenHash, nowIso],
    )

  if (!row || !safeEqual(row.manage_token_hash, tokenHash)) {
    return null
  }
  return row
}

export async function cancelBookingByToken({ db, outbox, config, reference, token, reason = '' }) {
  const row = await findBookingByReferenceAndToken(db, config, reference, token)
  if (!row) {
    throw new BookingError(404, 'TOKEN_INVALID', 'This booking link is invalid or expired.')
  }
  if (row.status === 'cancelled') {
    return {
      ref: row.ref,
      reference: row.ref,
      status: 'cancelled',
      alreadyCancelled: true,
      notificationSent: false,
    }
  }
  if (row.status === 'completed' || row.status === 'no_show') {
    throw new BookingError(409, 'VALIDATION_FAILED', 'This consultation has already concluded and cannot be cancelled.')
  }
  if (new Date(row.starts_at).getTime() <= Date.now()) {
    throw new BookingError(409, 'VALIDATION_FAILED', 'A consultation that has already started cannot be cancelled online.')
  }

  const nowIso = new Date().toISOString()
  await db.run(
    `UPDATE bookings SET status = 'cancelled', cancelled_at = ?, cancel_reason = ?, updated_at = ? WHERE id = ?`,
    [nowIso, reason || '', nowIso, row.id],
  )

  const formattedTime = formatInZone(row.starts_at, row.timezone)
  const ics = buildIcs(row, row.meeting_name, config.PUBLIC_SITE_URL, true)

  await outbox.enqueue(row.email, 'booking_cancellation', {
    ref: row.ref,
    name: row.name,
    formattedTime,
    ics,
  })
  if (config.OWNER_NOTIFY_EMAIL) {
    await outbox.enqueue(config.OWNER_NOTIFY_EMAIL, 'owner_booking_cancellation', {
      ref: row.ref,
      formattedTime,
      reason,
    })
  }
  void outbox.processPending()

  return {
    ref: row.ref,
    reference: row.ref,
    status: 'cancelled',
    alreadyCancelled: false,
    notificationSent: true,
  }
}

export { isTrue }

import { createHash, randomBytes } from 'node:crypto'
import { Query } from 'node-appwrite'
import { z } from 'zod'
import {
  assertSiteUrl,
  createMailer,
  dateInZone,
  generateSlots,
  getDatabases,
  getRequestHash,
  internalPermissions,
  isValidTimeZone,
  response,
  uniqueReference,
  withinRateLimit,
  zoneDayBounds,
} from './shared.js'

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const timezoneSchema = z.string().min(1).max(64).refine(isValidTimeZone)
const bookingSchema = z.object({
  meetingTypeId: z.string().min(1).max(36),
  date: dateSchema,
  startsAt: z.iso.datetime(),
  timezone: timezoneSchema,
  service: z.string().trim().min(1).max(128),
  projectBrief: z.string().trim().min(10).max(10000),
  name: z.string().trim().min(2).max(255),
  email: z.email().max(254),
  phone: z.string().trim().max(40).optional().default(''),
  company: z.string().trim().max(255).optional().default(''),
  website: z.string().max(0).optional().default(''),
  consent: z.boolean().refine(Boolean),
})
const slotsSchema = z.object({ date: dateSchema, meetingTypeId: z.string().min(1).max(36), timezone: timezoneSchema })
const manageSchema = z.object({ token: z.string().min(40).max(128) })

function weekdayFor(date) {
  return new Date(`${date}T00:00:00Z`).getUTCDay()
}

function startOfToday(timeZone) {
  return dateInZone(new Date(), timeZone)
}

function withinBookingWindow(date, timeZone) {
  const today = startOfToday(timeZone)
  const maxDate = new Date(`${today}T00:00:00Z`)
  maxDate.setUTCDate(maxDate.getUTCDate() + 60)
  return date >= today && date <= maxDate.toISOString().slice(0, 10)
}

function configuredTimeZone() {
  const timeZone = process.env.DEFAULT_TIMEZONE
  if (!timeZone || !isValidTimeZone(timeZone)) throw new Error('DEFAULT_TIMEZONE must be configured with a valid IANA timezone.')
  return timeZone
}

async function loadDaySlots(databases, { date, meetingTypeId, timeZone }) {
  if (!withinBookingWindow(date, timeZone)) return []
  const weekday = weekdayFor(date)
  const bounds = zoneDayBounds(date, timeZone)
  if (!bounds) return []
  const earliestStart = new Date(bounds.start.getTime() - 16 * 60 * 60 * 1000)

  const [meetingType, rulesResult, exceptionsResult, bookingsResult] = await Promise.all([
    databases.getDocument({
      databaseId: process.env.APPWRITE_DATABASE_ID,
      collectionId: 'meeting_types',
      documentId: meetingTypeId,
    }),
    databases.listDocuments({
      databaseId: process.env.APPWRITE_DATABASE_ID,
      collectionId: 'availability_rules',
      queries: [Query.equal('weekday', weekday), Query.limit(100)],
    }),
    databases.listDocuments({
      databaseId: process.env.APPWRITE_DATABASE_ID,
      collectionId: 'availability_exceptions',
      queries: [
        Query.greaterThanEqual('date', bounds.start.toISOString()),
        Query.lessThan('date', bounds.end.toISOString()),
        Query.limit(100),
      ],
    }),
    databases.listDocuments({
      databaseId: process.env.APPWRITE_DATABASE_ID,
      collectionId: 'bookings',
      queries: [
        Query.greaterThanEqual('startsAt', earliestStart.toISOString()),
        Query.lessThan('startsAt', bounds.end.toISOString()),
        Query.limit(100),
      ],
    }),
  ])

  if (!meetingType.active) return []
  if (!Number.isInteger(meetingType.durationMin) || meetingType.durationMin < 5 || meetingType.durationMin > 480) return []
  const weeklyRules = rulesResult.documents.filter((rule) => !rule.meetingTypeIds?.length || rule.meetingTypeIds.includes(meetingTypeId))
  const extras = exceptionsResult.documents.filter((item) => item.type === 'extra' && item.startTime && item.endTime)
    .map((item) => ({ ...item, bufferMin: 0, meetingTypeIds: [] }))
  const blocked = exceptionsResult.documents.filter((item) => item.type === 'blocked')
  const rules = [...weeklyRules, ...extras]
  return generateSlots({
    date,
    durationMin: meetingType.durationMin,
    rules,
    bookings: bookingsResult.documents.filter((booking) => Date.parse(booking.endsAt) > bounds.start.getTime()),
    blocked,
    timeZone,
  })
}

function escapeIcs(value = '') {
  return String(value).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;')
}

function icsDate(value) {
  return new Date(value).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

export function buildCalendar(booking, meetingName) {
  const siteUrl = assertSiteUrl()
  const uid = `${booking.$id}@${new URL(siteUrl).hostname}`
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Ismail Software House//Consultation//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${escapeIcs(uid)}`,
    `DTSTAMP:${icsDate(new Date().toISOString())}`,
    `DTSTART:${icsDate(booking.startsAt)}`,
    `DTEND:${icsDate(booking.endsAt)}`,
    `SUMMARY:${escapeIcs(`Ismail Software House consultation — ${meetingName}`)}`,
    `DESCRIPTION:${escapeIcs(booking.topic || 'Consultation with Ismail Software House')}`,
    `LOCATION:${escapeIcs(booking.meetingUrl || '')}`,
    `URL:${escapeIcs(booking.meetingUrl || '')}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return `${lines.join('\r\n')}\r\n`
}

function bookingView(booking, meetingName) {
  return {
    ref: booking.ref,
    status: booking.status,
    meetingType: meetingName,
    startsAt: booking.startsAt,
    endsAt: booking.endsAt,
    timezone: booking.timezone,
    name: booking.name,
    email: booking.email,
    topic: booking.topic,
    meetingUrl: booking.meetingUrl,
    manageToken: booking.rescheduleToken,
    ics: buildCalendar(booking, meetingName),
  }
}

async function checkBookingRateLimit(databases, requestHash, email) {
  return withinRateLimit(databases, 'bookings', requestHash, email)
}

export async function listMeetingTypes(res, error) {
  try {
    const databases = getDatabases()
    const result = await databases.listDocuments({
      databaseId: process.env.APPWRITE_DATABASE_ID,
      collectionId: 'meeting_types',
      queries: [Query.equal('active', true), Query.limit(100)],
    })
    return response(res, 200, {
      meetingTypes: result.documents.map(({ $id, name, durationMin, description }) => ({ id: $id, name, durationMin, description })),
    })
  } catch (caught) {
    error(`Meeting type lookup failed (${caught instanceof Error ? caught.name : 'unknown error'}).`)
    return response(res, 500, { error: 'Consultation options are temporarily unavailable.' })
  }
}

export async function listSlots(input, res, error) {
  const parsed = slotsSchema.safeParse(input)
  if (!parsed.success) return response(res, 400, { error: 'Choose a valid date, meeting type, and timezone.' })
  try {
    const timeZone = configuredTimeZone()
    if (parsed.data.timezone !== timeZone) return response(res, 400, { error: 'The selected timezone is not available for bookings.' })
    const slots = await loadDaySlots(getDatabases(), {
      date: parsed.data.date,
      meetingTypeId: parsed.data.meetingTypeId,
      timeZone,
    })
    return response(res, 200, { slots })
  } catch (caught) {
    error(`Availability lookup failed (${caught instanceof Error ? caught.name : 'unknown error'}).`)
    return response(res, 500, { error: 'Availability is temporarily unavailable.' })
  }
}

export async function createBooking(input, req, res, log, error) {
  const parsed = bookingSchema.safeParse(input)
  if (!parsed.success) return response(res, 400, { error: 'Please check the booking details and try again.' })
  const values = parsed.data
  const email = values.email.trim().toLowerCase()
  let booking
  let meetingName = 'Consultation'
  try {
    const timeZone = configuredTimeZone()
    if (values.timezone !== timeZone) return response(res, 400, { error: 'The selected timezone is not available for bookings.' })
    const databases = getDatabases()
    const requestHash = getRequestHash(req, email)
    if (!await checkBookingRateLimit(databases, requestHash, email)) {
      return response(res, 429, { error: 'Too many booking attempts. Please wait before trying again.' })
    }
    const mailer = createMailer()
    const siteUrl = assertSiteUrl()
    await mailer.verify()

    const slots = await loadDaySlots(databases, {
      date: values.date,
      meetingTypeId: values.meetingTypeId,
      timeZone,
    })
    const slot = slots.find((item) => item.startsAt === new Date(values.startsAt).toISOString())
    if (!slot) return response(res, 409, { error: 'That time is no longer available. Please choose another slot.' })

    const meetingType = await databases.getDocument({
      databaseId: process.env.APPWRITE_DATABASE_ID,
      collectionId: 'meeting_types',
      documentId: values.meetingTypeId,
    })
    meetingName = meetingType.name
    const ref = await uniqueReference(databases, 'bookings', 'B')
    const manageToken = randomBytes(32).toString('base64url')
    const roomToken = randomBytes(20).toString('hex')
    const meetingUrl = `https://meet.jit.si/ish-consult-${roomToken}`
    const slotKey = createHash('sha256').update(slot.startsAt).digest('hex')
    const data = {
      ref,
      meetingTypeId: values.meetingTypeId,
      startsAt: slot.startsAt,
      endsAt: slot.endsAt,
      timezone: values.timezone,
      name: values.name,
      email,
      topic: `${values.service}\n\n${values.projectBrief}`,
      meetingUrl,
      status: 'confirmed',
      rescheduleToken: manageToken,
      manageExpiresAt: new Date(Date.parse(slot.endsAt) + 90 * 24 * 60 * 60 * 1000).toISOString(),
      requestHash,
      slotKey,
    }

    try {
      booking = await databases.createDocument({
        databaseId: process.env.APPWRITE_DATABASE_ID,
        collectionId: 'bookings',
        documentId: 'unique()',
        data,
        permissions: internalPermissions(),
      })
    } catch (caught) {
      if (caught?.code === 409) return response(res, 409, { error: 'That time was just booked. Please choose another slot.' })
      throw caught
    }

    const manageUrl = `${siteUrl}/booking/confirmed?token=${encodeURIComponent(manageToken)}`
    try {
      await Promise.all([
        mailer.sendMail({
          from: process.env.MAIL_FROM_SALES,
          to: email,
          subject: `Consultation confirmed (${ref})`,
          text: `Hello ${values.name},\n\nYour consultation is confirmed.\n\nReference: ${ref}\nWhen: ${new Date(slot.startsAt).toLocaleString('en-US', { timeZone: values.timezone, dateStyle: 'full', timeStyle: 'short' })} (${values.timezone})\nMeeting: ${meetingUrl}\nManage booking: ${manageUrl}`,
        }),
        mailer.sendMail({
          from: process.env.MAIL_FROM_SALES,
          to: process.env.ADMIN_NOTIFY_EMAIL,
          subject: `New consultation booking · ${ref}`,
          text: `Reference: ${ref}\nName: ${values.name}\nEmail: ${email}\nMeeting type: ${meetingName}\nWhen: ${slot.startsAt} (${values.timezone})\nService: ${values.service}\nProject brief: ${values.projectBrief}\nManage booking: ${manageUrl}\nBooking ID: ${booking.$id}`,
        }),
      ])
    } catch (mailError) {
      error(`Booking saved, but notification delivery failed (${mailError instanceof Error ? mailError.name : 'unknown error'}).`)
    }

    log(`Consultation booking confirmed: ${ref}`)
    return response(res, 201, { ...bookingView(booking, meetingName), manageUrl })
  } catch (caught) {
    error(`Booking creation failed (${caught instanceof Error ? caught.name : 'unknown error'}).`)
    return response(res, 500, { error: 'We could not confirm this consultation. Please try another time or contact the team.' })
  }
}

async function findManageableBooking(databases, token) {
  const result = await databases.listDocuments({
    databaseId: process.env.APPWRITE_DATABASE_ID,
    collectionId: 'bookings',
    queries: [Query.equal('rescheduleToken', token), Query.limit(1)],
  })
  const booking = result.documents[0]
  return booking && Date.parse(booking.manageExpiresAt) > Date.now() ? booking : undefined
}

export async function manageBooking(input, res, error) {
  const parsed = manageSchema.safeParse(input)
  if (!parsed.success) return response(res, 404, { error: 'This booking link is invalid.' })
  try {
    const databases = getDatabases()
    const booking = await findManageableBooking(databases, parsed.data.token)
    if (!booking) return response(res, 404, { error: 'This booking link is invalid.' })
    const meetingType = await databases.getDocument({
      databaseId: process.env.APPWRITE_DATABASE_ID,
      collectionId: 'meeting_types',
      documentId: booking.meetingTypeId,
    })
    return response(res, 200, bookingView(booking, meetingType.name))
  } catch (caught) {
    error(`Booking lookup failed (${caught instanceof Error ? caught.name : 'unknown error'}).`)
    return response(res, 500, { error: 'Booking details are temporarily unavailable.' })
  }
}

export async function cancelBooking(input, res, error, log) {
  const parsed = manageSchema.safeParse(input)
  if (!parsed.success) return response(res, 404, { error: 'This booking link is invalid.' })
  try {
    const databases = getDatabases()
    const booking = await findManageableBooking(databases, parsed.data.token)
    if (!booking) return response(res, 404, { error: 'This booking link is invalid.' })
    if (booking.status === 'cancelled') return response(res, 200, { ref: booking.ref, status: 'cancelled' })
    if (Date.parse(booking.startsAt) <= Date.now()) return response(res, 409, { error: 'A meeting that has already started cannot be cancelled online.' })
    await databases.updateDocument({
      databaseId: process.env.APPWRITE_DATABASE_ID,
      collectionId: 'bookings',
      documentId: booking.$id,
      data: { status: 'cancelled', slotKey: `cancelled-${booking.$id}` },
    })
    log(`Consultation booking cancelled: ${booking.ref}`)
    return response(res, 200, { ref: booking.ref, status: 'cancelled' })
  } catch (caught) {
    error(`Booking cancellation failed (${caught instanceof Error ? caught.name : 'unknown error'}).`)
    return response(res, 500, { error: 'This booking could not be cancelled. Please contact the team.' })
  }
}

export { bookingSchema, slotsSchema, manageSchema }

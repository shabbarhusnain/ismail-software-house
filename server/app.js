import crypto from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import rateLimit from 'express-rate-limit'
import pg from 'pg'
import nodemailer from 'nodemailer'
import { z } from 'zod'
import dotenv from 'dotenv'
import { migrate } from './migrate.js'
import { seed } from './seed.js'

dotenv.config({ path: '.env.backend' })

const { Pool } = pg

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required')

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSL === 'disable'
    ? false
    : process.env.PGSSL === 'require'
      ? { rejectUnauthorized: false }
      : false,
  max: Number(process.env.PG_POOL_MAX || 10),
})

await migrate(pool)
if (process.env.SEED_ON_START === 'true') await seed(pool)

const app = express()
app.disable('x-powered-by')
app.set('trust proxy', Number(process.env.TRUST_PROXY || 1))
app.use(helmet({ contentSecurityPolicy: false }))
app.use(express.json({ limit: '64kb' }))
app.use(express.urlencoded({ extended: false, limit: '64kb' }))

const origin = (process.env.CORS_ORIGIN || '').split(',').map((value) => value.trim()).filter(Boolean)
app.use(cors({
  origin(originHeader, callback) {
    if (!originHeader) return callback(null, true)
    if (origin.includes(originHeader)) return callback(null, true)
    callback(new Error('Origin not allowed'))
  },
  methods: ['GET', 'POST'],
}))

app.use((req, res, next) => {
  if (!['GET', 'HEAD', 'POST'].includes(req.method)) return res.status(405).json({ error: 'Method not allowed.' })
  if (origin.length && req.headers.origin && !origin.includes(req.headers.origin)) {
    return res.status(403).json({ error: 'Origin not allowed.' })
  }
  next()
})

const publicLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many requests. Please wait and try again.' },
})
app.use('/api', publicLimiter)

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex')
const randomRef = (prefix) => `ISH-${prefix}-${new Date().getUTCFullYear()}-${crypto.randomInt(0, 10000).toString().padStart(4, '0')}`
const requestHash = (req, email) => sha256(`${req.ip}|${email}`)
const siteUrl = (process.env.SITE_URL || 'http://localhost:5173').replace(/\/$/, '')
const timezone = process.env.DEFAULT_TIMEZONE || 'Asia/Karachi'

function isValidTimezone(value) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value }).format()
    return true
  } catch {
    return false
  }
}

function escapeIcs(value = '') {
  return String(value).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;')
}

function icsDate(value) {
  return new Date(value).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

function buildIcs(booking, meetingName, cancelled = false) {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Ismail Software House//Consultation//EN',
    'CALSCALE:GREGORIAN',
    `METHOD:${cancelled ? 'CANCEL' : 'PUBLISH'}`,
    'BEGIN:VEVENT',
    `UID:${escapeIcs(`${booking.id}@${new URL(siteUrl).hostname}`)}`,
    `DTSTAMP:${icsDate(new Date())}`,
    `DTSTART:${icsDate(booking.starts_at)}`,
    `DTEND:${icsDate(booking.ends_at)}`,
    `STATUS:${cancelled ? 'CANCELLED' : 'CONFIRMED'}`,
    `SUMMARY:${escapeIcs(`Ismail Software House consultation — ${meetingName}`)}`,
    'DESCRIPTION:Consultation with Ismail Software House',
    `LOCATION:${escapeIcs(booking.meeting_url)}`,
    `URL:${escapeIcs(booking.meeting_url)}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}

function createMailer() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_PORT || !process.env.SMTP_USER || !process.env.SMTP_PASSWORD || !process.env.MAIL_FROM_SALES) {
    return null
  }
  const port = Number(process.env.SMTP_PORT)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid SMTP_PORT')
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
  })
}

async function withinRateLimit(hash, email) {
  const since = new Date(Date.now() - 60 * 60 * 1000)
  const [ip, byEmail] = await Promise.all([
    pool.query("SELECT count(*)::int AS count FROM leads WHERE request_hash=$1 AND created_at > $2", [hash, since]),
    pool.query("SELECT count(*)::int AS count FROM leads WHERE email=$1 AND created_at > $2", [email, since]),
  ])
  return ip.rows[0].count < 5 && byEmail.rows[0].count < 3
}

async function uniqueRef(table, prefix) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const ref = randomRef(prefix)
    const result = await pool.query(`SELECT 1 FROM ${table} WHERE ref=$1 LIMIT 1`, [ref])
    if (!result.rowCount) return ref
  }
  throw new Error('Unable to allocate reference')
}

app.get('/api/health', (_req, res) => res.json({ ok: true }))

const publicCollections = new Set([
  'services', 'case-studies', 'testimonials', 'posts', 'plans', 'faqs',
])

app.get('/api/public/:collection', async (req, res, next) => {
  if (!publicCollections.has(req.params.collection)) return res.status(404).json({ error: 'Collection not found.' })
  try {
    let result
    switch (req.params.collection) {
      case 'services':
        result = await pool.query('SELECT id,slug,name,summary,body,icon,deliverables,tech_tags,timeline_range,faq,sort_order,published FROM services WHERE published=true ORDER BY sort_order ASC LIMIT 100')
        return res.json(result.rows.map((row) => ({
          $id: row.id, slug: row.slug, name: row.name, summary: row.summary, body: row.body,
          icon: row.icon, deliverables: row.deliverables, techTags: row.tech_tags,
          timelineRange: row.timeline_range, faq: row.faq, order: row.sort_order, published: row.published,
        })))
      case 'case-studies':
        result = await pool.query('SELECT * FROM case_studies WHERE published=true ORDER BY created_at DESC LIMIT 100')
        return res.json(result.rows.map((row) => ({ $id: row.id, ...row })))
      case 'testimonials':
        result = await pool.query('SELECT * FROM testimonials WHERE published=true LIMIT 100')
        return res.json(result.rows.map((row) => ({ $id: row.id, authorName: row.author_name, role: row.role, company: row.company, quote: row.quote, verified: row.verified, published: row.published })))
      case 'posts':
        result = await pool.query('SELECT * FROM posts WHERE published_at IS NOT NULL ORDER BY published_at DESC LIMIT 100')
        return res.json(result.rows.map((row) => ({ $id: row.id, slug: row.slug, title: row.title, excerpt: row.excerpt, body: row.body, tags: row.tags, coverFileId: row.cover_file_id, seoTitle: row.seo_title, seoDescription: row.seo_description, publishedAt: row.published_at })))
      case 'plans':
        result = await pool.query('SELECT * FROM plans ORDER BY sort_order ASC LIMIT 100')
        return res.json(result.rows.map((row) => ({ $id: row.id, name: row.name, description: row.description, priceFromPKR: Number(row.price_from_pkr), priceFromUSD: Number(row.price_from_usd), features: row.features, order: row.sort_order })))
      case 'faqs': {
        const scope = z.enum(['home']).safeParse(req.query.scope || 'home')
        if (!scope.success) return res.status(400).json({ error: 'Invalid FAQ scope.' })
        result = await pool.query('SELECT * FROM faqs WHERE scope=$1 ORDER BY sort_order ASC LIMIT 100', [scope.data])
        return res.json(result.rows.map((row) => ({ $id: row.id, question: row.question, answer: row.answer, scope: row.scope, order: row.sort_order })))
      }
      default:
        return res.status(404).json({ error: 'Collection not found.' })
    }
  } catch (error) {
    next(error)
  }
})

const contactSchema = z.object({
  name: z.string().trim().min(2).max(255),
  email: z.email().max(254),
  phone: z.string().trim().max(40).optional().default(''),
  company: z.string().trim().max(255).optional().default(''),
  message: z.string().trim().min(10).max(10000),
  website: z.string().max(0).optional().default(''),
  consent: z.boolean().refine(Boolean),
})

app.post('/api/public/contact', async (req, res, next) => {
  const parsed = contactSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'Please check the required fields and try again.' })
  if (parsed.data.website) return res.status(202).json({ accepted: true })
  try {
    const email = parsed.data.email.trim().toLowerCase()
    const hash = requestHash(req, email)
    if (!await withinRateLimit(hash, email)) return res.status(429).json({ error: 'Too many requests. Please wait before trying again.' })
    const ref = await uniqueRef('leads', 'C')
    const token = crypto.randomBytes(32).toString('base64url')
    const tokenHash = sha256(token)
    await pool.query(`
      INSERT INTO leads(ref,name,email,phone,company,source,service,message,status,tracking_token_hash,tracking_expires_at,request_hash)
      VALUES ($1,$2,$3,$4,$5,'contact','',$6,'New',$7,now()+interval '30 days',$8)
    `, [ref, parsed.data.name, email, parsed.data.phone, parsed.data.company, parsed.data.message, tokenHash, hash])
    const trackingUrl = `${siteUrl}/request-tracking?token=${encodeURIComponent(token)}`
    const mailer = createMailer()
    let emailSent = false
    if (mailer && process.env.ADMIN_NOTIFY_EMAIL) {
      try {
        await Promise.all([
          mailer.sendMail({ from: process.env.MAIL_FROM_SALES, to: email, subject: `We received your message (${ref})`, text: `Hello ${parsed.data.name},\n\nThank you for contacting us.\nReference: ${ref}\nTrack: ${trackingUrl}` }),
          mailer.sendMail({ from: process.env.MAIL_FROM_SALES, to: process.env.ADMIN_NOTIFY_EMAIL, subject: `New general contact · ${ref}`, text: `Reference: ${ref}\nName: ${parsed.data.name}\nEmail: ${email}\nMessage: ${parsed.data.message}` }),
        ])
        emailSent = true
      } catch {
        emailSent = false
      }
    }
    return res.status(201).json({ ref, trackingToken: token, trackingUrl, emailSent })
  } catch (error) {
    next(error)
  }
})

app.get('/api/public/contact/tracking/:token', async (req, res, next) => {
  const token = z.string().min(40).max(128).safeParse(req.params.token)
  if (!token.success) return res.status(404).json({ error: 'This tracking link is invalid or expired.' })
  try {
    const result = await pool.query(`
      SELECT ref,status,service,created_at,updated_at
      FROM leads
      WHERE tracking_token_hash=$1 AND tracking_expires_at > now()
      LIMIT 1
    `, [sha256(token.data)])
    if (!result.rowCount) return res.status(404).json({ error: 'This tracking link is invalid or expired.' })
    const row = result.rows[0]
    return res.json({ ref: row.ref, status: row.status, service: row.service || '', submittedAt: row.created_at, updatedAt: row.updated_at })
  } catch (error) {
    next(error)
  }
})

app.get('/api/public/booking/options', async (_req, res, next) => {
  try {
    const result = await pool.query('SELECT id,name,duration_min,description FROM meeting_types WHERE active=true ORDER BY name')
    return res.json({
      timezone,
      meetingTypes: result.rows.map((row) => ({ id: row.id, name: row.name, durationMin: row.duration_min, description: row.description })),
    })
  } catch (error) {
    next(error)
  }
})

function dateTimeInTimezone(date, time, timeZone) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null
  const [year, month, day] = date.split('-').map(Number)
  const [hour, minute] = time.split(':').map(Number)
  if (hour > 23 || minute > 59) return null
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute)
  let candidate = utcGuess
  for (let i = 0; i < 4; i += 1) {
    const shown = new Intl.DateTimeFormat('en-US', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date(candidate))
    const values = Object.fromEntries(shown.map((part) => [part.type, Number(part.value)]))
    const represented = Date.UTC(values.year, values.month - 1, values.day, values.hour, values.minute)
    candidate += utcGuess - represented
  }
  const final = new Intl.DateTimeFormat('en-US', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(candidate))
  const finalValues = Object.fromEntries(final.map((part) => [part.type, Number(part.value)]))
  if (finalValues.year !== year || finalValues.month !== month || finalValues.day !== day || finalValues.hour !== hour || finalValues.minute !== minute) return null
  return new Date(candidate)
}

const slotsSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  meetingTypeId: z.string().min(1).max(36),
  timezone: z.string().min(1).max(64),
})

app.post('/api/public/booking/slots', async (req, res, next) => {
  const parsed = slotsSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'Choose a valid date, meeting type, and timezone.' })
  if (!isValidTimezone(parsed.data.timezone) || parsed.data.timezone !== timezone) {
    return res.status(400).json({ error: 'The selected timezone is not available for bookings.' })
  }
  try {
    const maxDate = new Date()
    maxDate.setUTCDate(maxDate.getUTCDate() + 60)
    if (parsed.data.date < new Date().toISOString().slice(0, 10) || parsed.data.date > maxDate.toISOString().slice(0, 10)) {
      return res.json({ slots: [] })
    }
    const meeting = await pool.query('SELECT id,duration_min FROM meeting_types WHERE id=$1 AND active=true LIMIT 1', [parsed.data.meetingTypeId])
    if (!meeting.rowCount) return res.status(404).json({ error: 'Meeting type not found.' })
    const weekday = new Date(`${parsed.data.date}T00:00:00Z`).getUTCDay()
    const rules = await pool.query(
      'SELECT * FROM availability_rules WHERE weekday=$1 AND (cardinality(meeting_type_ids)=0 OR $2=ANY(meeting_type_ids))',
      [weekday, parsed.data.meetingTypeId],
    )
    const dayStart = dateTimeInTimezone(parsed.data.date, '00:00', timezone)
    const nextDay = new Date(`${parsed.data.date}T00:00:00Z`)
    nextDay.setUTCDate(nextDay.getUTCDate() + 1)
    const dayEnd = dateTimeInTimezone(nextDay.toISOString().slice(0, 10), '00:00', timezone)
    const bookings = await pool.query(
      `SELECT starts_at,ends_at,status,buffer_min FROM bookings
       WHERE starts_at < $2 AND ends_at > $1 AND status IN ('pending','confirmed','rescheduled')`,
      [dayStart, dayEnd],
    )
    const exceptions = await pool.query('SELECT * FROM availability_exceptions WHERE date=$1', [parsed.data.date])
    const duration = meeting.rows[0].duration_min
    if (!Number.isInteger(duration) || duration < 15 || duration > 480 || duration % 15 !== 0) return res.json({ slots: [] })
    const slots = new Map()
    for (const rule of rules.rows) {
      const start = dateTimeInTimezone(parsed.data.date, rule.start_time, timezone)
      const end = dateTimeInTimezone(parsed.data.date, rule.end_time, timezone)
      if (!start || !end) continue
      const step = (duration + rule.buffer_min) * 60000
      for (let cursor = start.getTime(); cursor + duration * 60000 <= end.getTime(); cursor += step) {
        const slotStart = cursor
        const slotEnd = cursor + duration * 60000
        if (slotStart <= Date.now()) continue
        const blocked = exceptions.rows.some((item) => item.type === 'blocked' && item.start_time && item.end_time
          && slotStart < dateTimeInTimezone(parsed.data.date, item.end_time, timezone)?.getTime()
          && slotEnd > dateTimeInTimezone(parsed.data.date, item.start_time, timezone)?.getTime())
        const busy = bookings.rows.some((item) => slotStart < new Date(item.ends_at).getTime() + item.buffer_min * 60000
          && slotEnd + rule.buffer_min * 60000 > new Date(item.starts_at).getTime())
        if (!blocked && !busy) slots.set(new Date(slotStart).toISOString(), {
          startsAt: new Date(slotStart).toISOString(),
          endsAt: new Date(slotEnd).toISOString(),
        })
      }
    }
    return res.json({ slots: [...slots.values()].sort((a, b) => a.startsAt.localeCompare(b.startsAt)) })
  } catch (error) {
    next(error)
  }
})

const bookingSchema = z.object({
  meetingTypeId: z.string().min(1).max(36),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startsAt: z.iso.datetime(),
  timezone: z.string().min(1).max(64),
  service: z.string().trim().min(1).max(128),
  projectBrief: z.string().trim().min(10).max(10000),
  name: z.string().trim().min(2).max(255),
  email: z.email().max(254),
  phone: z.string().trim().max(40).optional().default(''),
  company: z.string().trim().max(255).optional().default(''),
  website: z.string().max(0).optional().default(''),
  consent: z.boolean().refine(Boolean),
})

app.post('/api/public/booking', async (req, res, next) => {
  const parsed = bookingSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'Please check the booking details and try again.' })
  if (parsed.data.website) return res.status(202).json({ accepted: true })
  if (parsed.data.timezone !== timezone) return res.status(400).json({ error: 'The selected timezone is not available for bookings.' })

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const email = parsed.data.email.trim().toLowerCase()
    const hash = requestHash(req, email)
    const hourCount = await client.query("SELECT count(*)::int count FROM bookings WHERE request_hash=$1 AND created_at > now()-interval '1 hour'", [hash])
    if (hourCount.rows[0].count >= 5) {
      await client.query('ROLLBACK')
      return res.status(429).json({ error: 'Too many booking attempts. Please wait and try again.' })
    }
    const meeting = await client.query('SELECT id,name,duration_min FROM meeting_types WHERE id=$1 AND active=true LIMIT 1', [parsed.data.meetingTypeId])
    if (!meeting.rowCount) {
      await client.query('ROLLBACK')
      return res.status(404).json({ error: 'Meeting type not found.' })
    }
    const startsAt = new Date(parsed.data.startsAt)
    if (!Number.isFinite(startsAt.getTime()) || startsAt.getTime() <= Date.now()) {
      await client.query('ROLLBACK')
      return res.status(409).json({ error: 'That time is no longer available.' })
    }
    const duration = meeting.rows[0].duration_min
    const endsAt = new Date(startsAt.getTime() + duration * 60000)

    const overlap = await client.query(`
      SELECT id FROM bookings
      WHERE status IN ('pending','confirmed','rescheduled')
        AND starts_at < $2
        AND ends_at + ($3 * interval '1 minute') > $1
      LIMIT 1
      FOR UPDATE
    `, [startsAt, endsAt, 15])
    if (overlap.rowCount) {
      await client.query('ROLLBACK')
      return res.status(409).json({ error: 'That time was just booked. Please choose another slot.' })
    }

    for (let cursor = new Date(Math.floor(startsAt.getTime() / 900000) * 900000).getTime();
      cursor < endsAt.getTime() + 15 * 60000;
      cursor += 15 * 60000) {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [new Date(cursor).toISOString()])
    }

    const overlapAfterLock = await client.query(`
      SELECT id FROM bookings
      WHERE status IN ('pending','confirmed','rescheduled')
        AND starts_at < $2
        AND ends_at + ($3 * interval '1 minute') > $1
      LIMIT 1
      FOR UPDATE
    `, [startsAt, endsAt, 15])
    if (overlapAfterLock.rowCount) {
      await client.query('ROLLBACK')
      return res.status(409).json({ error: 'That time was just booked. Please choose another slot.' })
    }

    const ref = await uniqueRef('bookings', 'B')
    const leadRef = await uniqueRef('leads', 'L')
    const manageToken = crypto.randomBytes(32).toString('base64url')
    const manageTokenHash = sha256(manageToken)
    const roomToken = crypto.randomBytes(20).toString('hex')
    const meetingUrl = `https://meet.jit.si/ish-consult-${roomToken}`

    const lead = await client.query(`
      INSERT INTO leads(ref,name,email,phone,company,source,service,message,status,request_hash)
      VALUES ($1,$2,$3,$4,$5,'booking',$6,$7,'Meeting booked',$8)
      RETURNING id
    `, [leadRef, parsed.data.name, email, parsed.data.phone, parsed.data.company, parsed.data.service, parsed.data.projectBrief, hash])

    const booking = await client.query(`
      INSERT INTO bookings(ref,lead_id,meeting_type_id,starts_at,ends_at,timezone,name,email,topic,meeting_url,status,manage_token_hash,manage_expires_at,request_hash,buffer_min)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'confirmed',$11,$12,$13,15)
      RETURNING *
    `, [ref, lead.rows[0].id, meeting.rows[0].id, startsAt, endsAt, timezone, parsed.data.name, email,
      `${parsed.data.service}\n\n${parsed.data.projectBrief}`, meetingUrl, manageTokenHash,
      new Date(endsAt.getTime() + 90 * 86400000), hash])

    for (let cursor = new Date(Math.floor(startsAt.getTime() / 900000) * 900000).getTime();
      cursor < endsAt.getTime() + 15 * 60000;
      cursor += 15 * 60000) {
      await client.query(
        'INSERT INTO booking_locks(interval_start,booking_id) VALUES ($1,$2)',
        [new Date(cursor), booking.rows[0].id],
      )
    }

    await client.query('COMMIT')

    const manageUrl = `${siteUrl}/booking/confirmed?token=${encodeURIComponent(manageToken)}`
    const mailer = createMailer()
    let emailSent = false
    if (mailer && process.env.ADMIN_NOTIFY_EMAIL) {
      try {
        await Promise.all([
          mailer.sendMail({
            from: process.env.MAIL_FROM_SALES, to: email,
            subject: `Consultation confirmed (${ref})`,
            text: `Hello ${parsed.data.name},\n\nYour consultation is confirmed.\nReference: ${ref}\nMeeting: ${meetingUrl}\nManage: ${manageUrl}`,
            icalEvent: { filename: `${ref}.ics`, method: 'PUBLISH', content: buildIcs(booking.rows[0], meeting.rows[0].name) },
          }),
          mailer.sendMail({
            from: process.env.MAIL_FROM_SALES, to: process.env.ADMIN_NOTIFY_EMAIL,
            subject: `New consultation booking · ${ref}`,
            text: `Reference: ${ref}\nName: ${parsed.data.name}\nEmail: ${email}\nMeeting: ${meetingUrl}\nBrief: ${parsed.data.projectBrief}`,
          }),
        ])
        emailSent = true
      } catch {
        emailSent = false
      }
    }
    return res.status(201).json({
      ref,
      status: 'confirmed',
      meetingType: meeting.rows[0].name,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      timezone,
      name: parsed.data.name,
      email,
      topic: `${parsed.data.service}\n\n${parsed.data.projectBrief}`,
      meetingUrl,
      manageToken,
      ics: buildIcs(booking.rows[0], meeting.rows[0].name),
      emailSent,
    })
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {})
    if (error?.code === '23505') {
      return res.status(409).json({ error: 'That time was just booked. Please choose another slot.' })
    }
    next(error)
  } finally {
    client.release()
  }
})

const manageSchema = z.object({ token: z.string().min(40).max(128) })

app.get('/api/public/booking/manage/:token', async (req, res, next) => {
  const parsed = manageSchema.safeParse({ token: req.params.token })
  if (!parsed.success) return res.status(404).json({ error: 'This booking link is invalid.' })
  try {
    const result = await pool.query(`
      SELECT b.*,mt.name AS meeting_name
      FROM bookings b
      JOIN meeting_types mt ON mt.id=b.meeting_type_id
      WHERE b.manage_token_hash=$1 AND b.manage_expires_at > now()
      LIMIT 1
    `, [sha256(parsed.data.token)])
    if (!result.rowCount) return res.status(404).json({ error: 'This booking link is invalid.' })
    const booking = result.rows[0]
    return res.json({
      ref: booking.ref,
      status: booking.status,
      meetingType: booking.meeting_name,
      startsAt: booking.starts_at,
      endsAt: booking.ends_at,
      timezone: booking.timezone,
      name: booking.name,
      email: booking.email,
      topic: booking.topic,
      meetingUrl: booking.meeting_url,
      manageToken: parsed.data.token,
      ics: buildIcs(booking, booking.meeting_name, booking.status === 'cancelled'),
    })
  } catch (error) {
    next(error)
  }
})

app.post('/api/public/booking/cancel', async (req, res, next) => {
  const parsed = manageSchema.safeParse(req.body)
  if (!parsed.success) return res.status(404).json({ error: 'This booking link is invalid.' })
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await client.query(
      `SELECT b.*,mt.name AS meeting_name FROM bookings b JOIN meeting_types mt ON mt.id=b.meeting_type_id
       WHERE b.manage_token_hash=$1 AND b.manage_expires_at > now() LIMIT 1 FOR UPDATE`,
      [sha256(parsed.data.token)],
    )
    if (!result.rowCount) {
      await client.query('ROLLBACK')
      return res.status(404).json({ error: 'This booking link is invalid.' })
    }
    const booking = result.rows[0]
    if (booking.status === 'cancelled') {
      await client.query('COMMIT')
      return res.json({ ref: booking.ref, status: 'cancelled', notificationSent: false })
    }
    if (new Date(booking.starts_at).getTime() <= Date.now()) {
      await client.query('ROLLBACK')
      return res.status(409).json({ error: 'A meeting that has already started cannot be cancelled online.' })
    }
    await client.query("UPDATE bookings SET status='cancelled',updated_at=now() WHERE id=$1", [booking.id])
    await client.query('DELETE FROM booking_locks WHERE booking_id=$1', [booking.id])
    await client.query('COMMIT')
    const mailer = createMailer()
    let emailSent = false
    if (mailer && process.env.ADMIN_NOTIFY_EMAIL) {
      try {
        await Promise.all([
          mailer.sendMail({ from: process.env.MAIL_FROM_SALES, to: booking.email, subject: `Consultation cancelled (${booking.ref})`, text: `Your consultation ${booking.ref} has been cancelled.`, icalEvent: { filename: `${booking.ref}-cancelled.ics`, method: 'CANCEL', content: buildIcs(booking, booking.meeting_name, true) } }),
          mailer.sendMail({ from: process.env.MAIL_FROM_SALES, to: process.env.ADMIN_NOTIFY_EMAIL, subject: `Consultation cancelled · ${booking.ref}`, text: `Consultation ${booking.ref} for ${booking.name} (${booking.email}) was cancelled.` }),
        ])
        emailSent = true
      } catch {
        emailSent = false
      }
    }
    return res.json({ ref: booking.ref, status: 'cancelled', notificationSent: emailSent })
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {})
    next(error)
  } finally {
    client.release()
  }
})

if (process.env.NODE_ENV === 'production') {
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const distDir = path.join(rootDir, 'dist')
  app.use(express.static(distDir, { maxAge: '1h', immutable: false }))
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api/')) return next()
    if (!req.accepts('html')) return next()
    res.sendFile(path.join(distDir, 'index.html'))
  })
}

app.use((error, _req, res, _next) => {
  console.error(error)
  res.status(500).json({ error: 'The server could not complete your request. Please try again later.' })
})

const port = Number(process.env.PORT || 3001)
app.listen(port, () => console.log(`Backend listening on port ${port}`))

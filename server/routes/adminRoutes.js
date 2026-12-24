import crypto from 'node:crypto'
import * as argon2 from '@node-rs/argon2'
import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { boolParam, isTrue, parseJsonArray } from '../db/helpers.js'
import { seedDatabase } from '../db/seed.js'
import {
  buildIcs,
  generateToken,
  pepperHash,
  safeEqual,
  sanitizeCsvCell,
  sha256,
  slugify,
} from '../security.js'
import { formatInZone } from '../time.js'
import {
  adminAvailabilityRuleSchema,
  adminBlockedDateSchema,
  adminBookingPatchSchema,
  adminCaseStudySchema,
  adminFaqSchema,
  adminInquiryPatchSchema,
  adminLoginSchema,
  adminMeetingTypeSchema,
  adminPlanSchema,
  adminPostSchema,
  adminServiceSchema,
  adminSettingsSchema,
  adminTestimonialSchema,
  idParamSchema,
  zodFieldErrors,
} from '../validation.js'

const LOGIN_FAILURE_DELAY_MS = [0, 250, 600, 1200, 2500]

export function createAdminRouter({ db, outbox, config, sendError, logger }) {
  const router = Router()
  const failedAttemptsByIp = new Map()

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, res) => sendError(res, 429, 'RATE_LIMITED', 'Too many login attempts. Please wait 15 minutes and try again.'),
  })

  async function writeAudit(actor, action, entity, entityId, meta = {}) {
    await db.run(
      `INSERT INTO audit_log (id, actor, action, entity, entity_id, meta, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [crypto.randomUUID(), actor, action, entity, entityId || null, JSON.stringify(meta), new Date().toISOString()],
    )
  }

  async function requireAdmin(req, res, next) {
    try {
      const authHeader = req.headers.authorization || ''
      if (!authHeader.startsWith('Bearer ')) {
        return sendError(res, 401, 'UNAUTHORIZED', 'Authentication required.')
      }
      const rawToken = authHeader.slice(7).trim()
      if (rawToken.length < 32) {
        return sendError(res, 401, 'UNAUTHORIZED', 'Authentication required.')
      }
      const tokenHash = pepperHash(rawToken, config.TOKEN_PEPPER)
      const nowIso = new Date().toISOString()
      const session = await db.get(
        `SELECT * FROM admin_sessions WHERE token_hash = ? AND expires_at > ? LIMIT 1`,
        [tokenHash, nowIso],
      )
      if (!session || !safeEqual(session.token_hash, tokenHash)) {
        return sendError(res, 401, 'UNAUTHORIZED', 'Authentication required.')
      }
      req.admin = { sessionId: session.id, email: config.ADMIN_EMAIL || 'admin' }
      return next()
    } catch (error) {
      return next(error)
    }
  }

  router.post('/login', loginLimiter, async (req, res, next) => {
    try {
      const parsed = adminLoginSchema.safeParse(req.body)
      if (!parsed.success) {
        return sendError(res, 400, 'VALIDATION_FAILED', 'Enter a valid email and password.', zodFieldErrors(parsed.error))
      }
      if (!config.ADMIN_EMAIL || !config.ADMIN_PASSWORD_HASH) {
        return sendError(res, 503, 'INTERNAL', 'Admin login is not configured on this server.')
      }

      const ipKey = pepperHash(req.ip || 'unknown', config.TOKEN_PEPPER)
      const failCount = failedAttemptsByIp.get(ipKey) || 0
      const delayMs = LOGIN_FAILURE_DELAY_MS[Math.min(failCount, LOGIN_FAILURE_DELAY_MS.length - 1)]
      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs))
      }

      const emailMatch = safeEqual(parsed.data.email.trim().toLowerCase(), config.ADMIN_EMAIL.trim().toLowerCase())
      let passwordMatch = false
      try {
        passwordMatch = await argon2.verify(config.ADMIN_PASSWORD_HASH, parsed.data.password)
      } catch {
        passwordMatch = false
      }

      if (!emailMatch || !passwordMatch) {
        failedAttemptsByIp.set(ipKey, failCount + 1)
        logger.warn('admin_login_failed', { requestId: req.requestId })
        return sendError(res, 401, 'UNAUTHORIZED', 'Invalid email or password.')
      }

      failedAttemptsByIp.delete(ipKey)
      const sessionToken = generateToken(32)
      const nowIso = new Date().toISOString()
      const expiresAt = new Date(Date.now() + 8 * 3600000).toISOString()

      await db.run(
        `INSERT INTO admin_sessions (id, token_hash, expires_at, created_at, ip_hash) VALUES (?, ?, ?, ?, ?)`,
        [crypto.randomUUID(), pepperHash(sessionToken, config.TOKEN_PEPPER), expiresAt, nowIso, sha256(`${req.ip || 'unknown'}:${config.TOKEN_PEPPER}`)],
      )
      await writeAudit(config.ADMIN_EMAIL, 'login', 'admin', null, {})
      return res.json({ token: sessionToken, expiresAt, email: config.ADMIN_EMAIL })
    } catch (error) {
      return next(error)
    }
  })

  router.use(requireAdmin)

  router.post('/logout', async (req, res, next) => {
    try {
      await db.run('DELETE FROM admin_sessions WHERE id = ?', [req.admin.sessionId])
      await writeAudit(req.admin.email, 'logout', 'admin', null, {})
      return res.json({ ok: true })
    } catch (error) {
      return next(error)
    }
  })

  router.get('/me', (req, res) => {
    return res.json({ email: req.admin.email })
  })

  router.get('/stats', async (_req, res, next) => {
    try {
      const nowIso = new Date().toISOString()
      const newInquiries = Number((await db.get(`SELECT COUNT(*) AS count FROM leads WHERE LOWER(status) = 'new'`))?.count || 0)
      const upcomingBookings = Number((await db.get(`SELECT COUNT(*) AS count FROM bookings WHERE status = 'confirmed' AND starts_at > ?`, [nowIso]))?.count || 0)
      const failedEmails = Number((await db.get(`SELECT COUNT(*) AS count FROM email_outbox WHERE status = 'failed'`))?.count || 0)
      const totalServices = Number((await db.get(`SELECT COUNT(*) AS count FROM services`))?.count || 0)
      const publishedWork = Number((await db.get(`SELECT COUNT(*) AS count FROM case_studies WHERE published = ?`, [boolParam(db, true)]))?.count || 0)
      return res.json({ newInquiries, upcomingBookings, failedEmails, totalServices, publishedWork })
    } catch (error) {
      return next(error)
    }
  })

  router.post('/seed', async (req, res, next) => {
    try {
      const result = await seedDatabase(db, { onlyIfEmpty: true })
      await writeAudit(req.admin.email, 'seed', 'database', null, result)
      return res.json(result)
    } catch (error) {
      return next(error)
    }
  })

  /* ---------- Inquiries ---------- */
  router.get('/contact-requests', async (req, res, next) => {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status.trim().toLowerCase() : ''
      const rows = status && ['new', 'contacted', 'closed'].includes(status)
        ? await db.all(`SELECT id, ref, name, email, phone, company, source, service, message, status, notes, created_at, updated_at FROM leads WHERE LOWER(status) = ? ORDER BY created_at DESC LIMIT 500`, [status])
        : await db.all(`SELECT id, ref, name, email, phone, company, source, service, message, status, notes, created_at, updated_at FROM leads ORDER BY created_at DESC LIMIT 500`)
      return res.json(rows.map((row) => ({ ...row, status: String(row.status || 'new').toLowerCase() })))
    } catch (error) {
      return next(error)
    }
  })

  router.patch('/contact-requests/:id', async (req, res, next) => {
    try {
      const id = idParamSchema.safeParse(req.params.id)
      const parsed = adminInquiryPatchSchema.safeParse(req.body)
      if (!id.success || !parsed.success) {
        return sendError(res, 400, 'VALIDATION_FAILED', 'Invalid inquiry update.', parsed.success ? undefined : zodFieldErrors(parsed.error))
      }
      const existing = await db.get('SELECT id, status, notes FROM leads WHERE id = ?', [id.data])
      if (!existing) return sendError(res, 404, 'NOT_FOUND', 'Inquiry not found.')

      const nextStatus = parsed.data.status ? parsed.data.status.toLowerCase() : String(existing.status).toLowerCase()
      const nextNotes = parsed.data.notes !== undefined ? parsed.data.notes : (existing.notes || '')
      await db.run(
        `UPDATE leads SET status = ?, notes = ?, updated_at = ? WHERE id = ?`,
        [nextStatus, nextNotes, new Date().toISOString(), id.data],
      )
      await writeAudit(req.admin.email, 'update', 'contact_request', id.data, { status: nextStatus, notesUpdated: parsed.data.notes !== undefined })
      return res.json({ ok: true, id: id.data, status: nextStatus, notes: nextNotes })
    } catch (error) {
      return next(error)
    }
  })

  /* ---------- Bookings ---------- */
  router.get('/bookings', async (req, res, next) => {
    try {
      const filter = typeof req.query.filter === 'string' ? req.query.filter.trim().toLowerCase() : 'all'
      const nowIso = new Date().toISOString()
      let rows
      if (filter === 'upcoming') {
        rows = await db.all(
          `SELECT b.*, m.name AS meeting_name FROM bookings b LEFT JOIN meeting_types m ON m.id = b.meeting_type_id
           WHERE b.starts_at >= ? AND b.status = 'confirmed' ORDER BY b.starts_at ASC LIMIT 500`,
          [nowIso],
        )
      } else if (filter === 'past') {
        rows = await db.all(
          `SELECT b.*, m.name AS meeting_name FROM bookings b LEFT JOIN meeting_types m ON m.id = b.meeting_type_id
           WHERE b.starts_at < ? OR b.status != 'confirmed' ORDER BY b.starts_at DESC LIMIT 500`,
          [nowIso],
        )
      } else {
        rows = await db.all(
          `SELECT b.*, m.name AS meeting_name FROM bookings b LEFT JOIN meeting_types m ON m.id = b.meeting_type_id
           ORDER BY b.starts_at DESC LIMIT 500`,
        )
      }
      return res.json(rows.map((r) => ({
        id: r.id,
        ref: r.ref,
        name: r.name,
        email: r.email,
        phone: r.phone || '',
        company: r.company || '',
        service: r.service || '',
        budget_range: r.budget_range || '',
        meeting_type_id: r.meeting_type_id,
        meeting_name: r.meeting_name || r.meeting_type_id,
        starts_at: r.starts_at,
        ends_at: r.ends_at,
        timezone: r.timezone,
        status: r.status,
        meeting_url: r.meeting_url,
        topic: r.topic,
        cancelled_at: r.cancelled_at || null,
        cancel_reason: r.cancel_reason || '',
        created_at: r.created_at,
      })))
    } catch (error) {
      return next(error)
    }
  })

  router.patch('/bookings/:id', async (req, res, next) => {
    try {
      const id = idParamSchema.safeParse(req.params.id)
      const parsed = adminBookingPatchSchema.safeParse(req.body)
      if (!id.success || !parsed.success) {
        return sendError(res, 400, 'VALIDATION_FAILED', 'Invalid booking update.', parsed.success ? undefined : zodFieldErrors(parsed.error))
      }
      const existing = await db.get(
        `SELECT b.*, m.name AS meeting_name FROM bookings b LEFT JOIN meeting_types m ON m.id = b.meeting_type_id WHERE b.id = ?`,
        [id.data],
      )
      if (!existing) return sendError(res, 404, 'NOT_FOUND', 'Booking not found.')

      const nowIso = new Date().toISOString()
      const isCancelling = parsed.data.status === 'cancelled' && existing.status !== 'cancelled'
      await db.run(
        `UPDATE bookings SET status = ?, cancelled_at = ?, cancel_reason = ?, updated_at = ? WHERE id = ?`,
        [
          parsed.data.status,
          isCancelling ? nowIso : existing.cancelled_at,
          parsed.data.cancelReason || existing.cancel_reason || '',
          nowIso,
          id.data,
        ],
      )
      if (isCancelling) {
        const formattedTime = formatInZone(existing.starts_at, existing.timezone || config.TIMEZONE)
        const ics = buildIcs(existing, existing.meeting_name || 'Consultation', config.PUBLIC_SITE_URL, true)
        await outbox.enqueue(existing.email, 'booking_cancellation', {
          ref: existing.ref,
          name: existing.name,
          formattedTime,
          ics,
        })
        void outbox.processPending()
      }
      await writeAudit(req.admin.email, 'update', 'booking', id.data, { status: parsed.data.status })
      return res.json({ ok: true, id: id.data, status: parsed.data.status })
    } catch (error) {
      return next(error)
    }
  })

  /* ---------- Availability ---------- */
  router.get('/availability-rules', async (_req, res, next) => {
    try {
      const rows = await db.all('SELECT * FROM availability_rules ORDER BY weekday ASC, start_time ASC')
      return res.json(rows.map((r) => ({
        id: r.id,
        weekday: Number(r.weekday),
        startTime: r.start_time,
        endTime: r.end_time,
        bufferMin: Number(r.buffer_min ?? 15),
        meetingTypeIds: parseJsonArray(r.meeting_type_ids),
        active: isTrue(r.active),
      })))
    } catch (error) {
      return next(error)
    }
  })

  router.post('/availability-rules', async (req, res, next) => {
    try {
      const parsed = adminAvailabilityRuleSchema.safeParse(req.body)
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_FAILED', 'Invalid availability rule.', zodFieldErrors(parsed.error))
      if (parsed.data.endTime <= parsed.data.startTime) {
        return sendError(res, 400, 'VALIDATION_FAILED', 'End time must be after start time.')
      }
      const id = crypto.randomUUID()
      await db.run(
        `INSERT INTO availability_rules (id, weekday, start_time, end_time, buffer_min, meeting_type_ids, active)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, parsed.data.weekday, parsed.data.startTime, parsed.data.endTime, parsed.data.bufferMin, JSON.stringify(parsed.data.meetingTypeIds), boolParam(db, parsed.data.active)],
      )
      await writeAudit(req.admin.email, 'create', 'availability_rule', id, parsed.data)
      return res.status(201).json({ id, ...parsed.data })
    } catch (error) {
      return next(error)
    }
  })

  router.put('/availability-rules/:id', async (req, res, next) => {
    try {
      const parsed = adminAvailabilityRuleSchema.safeParse(req.body)
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_FAILED', 'Invalid availability rule.', zodFieldErrors(parsed.error))
      if (parsed.data.endTime <= parsed.data.startTime) {
        return sendError(res, 400, 'VALIDATION_FAILED', 'End time must be after start time.')
      }
      const result = await db.run(
        `UPDATE availability_rules SET weekday = ?, start_time = ?, end_time = ?, buffer_min = ?, meeting_type_ids = ?, active = ? WHERE id = ?`,
        [parsed.data.weekday, parsed.data.startTime, parsed.data.endTime, parsed.data.bufferMin, JSON.stringify(parsed.data.meetingTypeIds), boolParam(db, parsed.data.active), req.params.id],
      )
      if (!result.changes) return sendError(res, 404, 'NOT_FOUND', 'Availability rule not found.')
      await writeAudit(req.admin.email, 'update', 'availability_rule', req.params.id, parsed.data)
      return res.json({ id: req.params.id, ...parsed.data })
    } catch (error) {
      return next(error)
    }
  })

  router.delete('/availability-rules/:id', async (req, res, next) => {
    try {
      const result = await db.run('DELETE FROM availability_rules WHERE id = ?', [req.params.id])
      if (!result.changes) return sendError(res, 404, 'NOT_FOUND', 'Availability rule not found.')
      await writeAudit(req.admin.email, 'delete', 'availability_rule', req.params.id, {})
      return res.json({ ok: true })
    } catch (error) {
      return next(error)
    }
  })

  router.get('/blocked-dates', async (_req, res, next) => {
    try {
      const rows = await db.all('SELECT * FROM blocked_dates ORDER BY date ASC')
      return res.json(rows.map((r) => ({ id: r.id, date: r.date, endDate: r.end_date || '', reason: r.reason || '' })))
    } catch (error) {
      return next(error)
    }
  })

  router.post('/blocked-dates', async (req, res, next) => {
    try {
      const parsed = adminBlockedDateSchema.safeParse(req.body)
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_FAILED', 'Invalid blocked date.', zodFieldErrors(parsed.error))
      if (parsed.data.endDate && parsed.data.endDate < parsed.data.date) {
        return sendError(res, 400, 'VALIDATION_FAILED', 'End date cannot be before start date.')
      }
      const id = crypto.randomUUID()
      await db.run(
        `INSERT INTO blocked_dates (id, date, end_date, reason) VALUES (?, ?, ?, ?)`,
        [id, parsed.data.date, parsed.data.endDate || null, parsed.data.reason],
      )
      await writeAudit(req.admin.email, 'create', 'blocked_date', id, parsed.data)
      return res.status(201).json({ id, ...parsed.data })
    } catch (error) {
      return next(error)
    }
  })

  router.delete('/blocked-dates/:id', async (req, res, next) => {
    try {
      const result = await db.run('DELETE FROM blocked_dates WHERE id = ?', [req.params.id])
      if (!result.changes) return sendError(res, 404, 'NOT_FOUND', 'Blocked date not found.')
      await writeAudit(req.admin.email, 'delete', 'blocked_date', req.params.id, {})
      return res.json({ ok: true })
    } catch (error) {
      return next(error)
    }
  })

  router.get('/meeting-types', async (_req, res, next) => {
    try {
      const rows = await db.all('SELECT * FROM meeting_types ORDER BY name ASC')
      return res.json(rows.map((r) => ({
        id: r.id,
        key: r.id,
        name: r.name,
        durationMin: Number(r.duration_min),
        bufferMin: Number(r.buffer_min ?? 15),
        description: r.description || '',
        active: isTrue(r.active),
      })))
    } catch (error) {
      return next(error)
    }
  })

  router.post('/meeting-types', async (req, res, next) => {
    try {
      const parsed = adminMeetingTypeSchema.safeParse(req.body)
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_FAILED', 'Invalid meeting type.', zodFieldErrors(parsed.error))
      const id = parsed.data.key || slugify(parsed.data.name) || crypto.randomUUID()
      const exists = await db.get('SELECT id FROM meeting_types WHERE id = ?', [id])
      if (exists) return sendError(res, 409, 'VALIDATION_FAILED', 'A meeting type with that key already exists.')
      await db.run(
        `INSERT INTO meeting_types (id, name, duration_min, buffer_min, description, active) VALUES (?, ?, ?, ?, ?, ?)`,
        [id, parsed.data.name, parsed.data.durationMin, parsed.data.bufferMin, parsed.data.description, boolParam(db, parsed.data.active)],
      )
      await writeAudit(req.admin.email, 'create', 'meeting_type', id, parsed.data)
      return res.status(201).json({ id, key: id, ...parsed.data })
    } catch (error) {
      return next(error)
    }
  })

  router.put('/meeting-types/:id', async (req, res, next) => {
    try {
      const parsed = adminMeetingTypeSchema.safeParse(req.body)
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_FAILED', 'Invalid meeting type.', zodFieldErrors(parsed.error))
      const result = await db.run(
        `UPDATE meeting_types SET name = ?, duration_min = ?, buffer_min = ?, description = ?, active = ? WHERE id = ?`,
        [parsed.data.name, parsed.data.durationMin, parsed.data.bufferMin, parsed.data.description, boolParam(db, parsed.data.active), req.params.id],
      )
      if (!result.changes) return sendError(res, 404, 'NOT_FOUND', 'Meeting type not found.')
      await writeAudit(req.admin.email, 'update', 'meeting_type', req.params.id, parsed.data)
      return res.json({ id: req.params.id, key: req.params.id, ...parsed.data })
    } catch (error) {
      return next(error)
    }
  })

  router.get('/settings', async (_req, res, next) => {
    try {
      const rows = await db.all('SELECT key, value FROM settings')
      return res.json(Object.fromEntries(rows.map((r) => [r.key, r.value])))
    } catch (error) {
      return next(error)
    }
  })

  router.put('/settings', async (req, res, next) => {
    try {
      const parsed = adminSettingsSchema.safeParse(req.body)
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_FAILED', 'Invalid settings.', zodFieldErrors(parsed.error))
      for (const [key, value] of Object.entries(parsed.data)) {
        if (value === undefined) continue
        const existing = await db.get('SELECT key FROM settings WHERE key = ?', [key])
        if (existing) {
          await db.run('UPDATE settings SET value = ? WHERE key = ?', [String(value), key])
        } else {
          await db.run('INSERT INTO settings (key, value) VALUES (?, ?)', [key, String(value)])
        }
      }
      await writeAudit(req.admin.email, 'update', 'settings', null, parsed.data)
      const rows = await db.all('SELECT key, value FROM settings')
      return res.json(Object.fromEntries(rows.map((r) => [r.key, r.value])))
    } catch (error) {
      return next(error)
    }
  })

  /* ---------- Content CRUD: Services ---------- */
  router.get('/services', async (_req, res, next) => {
    try {
      const rows = await db.all('SELECT * FROM services ORDER BY sort_order ASC, name ASC')
      return res.json(rows.map((r) => ({
        id: r.id,
        slug: r.slug,
        name: r.name,
        summary: r.summary,
        body: r.body || '',
        icon: r.icon || '',
        deliverables: parseJsonArray(r.deliverables),
        techTags: parseJsonArray(r.tech_tags),
        timelineRange: r.timeline_range || '',
        sortOrder: Number(r.sort_order || 0),
        published: isTrue(r.published),
      })))
    } catch (error) {
      return next(error)
    }
  })

  router.post('/services', async (req, res, next) => {
    try {
      const parsed = adminServiceSchema.safeParse(req.body)
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_FAILED', 'Invalid service data.', zodFieldErrors(parsed.error))
      const slug = parsed.data.slug || slugify(parsed.data.name)
      const id = crypto.randomUUID()
      const now = new Date().toISOString()
      await db.run(
        `INSERT INTO services (id, slug, name, summary, body, icon, deliverables, tech_tags, timeline_range, faq, sort_order, published, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, ?)`,
        [id, slug, parsed.data.name, parsed.data.summary, parsed.data.body, parsed.data.icon, JSON.stringify(parsed.data.deliverables), JSON.stringify(parsed.data.techTags), parsed.data.timelineRange, parsed.data.sortOrder, boolParam(db, parsed.data.published), now, now],
      )
      await writeAudit(req.admin.email, 'create', 'service', id, { slug, published: parsed.data.published })
      return res.status(201).json({ id, slug, ...parsed.data })
    } catch (error) {
      if (String(error?.message || '').toLowerCase().includes('unique') || error?.code === '23505') {
        return sendError(res, 409, 'VALIDATION_FAILED', 'A service with that slug already exists.')
      }
      return next(error)
    }
  })

  router.put('/services/:id', async (req, res, next) => {
    try {
      const parsed = adminServiceSchema.safeParse(req.body)
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_FAILED', 'Invalid service data.', zodFieldErrors(parsed.error))
      const slug = parsed.data.slug || slugify(parsed.data.name)
      const result = await db.run(
        `UPDATE services SET slug = ?, name = ?, summary = ?, body = ?, icon = ?, deliverables = ?, tech_tags = ?, timeline_range = ?, sort_order = ?, published = ?, updated_at = ? WHERE id = ?`,
        [slug, parsed.data.name, parsed.data.summary, parsed.data.body, parsed.data.icon, JSON.stringify(parsed.data.deliverables), JSON.stringify(parsed.data.techTags), parsed.data.timelineRange, parsed.data.sortOrder, boolParam(db, parsed.data.published), new Date().toISOString(), req.params.id],
      )
      if (!result.changes) return sendError(res, 404, 'NOT_FOUND', 'Service not found.')
      await writeAudit(req.admin.email, 'update', 'service', req.params.id, { slug, published: parsed.data.published })
      return res.json({ id: req.params.id, slug, ...parsed.data })
    } catch (error) {
      return next(error)
    }
  })

  router.delete('/services/:id', async (req, res, next) => {
    try {
      const result = await db.run('DELETE FROM services WHERE id = ?', [req.params.id])
      if (!result.changes) return sendError(res, 404, 'NOT_FOUND', 'Service not found.')
      await writeAudit(req.admin.email, 'delete', 'service', req.params.id, {})
      return res.json({ ok: true })
    } catch (error) {
      return next(error)
    }
  })

  /* ---------- Plans ---------- */
  router.get('/plans', async (_req, res, next) => {
    try {
      const rows = await db.all('SELECT * FROM plans ORDER BY sort_order ASC, name ASC')
      return res.json(rows.map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description || '',
        priceFromPKR: r.price_from_pkr === null || r.price_from_pkr === undefined ? null : Number(r.price_from_pkr),
        priceFromUSD: r.price_from_usd === null || r.price_from_usd === undefined ? null : Number(r.price_from_usd),
        features: parseJsonArray(r.features),
        sortOrder: Number(r.sort_order || 0),
        published: isTrue(r.published),
      })))
    } catch (error) {
      return next(error)
    }
  })

  router.post('/plans', async (req, res, next) => {
    try {
      const parsed = adminPlanSchema.safeParse(req.body)
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_FAILED', 'Invalid plan data.', zodFieldErrors(parsed.error))
      const id = crypto.randomUUID()
      await db.run(
        `INSERT INTO plans (id, name, description, price_from_pkr, price_from_usd, features, sort_order, published)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, parsed.data.name, parsed.data.description, parsed.data.priceFromPKR, parsed.data.priceFromUSD, JSON.stringify(parsed.data.features), parsed.data.sortOrder, boolParam(db, parsed.data.published)],
      )
      await writeAudit(req.admin.email, 'create', 'plan', id, { name: parsed.data.name })
      return res.status(201).json({ id, ...parsed.data })
    } catch (error) {
      return next(error)
    }
  })

  router.put('/plans/:id', async (req, res, next) => {
    try {
      const parsed = adminPlanSchema.safeParse(req.body)
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_FAILED', 'Invalid plan data.', zodFieldErrors(parsed.error))
      const result = await db.run(
        `UPDATE plans SET name = ?, description = ?, price_from_pkr = ?, price_from_usd = ?, features = ?, sort_order = ?, published = ? WHERE id = ?`,
        [parsed.data.name, parsed.data.description, parsed.data.priceFromPKR, parsed.data.priceFromUSD, JSON.stringify(parsed.data.features), parsed.data.sortOrder, boolParam(db, parsed.data.published), req.params.id],
      )
      if (!result.changes) return sendError(res, 404, 'NOT_FOUND', 'Plan not found.')
      await writeAudit(req.admin.email, 'update', 'plan', req.params.id, { name: parsed.data.name })
      return res.json({ id: req.params.id, ...parsed.data })
    } catch (error) {
      return next(error)
    }
  })

  router.delete('/plans/:id', async (req, res, next) => {
    try {
      const result = await db.run('DELETE FROM plans WHERE id = ?', [req.params.id])
      if (!result.changes) return sendError(res, 404, 'NOT_FOUND', 'Plan not found.')
      await writeAudit(req.admin.email, 'delete', 'plan', req.params.id, {})
      return res.json({ ok: true })
    } catch (error) {
      return next(error)
    }
  })

  /* ---------- Case Studies ---------- */
  router.get('/case-studies', async (_req, res, next) => {
    try {
      const rows = await db.all('SELECT * FROM case_studies ORDER BY created_at DESC')
      return res.json(rows.map((r) => ({
        id: r.id,
        slug: r.slug,
        kind: r.kind || 'client',
        title: r.title,
        clientName: r.client_name || '',
        summary: r.summary || '',
        challenge: r.challenge || '',
        solution: r.solution || '',
        results: parseJsonArray(r.results),
        stack: parseJsonArray(r.stack),
        duration: r.duration || '',
        published: isTrue(r.published),
        publishedAt: r.published_at || null,
      })))
    } catch (error) {
      return next(error)
    }
  })

  router.post('/case-studies', async (req, res, next) => {
    try {
      const parsed = adminCaseStudySchema.safeParse(req.body)
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_FAILED', 'Invalid case study data.', zodFieldErrors(parsed.error))
      const slug = parsed.data.slug || slugify(parsed.data.title)
      const id = crypto.randomUUID()
      const publishedAt = parsed.data.published ? (parsed.data.publishedAt || new Date().toISOString()) : parsed.data.publishedAt
      await db.run(
        `INSERT INTO case_studies (id, slug, kind, title, client_name, summary, challenge, solution, results, stack, duration, published, published_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, slug, parsed.data.kind, parsed.data.title, parsed.data.clientName, parsed.data.summary, parsed.data.challenge, parsed.data.solution, JSON.stringify(parsed.data.results), JSON.stringify(parsed.data.stack), parsed.data.duration, boolParam(db, parsed.data.published), publishedAt, new Date().toISOString()],
      )
      await writeAudit(req.admin.email, 'create', 'case_study', id, { slug, kind: parsed.data.kind, published: parsed.data.published })
      return res.status(201).json({ id, slug, ...parsed.data, publishedAt })
    } catch (error) {
      if (String(error?.message || '').toLowerCase().includes('unique') || error?.code === '23505') {
        return sendError(res, 409, 'VALIDATION_FAILED', 'A case study with that slug already exists.')
      }
      return next(error)
    }
  })

  router.put('/case-studies/:id', async (req, res, next) => {
    try {
      const parsed = adminCaseStudySchema.safeParse(req.body)
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_FAILED', 'Invalid case study data.', zodFieldErrors(parsed.error))
      const slug = parsed.data.slug || slugify(parsed.data.title)
      const publishedAt = parsed.data.published ? (parsed.data.publishedAt || new Date().toISOString()) : parsed.data.publishedAt
      const result = await db.run(
        `UPDATE case_studies SET slug = ?, kind = ?, title = ?, client_name = ?, summary = ?, challenge = ?, solution = ?, results = ?, stack = ?, duration = ?, published = ?, published_at = ? WHERE id = ?`,
        [slug, parsed.data.kind, parsed.data.title, parsed.data.clientName, parsed.data.summary, parsed.data.challenge, parsed.data.solution, JSON.stringify(parsed.data.results), JSON.stringify(parsed.data.stack), parsed.data.duration, boolParam(db, parsed.data.published), publishedAt, req.params.id],
      )
      if (!result.changes) return sendError(res, 404, 'NOT_FOUND', 'Case study not found.')
      await writeAudit(req.admin.email, 'update', 'case_study', req.params.id, { slug, published: parsed.data.published })
      return res.json({ id: req.params.id, slug, ...parsed.data, publishedAt })
    } catch (error) {
      return next(error)
    }
  })

  router.delete('/case-studies/:id', async (req, res, next) => {
    try {
      const result = await db.run('DELETE FROM case_studies WHERE id = ?', [req.params.id])
      if (!result.changes) return sendError(res, 404, 'NOT_FOUND', 'Case study not found.')
      await writeAudit(req.admin.email, 'delete', 'case_study', req.params.id, {})
      return res.json({ ok: true })
    } catch (error) {
      return next(error)
    }
  })

  /* ---------- Posts ---------- */
  router.get('/posts', async (_req, res, next) => {
    try {
      const rows = await db.all('SELECT * FROM posts ORDER BY created_at DESC')
      return res.json(rows.map((r) => ({
        id: r.id,
        slug: r.slug,
        title: r.title,
        excerpt: r.excerpt || '',
        body: r.body || '',
        tags: parseJsonArray(r.tags),
        seoTitle: r.seo_title || '',
        seoDescription: r.seo_description || '',
        published: isTrue(r.published) || Boolean(r.published_at),
        publishedAt: r.published_at || null,
      })))
    } catch (error) {
      return next(error)
    }
  })

  router.post('/posts', async (req, res, next) => {
    try {
      const parsed = adminPostSchema.safeParse(req.body)
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_FAILED', 'Invalid post data.', zodFieldErrors(parsed.error))
      const slug = parsed.data.slug || slugify(parsed.data.title)
      const id = crypto.randomUUID()
      const publishedAt = parsed.data.published ? (parsed.data.publishedAt || new Date().toISOString()) : null
      await db.run(
        `INSERT INTO posts (id, slug, title, excerpt, body, tags, seo_title, seo_description, published, published_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, slug, parsed.data.title, parsed.data.excerpt, parsed.data.body, JSON.stringify(parsed.data.tags), parsed.data.seoTitle || null, parsed.data.seoDescription || null, boolParam(db, parsed.data.published), publishedAt, new Date().toISOString()],
      )
      await writeAudit(req.admin.email, 'create', 'post', id, { slug, published: parsed.data.published })
      return res.status(201).json({ id, slug, ...parsed.data, publishedAt })
    } catch (error) {
      if (String(error?.message || '').toLowerCase().includes('unique') || error?.code === '23505') {
        return sendError(res, 409, 'VALIDATION_FAILED', 'A post with that slug already exists.')
      }
      return next(error)
    }
  })

  router.put('/posts/:id', async (req, res, next) => {
    try {
      const parsed = adminPostSchema.safeParse(req.body)
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_FAILED', 'Invalid post data.', zodFieldErrors(parsed.error))
      const slug = parsed.data.slug || slugify(parsed.data.title)
      const publishedAt = parsed.data.published ? (parsed.data.publishedAt || new Date().toISOString()) : null
      const result = await db.run(
        `UPDATE posts SET slug = ?, title = ?, excerpt = ?, body = ?, tags = ?, seo_title = ?, seo_description = ?, published = ?, published_at = ? WHERE id = ?`,
        [slug, parsed.data.title, parsed.data.excerpt, parsed.data.body, JSON.stringify(parsed.data.tags), parsed.data.seoTitle || null, parsed.data.seoDescription || null, boolParam(db, parsed.data.published), publishedAt, req.params.id],
      )
      if (!result.changes) return sendError(res, 404, 'NOT_FOUND', 'Post not found.')
      await writeAudit(req.admin.email, 'update', 'post', req.params.id, { slug, published: parsed.data.published })
      return res.json({ id: req.params.id, slug, ...parsed.data, publishedAt })
    } catch (error) {
      return next(error)
    }
  })

  router.delete('/posts/:id', async (req, res, next) => {
    try {
      const result = await db.run('DELETE FROM posts WHERE id = ?', [req.params.id])
      if (!result.changes) return sendError(res, 404, 'NOT_FOUND', 'Post not found.')
      await writeAudit(req.admin.email, 'delete', 'post', req.params.id, {})
      return res.json({ ok: true })
    } catch (error) {
      return next(error)
    }
  })

  /* ---------- FAQs ---------- */
  router.get('/faqs', async (_req, res, next) => {
    try {
      const rows = await db.all('SELECT * FROM faqs ORDER BY scope ASC, sort_order ASC')
      return res.json(rows.map((r) => ({
        id: r.id,
        question: r.question,
        answer: r.answer,
        scope: r.scope,
        sortOrder: Number(r.sort_order || 0),
        published: isTrue(r.published),
      })))
    } catch (error) {
      return next(error)
    }
  })

  router.post('/faqs', async (req, res, next) => {
    try {
      const parsed = adminFaqSchema.safeParse(req.body)
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_FAILED', 'Invalid FAQ data.', zodFieldErrors(parsed.error))
      const id = crypto.randomUUID()
      await db.run(
        `INSERT INTO faqs (id, question, answer, scope, sort_order, published) VALUES (?, ?, ?, ?, ?, ?)`,
        [id, parsed.data.question, parsed.data.answer, parsed.data.scope, parsed.data.sortOrder, boolParam(db, parsed.data.published)],
      )
      await writeAudit(req.admin.email, 'create', 'faq', id, { scope: parsed.data.scope })
      return res.status(201).json({ id, ...parsed.data })
    } catch (error) {
      return next(error)
    }
  })

  router.put('/faqs/:id', async (req, res, next) => {
    try {
      const parsed = adminFaqSchema.safeParse(req.body)
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_FAILED', 'Invalid FAQ data.', zodFieldErrors(parsed.error))
      const result = await db.run(
        `UPDATE faqs SET question = ?, answer = ?, scope = ?, sort_order = ?, published = ? WHERE id = ?`,
        [parsed.data.question, parsed.data.answer, parsed.data.scope, parsed.data.sortOrder, boolParam(db, parsed.data.published), req.params.id],
      )
      if (!result.changes) return sendError(res, 404, 'NOT_FOUND', 'FAQ not found.')
      await writeAudit(req.admin.email, 'update', 'faq', req.params.id, { scope: parsed.data.scope })
      return res.json({ id: req.params.id, ...parsed.data })
    } catch (error) {
      return next(error)
    }
  })

  router.delete('/faqs/:id', async (req, res, next) => {
    try {
      const result = await db.run('DELETE FROM faqs WHERE id = ?', [req.params.id])
      if (!result.changes) return sendError(res, 404, 'NOT_FOUND', 'FAQ not found.')
      await writeAudit(req.admin.email, 'delete', 'faq', req.params.id, {})
      return res.json({ ok: true })
    } catch (error) {
      return next(error)
    }
  })

  /* ---------- Testimonials (strict consent + verified guard) ---------- */
  router.get('/testimonials', async (_req, res, next) => {
    try {
      const rows = await db.all('SELECT * FROM testimonials ORDER BY created_at DESC')
      return res.json(rows.map((r) => ({
        id: r.id,
        quote: r.quote,
        authorName: r.author_name,
        role: r.role || '',
        company: r.company || '',
        verified: isTrue(r.verified),
        consentToPublish: isTrue(r.consent_to_publish),
        published: isTrue(r.published),
      })))
    } catch (error) {
      return next(error)
    }
  })

  router.post('/testimonials', async (req, res, next) => {
    try {
      const parsed = adminTestimonialSchema.safeParse(req.body)
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_FAILED', 'Invalid testimonial data.', zodFieldErrors(parsed.error))
      if (parsed.data.published && (!parsed.data.verified || !parsed.data.consentToPublish)) {
        return sendError(res, 400, 'VALIDATION_FAILED', 'A testimonial can only be published after both Verified and Consent to Publish are checked.')
      }
      const id = crypto.randomUUID()
      await db.run(
        `INSERT INTO testimonials (id, author_name, role, company, quote, verified, consent_to_publish, published, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, parsed.data.authorName, parsed.data.role, parsed.data.company, parsed.data.quote, boolParam(db, parsed.data.verified), boolParam(db, parsed.data.consentToPublish), boolParam(db, parsed.data.published), new Date().toISOString()],
      )
      await writeAudit(req.admin.email, 'create', 'testimonial', id, { published: parsed.data.published })
      return res.status(201).json({ id, ...parsed.data })
    } catch (error) {
      return next(error)
    }
  })

  router.put('/testimonials/:id', async (req, res, next) => {
    try {
      const parsed = adminTestimonialSchema.safeParse(req.body)
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_FAILED', 'Invalid testimonial data.', zodFieldErrors(parsed.error))
      if (parsed.data.published && (!parsed.data.verified || !parsed.data.consentToPublish)) {
        return sendError(res, 400, 'VALIDATION_FAILED', 'A testimonial can only be published after both Verified and Consent to Publish are checked.')
      }
      const result = await db.run(
        `UPDATE testimonials SET author_name = ?, role = ?, company = ?, quote = ?, verified = ?, consent_to_publish = ?, published = ? WHERE id = ?`,
        [parsed.data.authorName, parsed.data.role, parsed.data.company, parsed.data.quote, boolParam(db, parsed.data.verified), boolParam(db, parsed.data.consentToPublish), boolParam(db, parsed.data.published), req.params.id],
      )
      if (!result.changes) return sendError(res, 404, 'NOT_FOUND', 'Testimonial not found.')
      await writeAudit(req.admin.email, 'update', 'testimonial', req.params.id, { published: parsed.data.published })
      return res.json({ id: req.params.id, ...parsed.data })
    } catch (error) {
      return next(error)
    }
  })

  router.delete('/testimonials/:id', async (req, res, next) => {
    try {
      const result = await db.run('DELETE FROM testimonials WHERE id = ?', [req.params.id])
      if (!result.changes) return sendError(res, 404, 'NOT_FOUND', 'Testimonial not found.')
      await writeAudit(req.admin.email, 'delete', 'testimonial', req.params.id, {})
      return res.json({ ok: true })
    } catch (error) {
      return next(error)
    }
  })

  /* ---------- Email outbox & audit ---------- */
  router.get('/email-outbox', async (_req, res, next) => {
    try {
      const rows = await db.all(
        `SELECT id, recipient, template, status, attempts, next_attempt_at, last_error, created_at, sent_at
         FROM email_outbox ORDER BY created_at DESC LIMIT 500`,
      )
      return res.json(rows)
    } catch (error) {
      return next(error)
    }
  })

  router.post('/email-outbox/:id/retry', async (req, res, next) => {
    try {
      const updated = await outbox.retryById(req.params.id)
      if (!updated) return sendError(res, 404, 'NOT_FOUND', 'Email outbox record not found.')
      await writeAudit(req.admin.email, 'retry', 'email_outbox', req.params.id, {})
      return res.json({ ok: true })
    } catch (error) {
      return next(error)
    }
  })

  router.get('/audit-log', async (_req, res, next) => {
    try {
      const rows = await db.all('SELECT * FROM audit_log ORDER BY created_at DESC LIMIT 200')
      return res.json(rows)
    } catch (error) {
      return next(error)
    }
  })

  /* ---------- CSV exports ---------- */
  router.get('/export/contact-requests.csv', async (req, res, next) => {
    try {
      const rows = await db.all(
        `SELECT ref, name, email, phone, company, source, service, status, message, notes, created_at, updated_at
         FROM leads ORDER BY created_at DESC`,
      )
      const headers = ['ref', 'name', 'email', 'phone', 'company', 'source', 'service', 'status', 'message', 'notes', 'created_at', 'updated_at']
      const lines = [
        headers.join(','),
        ...rows.map((row) => headers.map((key) => sanitizeCsvCell(row[key])).join(',')),
      ]
      await writeAudit(req.admin.email, 'export_csv', 'contact_requests', null, { rows: rows.length })
      res.setHeader('Content-Type', 'text/csv; charset=utf-8')
      res.setHeader('Content-Disposition', 'attachment; filename="contact-requests.csv"')
      res.setHeader('Cache-Control', 'no-store')
      return res.send(`${lines.join('\r\n')}\r\n`)
    } catch (error) {
      return next(error)
    }
  })

  router.get('/export/bookings.csv', async (req, res, next) => {
    try {
      const rows = await db.all(
        `SELECT ref, name, email, phone, company, service, budget_range, meeting_type_id, starts_at, ends_at, timezone, status, meeting_url, cancel_reason, created_at
         FROM bookings ORDER BY starts_at DESC`,
      )
      const headers = ['ref', 'name', 'email', 'phone', 'company', 'service', 'budget_range', 'meeting_type_id', 'starts_at', 'ends_at', 'timezone', 'status', 'meeting_url', 'cancel_reason', 'created_at']
      const lines = [
        headers.join(','),
        ...rows.map((row) => headers.map((key) => sanitizeCsvCell(row[key])).join(',')),
      ]
      await writeAudit(req.admin.email, 'export_csv', 'bookings', null, { rows: rows.length })
      res.setHeader('Content-Type', 'text/csv; charset=utf-8')
      res.setHeader('Content-Disposition', 'attachment; filename="bookings.csv"')
      res.setHeader('Cache-Control', 'no-store')
      return res.send(`${lines.join('\r\n')}\r\n`)
    } catch (error) {
      return next(error)
    }
  })

  /* ---------- Retention purge (> 24 months) ---------- */
  router.delete('/retention', async (req, res, next) => {
    try {
      if (req.query.confirm !== 'true') {
        return sendError(res, 400, 'VALIDATION_FAILED', 'Pass confirm=true to delete records older than 24 months.')
      }
      const cutoff = new Date()
      cutoff.setUTCMonth(cutoff.getUTCMonth() - 24)
      const cutoffIso = cutoff.toISOString()
      const deletedBookings = await db.run('DELETE FROM bookings WHERE created_at < ?', [cutoffIso])
      const deletedLeads = await db.run('DELETE FROM leads WHERE created_at < ?', [cutoffIso])
      await writeAudit(req.admin.email, 'retention_purge', 'records', null, {
        cutoff: cutoffIso,
        deletedBookings: deletedBookings.changes,
        deletedLeads: deletedLeads.changes,
      })
      return res.json({
        cutoff: cutoffIso,
        deletedBookings: deletedBookings.changes,
        deletedLeads: deletedLeads.changes,
      })
    } catch (error) {
      return next(error)
    }
  })

  return router
}

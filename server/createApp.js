import crypto from 'node:crypto'
import cors from 'cors'
import express from 'express'
import { rateLimit } from 'express-rate-limit'
import helmet from 'helmet'
import { z } from 'zod'
import { boolParam, isTrue, parseJsonArray } from './db/helpers.js'
import { createOutboxService } from './email/outbox.js'
import { createEmailProvider } from './email/provider.js'
import { silentLogger } from './logger.js'
import { createAdminRouter } from './routes/adminRoutes.js'
import {
  buildIcs,
  generateToken,
  pepperHash,
  safeEqual,
  sha256,
  verifyTurnstile,
} from './security.js'
import {
  BookingError,
  cancelBookingByToken,
  computeAvailableSlots,
  createBookingAtomic,
  findBookingByReferenceAndToken,
  listBookingOptions,
  uniqueReference,
} from './services/bookingService.js'
import {
  bookingInputSchema,
  cancelBookingSchema,
  contactInputSchema,
  referenceSchema,
  slotsInputSchema,
  slugParamSchema,
  tokenSchema,
  zodFieldErrors,
} from './validation.js'

const MIN_FORM_FILL_MS = 3000

export function createApp({ db, config, emailProvider, logger = silentLogger }) {
  const provider = emailProvider || createEmailProvider(config, logger)
  const outbox = createOutboxService({
    db,
    provider,
    siteUrl: config.PUBLIC_SITE_URL,
    logger,
  })

  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', config.TRUST_PROXY ?? 1)

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
    },
    referrerPolicy: { policy: 'no-referrer' },
    crossOriginResourcePolicy: { policy: 'same-site' },
  }))

  app.use(express.json({ limit: '50kb' }))
  app.use(express.urlencoded({ extended: false, limit: '50kb' }))

  app.use((req, res, next) => {
    const incoming = typeof req.headers['x-request-id'] === 'string' ? req.headers['x-request-id'].trim() : ''
    const requestId = incoming && incoming.length <= 128 && /^[a-zA-Z0-9._-]+$/.test(incoming)
      ? incoming
      : crypto.randomUUID()
    req.requestId = requestId
    res.setHeader('X-Request-Id', requestId)
    res.setHeader('Cache-Control', 'no-store')

    const started = performance.now()
    res.on('finish', () => {
      if (req.path === '/health' || req.path === '/api/health' || req.path === '/api/v1/health') return
      logger.info('http_request', {
        requestId,
        method: req.method,
        path: req.path,
        status: res.statusCode,
        durationMs: Math.round(performance.now() - started),
      })
    })
    next()
  })

  function sendError(res, status, code, message, fields) {
    return res.status(status).json({
      error: {
        code,
        message,
        ...(fields && Object.keys(fields).length > 0 ? { fields } : {}),
        requestId: String(res.getHeader('X-Request-Id') || 'unknown'),
      },
    })
  }

  // Exact-match CORS allowlist (no wildcard, no credentials)
  const allowlist = new Set(config.corsOrigins || [])
  app.use(cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true)
      if (allowlist.has(origin.replace(/\/$/, ''))) return callback(null, true)
      return callback(new Error('Origin not allowed'))
    },
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    credentials: false,
    maxAge: 600,
  }))

  // Instant liveness check (never touches DB)
  const livenessHandler = (_req, res) => res.json({ status: 'ok', ok: true })
  app.get('/health', livenessHandler)
  app.get('/api/health', livenessHandler)
  app.get('/api/v1/health', livenessHandler)

  // Readiness check (verifies DB connection)
  const readinessHandler = async (_req, res) => {
    try {
      const ok = await db.ping()
      if (!ok) return res.status(503).json({ status: 'not_ready', ok: false })
      return res.json({ status: 'ready', ok: true, database: db.dialect })
    } catch {
      return res.status(503).json({ status: 'not_ready', ok: false })
    }
  }
  app.get('/ready', readinessHandler)
  app.get('/api/ready', readinessHandler)
  app.get('/api/v1/ready', readinessHandler)

  // Rate limiters (in-memory; single instance on free hosting — documented in DECISIONS.md)
  const isTest = config.NODE_ENV === 'test'
  const makeLimiter = (windowMs, limit, message) => rateLimit({
    windowMs,
    limit: isTest ? limit : limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, res) => sendError(res, 429, 'RATE_LIMITED', message),
  })

  const globalLimiter = makeLimiter(15 * 60 * 1000, 300, 'Too many requests. Please wait and try again.')
  const contactLimiter = makeLimiter(60 * 60 * 1000, 5, 'Too many contact messages. Please wait before trying again.')
  const bookingLimiter = makeLimiter(60 * 60 * 1000, 10, 'Too many booking attempts. Please wait before trying again.')
  const slotsLimiter = makeLimiter(15 * 60 * 1000, 120, 'Too many availability checks. Please wait and try again.')
  const lookupLimiter = makeLimiter(60 * 60 * 1000, 30, 'Too many lookup attempts. Please wait and try again.')

  app.use('/api', globalLimiter)

  function sendCachedJson(req, res, body) {
    const serialized = JSON.stringify(body)
    const etag = `"${crypto.createHash('sha256').update(serialized).digest('base64url')}"`
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300')
    res.setHeader('ETag', etag)
    if (req.headers['if-none-match'] === etag) {
      return res.status(304).end()
    }
    return res.type('application/json').send(serialized)
  }

  function mapService(row) {
    return {
      $id: row.id,
      slug: row.slug,
      name: row.name,
      summary: row.summary,
      body: row.body || '',
      icon: row.icon || '',
      deliverables: parseJsonArray(row.deliverables),
      techTags: parseJsonArray(row.tech_tags),
      timelineRange: row.timeline_range || '',
      faq: row.faq || '[]',
      order: Number(row.sort_order || 0),
      published: isTrue(row.published),
    }
  }

  function mapCaseStudy(row) {
    return {
      $id: row.id,
      slug: row.slug,
      kind: row.kind || 'client',
      title: row.title,
      clientName: row.client_name || '',
      summary: row.summary || '',
      challenge: row.challenge || '',
      solution: row.solution || '',
      results: parseJsonArray(row.results),
      stack: parseJsonArray(row.stack),
      duration: row.duration || '',
      publishedAt: row.published_at || row.created_at || null,
    }
  }

  function mapPost(row) {
    return {
      $id: row.id,
      slug: row.slug,
      title: row.title,
      excerpt: row.excerpt || '',
      body: row.body || '',
      tags: parseJsonArray(row.tags),
      seoTitle: row.seo_title || '',
      seoDescription: row.seo_description || '',
      publishedAt: row.published_at,
    }
  }

  /* ---------- Public Content API (/api/v1) ---------- */
  app.get('/api/v1/services', async (req, res, next) => {
    try {
      const rows = await db.all(
        `SELECT * FROM services WHERE published = ? ORDER BY sort_order ASC, name ASC`,
        [boolParam(db, true)],
      )
      return sendCachedJson(req, res, rows.map(mapService))
    } catch (error) {
      return next(error)
    }
  })

  app.get('/api/v1/services/:slug', async (req, res, next) => {
    try {
      const slug = slugParamSchema.safeParse(req.params.slug)
      if (!slug.success) return sendError(res, 400, 'VALIDATION_FAILED', 'Invalid service slug.')
      const row = await db.get(
        `SELECT * FROM services WHERE slug = ? AND published = ? LIMIT 1`,
        [slug.data, boolParam(db, true)],
      )
      if (!row) return sendError(res, 404, 'NOT_FOUND', 'Service not found.')
      return sendCachedJson(req, res, mapService(row))
    } catch (error) {
      return next(error)
    }
  })

  app.get('/api/v1/plans', async (req, res, next) => {
    try {
      const rows = await db.all(
        `SELECT * FROM plans WHERE published = ? ORDER BY sort_order ASC, name ASC`,
        [boolParam(db, true)],
      )
      return sendCachedJson(req, res, rows.map((row) => ({
        $id: row.id,
        name: row.name,
        description: row.description || '',
        priceFromPKR: row.price_from_pkr === null || row.price_from_pkr === undefined ? null : Number(row.price_from_pkr),
        priceFromUSD: row.price_from_usd === null || row.price_from_usd === undefined ? null : Number(row.price_from_usd),
        features: parseJsonArray(row.features),
        order: Number(row.sort_order || 0),
      })))
    } catch (error) {
      return next(error)
    }
  })

  app.get('/api/v1/case-studies', async (req, res, next) => {
    try {
      const rows = await db.all(
        `SELECT * FROM case_studies WHERE published = ? ORDER BY created_at DESC`,
        [boolParam(db, true)],
      )
      return sendCachedJson(req, res, rows.map(mapCaseStudy))
    } catch (error) {
      return next(error)
    }
  })

  app.get('/api/v1/case-studies/:slug', async (req, res, next) => {
    try {
      const slug = slugParamSchema.safeParse(req.params.slug)
      if (!slug.success) return sendError(res, 400, 'VALIDATION_FAILED', 'Invalid case study slug.')
      const row = await db.get(
        `SELECT * FROM case_studies WHERE slug = ? AND published = ? LIMIT 1`,
        [slug.data, boolParam(db, true)],
      )
      if (!row) return sendError(res, 404, 'NOT_FOUND', 'Case study not found.')
      return sendCachedJson(req, res, mapCaseStudy(row))
    } catch (error) {
      return next(error)
    }
  })

  app.get('/api/v1/posts', async (req, res, next) => {
    try {
      const nowIso = new Date().toISOString()
      const rows = await db.all(
        `SELECT * FROM posts WHERE published_at IS NOT NULL AND published_at <= ? ORDER BY published_at DESC`,
        [nowIso],
      )
      return sendCachedJson(req, res, rows.map(mapPost))
    } catch (error) {
      return next(error)
    }
  })

  app.get('/api/v1/posts/:slug', async (req, res, next) => {
    try {
      const slug = slugParamSchema.safeParse(req.params.slug)
      if (!slug.success) return sendError(res, 400, 'VALIDATION_FAILED', 'Invalid post slug.')
      const nowIso = new Date().toISOString()
      const row = await db.get(
        `SELECT * FROM posts WHERE slug = ? AND published_at IS NOT NULL AND published_at <= ? LIMIT 1`,
        [slug.data, nowIso],
      )
      if (!row) return sendError(res, 404, 'NOT_FOUND', 'Article not found.')
      return sendCachedJson(req, res, mapPost(row))
    } catch (error) {
      return next(error)
    }
  })

  app.get('/api/v1/faqs', async (req, res, next) => {
    try {
      const scope = z.enum(['home', 'booking', 'general']).safeParse(req.query.scope || 'home')
      if (!scope.success) return sendError(res, 400, 'VALIDATION_FAILED', 'Invalid FAQ scope.')
      const rows = await db.all(
        `SELECT * FROM faqs WHERE scope = ? AND published = ? ORDER BY sort_order ASC`,
        [scope.data, boolParam(db, true)],
      )
      return sendCachedJson(req, res, rows.map((row) => ({
        $id: row.id,
        question: row.question,
        answer: row.answer,
        scope: row.scope,
        order: Number(row.sort_order || 0),
      })))
    } catch (error) {
      return next(error)
    }
  })

  app.get('/api/v1/testimonials', async (req, res, next) => {
    try {
      const rows = await db.all(
        `SELECT * FROM testimonials WHERE published = ? AND verified = ? AND consent_to_publish = ?`,
        [boolParam(db, true), boolParam(db, true), boolParam(db, true)],
      )
      return sendCachedJson(req, res, rows.map((row) => ({
        $id: row.id,
        authorName: row.author_name,
        role: row.role || '',
        company: row.company || '',
        quote: row.quote,
        verified: true,
        published: true,
      })))
    } catch (error) {
      return next(error)
    }
  })

  /* ---------- Abuse check helper ---------- */
  function isBotSubmission(body) {
    if (typeof body?.website === 'string' && body.website.trim().length > 0) return true
    if (typeof body?.formStartedAt === 'number' && Number.isFinite(body.formStartedAt)) {
      const elapsed = Date.now() - body.formStartedAt
      if (elapsed >= 0 && elapsed < MIN_FORM_FILL_MS) return true
    }
    return false
  }

  /* ---------- Contact & Tracking ---------- */
  app.post('/api/v1/contact', contactLimiter, async (req, res, next) => {
    try {
      if (isBotSubmission(req.body)) {
        return res.status(202).json({ accepted: true, ref: 'ISH-RECEIVED', reference: 'ISH-RECEIVED' })
      }
      const parsed = contactInputSchema.safeParse(req.body)
      if (!parsed.success) {
        return sendError(res, 400, 'VALIDATION_FAILED', 'Please check the highlighted fields and try again.', zodFieldErrors(parsed.error))
      }

      if (config.TURNSTILE_SECRET) {
        const turnstile = await verifyTurnstile({
          token: parsed.data.turnstileToken,
          secret: config.TURNSTILE_SECRET,
          remoteIp: req.ip,
        })
        if (!turnstile.ok) {
          return sendError(res, 400, 'VALIDATION_FAILED', 'Spam verification failed. Please try again.')
        }
      }

      const email = parsed.data.email.trim().toLowerCase()
      const ipHash = pepperHash(req.ip || 'unknown', config.TOKEN_PEPPER)
      const uaHash = pepperHash(String(req.headers['user-agent'] || ''), config.TOKEN_PEPPER)
      const requestHash = sha256(`${ipHash}:${email}`)

      const dayAgo = new Date(Date.now() - 24 * 3600000).toISOString()
      const emailCountRow = await db.get(
        `SELECT COUNT(*) AS count FROM leads WHERE email = ? AND created_at > ?`,
        [email, dayAgo],
      )
      if (Number(emailCountRow?.count || 0) >= 3) {
        return sendError(res, 429, 'RATE_LIMITED', 'Too many messages sent from this email today. Please try again tomorrow.')
      }

      const ref = await uniqueReference(db, 'leads')
      const token = generateToken(32)
      const nowIso = new Date().toISOString()
      const trackingExpires = new Date(Date.now() + 90 * 86400000).toISOString()

      await db.run(
        `INSERT INTO leads (id, ref, name, email, phone, company, source, service, message, status, notes, tracking_token_hash, tracking_expires_at, consent_at, request_hash, ip_hash, user_agent_hash, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'contact', '', ?, 'new', '', ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          crypto.randomUUID(),
          ref,
          parsed.data.name,
          email,
          parsed.data.phone,
          parsed.data.company,
          parsed.data.message,
          pepperHash(token, config.TOKEN_PEPPER),
          trackingExpires,
          nowIso,
          requestHash,
          ipHash,
          uaHash,
          nowIso,
          nowIso,
        ],
      )

      const trackingUrl = `${config.PUBLIC_SITE_URL}/request-tracking?reference=${encodeURIComponent(ref)}&token=${encodeURIComponent(token)}`

      await outbox.enqueue(email, 'contact_receipt', {
        ref,
        name: parsed.data.name,
        trackingUrl,
      })
      if (config.OWNER_NOTIFY_EMAIL) {
        await outbox.enqueue(config.OWNER_NOTIFY_EMAIL, 'owner_contact_alert', {
          ref,
          name: parsed.data.name,
          email,
          phone: parsed.data.phone,
          company: parsed.data.company,
          message: parsed.data.message,
        })
      }
      void outbox.processPending()

      return res.status(201).json({
        ref,
        reference: ref,
        trackingToken: token,
        trackingUrl,
        emailSent: false,
      })
    } catch (error) {
      return next(error)
    }
  })

  app.get('/api/v1/contact/track', lookupLimiter, async (req, res, next) => {
    try {
      const refParsed = referenceSchema.safeParse(req.query.reference)
      const tokenParsed = tokenSchema.safeParse(req.query.token)
      if (!refParsed.success || !tokenParsed.success) {
        return sendError(res, 404, 'TOKEN_INVALID', 'This tracking link is invalid or expired.')
      }
      const tokenHash = pepperHash(tokenParsed.data, config.TOKEN_PEPPER)
      const nowIso = new Date().toISOString()
      const row = await db.get(
        `SELECT ref, status, tracking_token_hash, created_at, updated_at FROM leads
         WHERE UPPER(ref) = UPPER(?) AND tracking_expires_at > ? LIMIT 1`,
        [refParsed.data, nowIso],
      )
      if (!row || !row.tracking_token_hash || !safeEqual(row.tracking_token_hash, tokenHash)) {
        return sendError(res, 404, 'TOKEN_INVALID', 'This tracking link is invalid or expired.')
      }
      return res.json({
        ref: row.ref,
        reference: row.ref,
        status: String(row.status || 'new').toLowerCase(),
        submittedAt: row.created_at,
        updatedAt: row.updated_at,
      })
    } catch (error) {
      return next(error)
    }
  })

  /* ---------- Booking ---------- */
  app.get('/api/v1/booking/options', async (_req, res, next) => {
    try {
      return res.json(await listBookingOptions(db, config))
    } catch (error) {
      return next(error)
    }
  })

  async function handleSlots(req, res, next, rawInput) {
    try {
      const parsed = slotsInputSchema.safeParse(rawInput)
      if (!parsed.success) {
        return sendError(res, 400, 'VALIDATION_FAILED', 'Choose a valid date and meeting type.', zodFieldErrors(parsed.error))
      }
      if (parsed.data.timezone && parsed.data.timezone !== config.TIMEZONE) {
        return sendError(res, 400, 'VALIDATION_FAILED', 'The selected timezone is not available for bookings.')
      }
      const result = await computeAvailableSlots({
        db,
        date: parsed.data.date,
        meetingTypeId: parsed.data.meetingTypeId,
        timezone: config.TIMEZONE,
      })
      return res.json(result)
    } catch (error) {
      if (error instanceof BookingError) return sendError(res, error.status, error.code, error.message)
      return next(error)
    }
  }

  app.get('/api/v1/booking/slots', slotsLimiter, (req, res, next) => handleSlots(req, res, next, {
    date: req.query.date,
    meetingTypeId: req.query.meetingType || req.query.meetingTypeId,
    timezone: req.query.timezone,
  }))

  app.post('/api/v1/booking/slots', slotsLimiter, (req, res, next) => handleSlots(req, res, next, req.body))

  app.post('/api/v1/booking', bookingLimiter, async (req, res, next) => {
    try {
      if (isBotSubmission(req.body)) {
        return res.status(202).json({ accepted: true, ref: 'ISH-RECEIVED', reference: 'ISH-RECEIVED' })
      }
      const parsed = bookingInputSchema.safeParse(req.body)
      if (!parsed.success) {
        return sendError(res, 400, 'VALIDATION_FAILED', 'Please check the booking details and try again.', zodFieldErrors(parsed.error))
      }

      if (config.TURNSTILE_SECRET) {
        const turnstile = await verifyTurnstile({
          token: parsed.data.turnstileToken,
          secret: config.TURNSTILE_SECRET,
          remoteIp: req.ip,
        })
        if (!turnstile.ok) {
          return sendError(res, 400, 'VALIDATION_FAILED', 'Spam verification failed. Please try again.')
        }
      }

      const ipHash = pepperHash(req.ip || 'unknown', config.TOKEN_PEPPER)
      const uaHash = pepperHash(String(req.headers['user-agent'] || ''), config.TOKEN_PEPPER)
      const requestHash = sha256(`${ipHash}:${parsed.data.email.trim().toLowerCase()}`)

      const booking = await createBookingAtomic({
        db,
        outbox,
        config,
        input: parsed.data,
        requestHash,
        ipHash,
        userAgentHash: uaHash,
      })

      return res.status(201).json(booking)
    } catch (error) {
      if (error instanceof BookingError) return sendError(res, error.status, error.code, error.message)
      if (error?.code === '23505' || error?.code === '23P01') {
        return sendError(res, 409, 'SLOT_TAKEN', 'That time was just booked. Please choose another slot.')
      }
      return next(error)
    }
  })

  app.get('/api/v1/booking/manage', lookupLimiter, async (req, res, next) => {
    try {
      const refParsed = referenceSchema.safeParse(req.query.reference)
      const tokenParsed = tokenSchema.safeParse(req.query.token)
      if (!refParsed.success || !tokenParsed.success) {
        return sendError(res, 404, 'TOKEN_INVALID', 'This booking link is invalid or expired.')
      }
      const booking = await findBookingByReferenceAndToken(db, config, refParsed.data, tokenParsed.data)
      if (!booking) {
        return sendError(res, 404, 'TOKEN_INVALID', 'This booking link is invalid or expired.')
      }
      return res.json({
        ref: booking.ref,
        reference: booking.ref,
        status: booking.status,
        meetingType: booking.meeting_name,
        startsAt: booking.starts_at,
        endsAt: booking.ends_at,
        timezone: booking.timezone,
        name: booking.name,
        email: booking.email,
        topic: booking.topic,
        meetingUrl: booking.meeting_url,
        manageToken: tokenParsed.data,
        ics: buildIcs(booking, booking.meeting_name, config.PUBLIC_SITE_URL, booking.status === 'cancelled'),
      })
    } catch (error) {
      return next(error)
    }
  })

  app.get('/api/v1/booking/ics', lookupLimiter, async (req, res, next) => {
    try {
      const refParsed = referenceSchema.safeParse(req.query.reference)
      const tokenParsed = tokenSchema.safeParse(req.query.token)
      if (!refParsed.success || !tokenParsed.success) {
        return sendError(res, 404, 'TOKEN_INVALID', 'This booking link is invalid or expired.')
      }
      const booking = await findBookingByReferenceAndToken(db, config, refParsed.data, tokenParsed.data)
      if (!booking) {
        return sendError(res, 404, 'TOKEN_INVALID', 'This booking link is invalid or expired.')
      }
      res.setHeader('Content-Type', 'text/calendar; charset=utf-8')
      res.setHeader('Content-Disposition', `attachment; filename="${booking.ref}.ics"`)
      return res.send(buildIcs(booking, booking.meeting_name, config.PUBLIC_SITE_URL, booking.status === 'cancelled'))
    } catch (error) {
      return next(error)
    }
  })

  app.post('/api/v1/booking/cancel', lookupLimiter, async (req, res, next) => {
    try {
      const parsed = cancelBookingSchema.safeParse(req.body)
      if (!parsed.success) {
        return sendError(res, 404, 'TOKEN_INVALID', 'This booking link is invalid or expired.')
      }
      const result = await cancelBookingByToken({
        db,
        outbox,
        config,
        reference: parsed.data.reference,
        token: parsed.data.token,
        reason: parsed.data.reason,
      })
      return res.json(result)
    } catch (error) {
      if (error instanceof BookingError) return sendError(res, error.status, error.code, error.message)
      return next(error)
    }
  })

  /* ---------- Owner Admin API ---------- */
  app.use('/api/v1/admin', createAdminRouter({ db, outbox, config, sendError, logger }))

  /* ---------- 404 & Error Handler ---------- */
  app.use((req, res) => sendError(res, 404, 'NOT_FOUND', `Route not found: ${req.method} ${req.path}`))

  app.use((error, req, res, next) => {
    if (res.headersSent) {
      return next(error)
    }
    if (error?.message === 'Origin not allowed') {
      return sendError(res, 403, 'FORBIDDEN', 'Origin not allowed.')
    }
    if (error?.type === 'entity.too.large') {
      return sendError(res, 413, 'VALIDATION_FAILED', 'Request body is too large.')
    }
    if (error instanceof SyntaxError && 'body' in error) {
      return sendError(res, 400, 'VALIDATION_FAILED', 'Malformed JSON body.')
    }
    logger.error('unhandled_error', {
      requestId: req.requestId,
      method: req.method,
      path: req.path,
      error: error?.message,
    })
    return sendError(res, 500, 'INTERNAL', 'The server could not complete your request. Please try again later.')
  })

  return { app, outbox }
}

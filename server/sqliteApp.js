import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { DatabaseSync } from 'node:sqlite'
import * as argon2 from '@node-rs/argon2'
import { loadServerConfig, ensureDataDirectory } from './config.js'

const config = loadServerConfig()
ensureDataDirectory(config.sqlitePath)

const dataDir = path.dirname(config.sqlitePath)
fs.mkdirSync(dataDir, { recursive: true })
const dbPath = process.env.SQLITE_DATABASE || config.sqlitePath
const db = new DatabaseSync(dbPath)
db.exec('PRAGMA foreign_keys = ON')
db.exec('PRAGMA journal_mode = WAL')
db.exec(`
  CREATE TABLE IF NOT EXISTS services (
    id TEXT PRIMARY KEY, slug TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
    summary TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', icon TEXT NOT NULL DEFAULT '',
    deliverables TEXT NOT NULL DEFAULT '[]', tech_tags TEXT NOT NULL DEFAULT '[]',
    timeline_range TEXT NOT NULL DEFAULT '', faq TEXT NOT NULL DEFAULT '[]',
    sort_order INTEGER NOT NULL DEFAULT 0, published INTEGER NOT NULL DEFAULT 1
  );
  CREATE TABLE IF NOT EXISTS faqs (
    id TEXT PRIMARY KEY, question TEXT NOT NULL, answer TEXT NOT NULL,
    scope TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS plans (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL,
    price_from_pkr REAL NOT NULL, price_from_usd REAL NOT NULL,
    features TEXT NOT NULL DEFAULT '[]', sort_order INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS case_studies (
    id TEXT PRIMARY KEY, slug TEXT UNIQUE NOT NULL, title TEXT NOT NULL,
    client_name TEXT NOT NULL DEFAULT '', summary TEXT NOT NULL DEFAULT '',
    challenge TEXT NOT NULL DEFAULT '', solution TEXT NOT NULL DEFAULT '',
    results TEXT NOT NULL DEFAULT '[]', stack TEXT NOT NULL DEFAULT '[]',
    duration TEXT NOT NULL DEFAULT '', published INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS testimonials (
    id TEXT PRIMARY KEY, author_name TEXT NOT NULL, role TEXT NOT NULL DEFAULT '',
    company TEXT NOT NULL DEFAULT '', quote TEXT NOT NULL, verified INTEGER NOT NULL DEFAULT 0,
    published INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS posts (
    id TEXT PRIMARY KEY, slug TEXT UNIQUE NOT NULL, title TEXT NOT NULL,
    excerpt TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '',
    tags TEXT NOT NULL DEFAULT '[]', published_at TEXT
  );
  CREATE TABLE IF NOT EXISTS meeting_types (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, duration_min INTEGER NOT NULL,
    description TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1
  );
  CREATE TABLE IF NOT EXISTS availability_rules (
    id TEXT PRIMARY KEY, weekday INTEGER NOT NULL,
    start_time TEXT NOT NULL, end_time TEXT NOT NULL,
    buffer_min INTEGER NOT NULL DEFAULT 0, meeting_type_ids TEXT NOT NULL DEFAULT '[]'
  );
  CREATE TABLE IF NOT EXISTS availability_exceptions (
    id TEXT PRIMARY KEY, date TEXT NOT NULL, type TEXT NOT NULL,
    start_time TEXT, end_time TEXT
  );
  CREATE TABLE IF NOT EXISTS blocked_dates (
    id TEXT PRIMARY KEY, date TEXT NOT NULL, reason TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY, value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS leads (
    id TEXT PRIMARY KEY, ref TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
    email TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', company TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL, service TEXT NOT NULL DEFAULT '', message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'New', tracking_token_hash TEXT,
    tracking_expires_at TEXT, request_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS email_outbox (
    id TEXT PRIMARY KEY,
    recipient TEXT NOT NULL,
    template TEXT NOT NULL,
    payload TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    attempts INTEGER NOT NULL DEFAULT 0,
    next_attempt_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_error TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    sent_at TEXT
  );
  CREATE TABLE IF NOT EXISTS bookings (
    id TEXT PRIMARY KEY, ref TEXT UNIQUE NOT NULL, lead_id TEXT,
    meeting_type_id TEXT NOT NULL, starts_at TEXT NOT NULL, ends_at TEXT NOT NULL,
    timezone TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL,
    topic TEXT NOT NULL, meeting_url TEXT NOT NULL, status TEXT NOT NULL,
    manage_token_hash TEXT UNIQUE NOT NULL, manage_expires_at TEXT NOT NULL,
    request_hash TEXT NOT NULL, buffer_min INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS admin_sessions (
    id TEXT PRIMARY KEY,
    token_hash TEXT UNIQUE NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ip_hash TEXT
  );
  CREATE TABLE IF NOT EXISTS audit_log (
    id TEXT PRIMARY KEY,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    entity TEXT NOT NULL,
    entity_id TEXT,
    meta TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_leads_email ON leads(email);
  CREATE INDEX IF NOT EXISTS idx_leads_request_hash ON leads(request_hash);
  CREATE INDEX IF NOT EXISTS idx_bookings_interval ON bookings(starts_at,ends_at,status);
`)

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex')
const pepperHash = (value) => sha256(`${value}${process.env.TOKEN_PEPPER || 'local-development-token-pepper-not-for-production'}`)
const crockfordAlphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const randomRef = (_prefix) => {
  const random = crypto.randomBytes(5).toString('hex')
  let value = BigInt(`0x${random}`)
  let suffix = ''
  for (let index = 0; index < 6; index += 1) {
    suffix = crockfordAlphabet[value % 32n] + suffix
    value = value / 32n
  }
  return `ISH-${suffix}`
}
const uniqueRef = (table, prefix) => {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const ref = randomRef(prefix)
    const found = db.prepare(`SELECT 1 FROM ${table} WHERE ref = ?`).get(ref)
    if (!found) return ref
  }
  throw new Error('Unable to allocate reference')
}
const jsonArray = (value) => JSON.parse(value || '[]')
const timezone = process.env.DEFAULT_TIMEZONE || 'Asia/Karachi'
const siteUrl = (process.env.SITE_URL || 'http://localhost:5173').replace(/\/$/, '')

const serviceCount = db.prepare('SELECT count(*) AS count FROM services').get().count
if (serviceCount === 0) {
  const insert = db.prepare(`
    INSERT INTO services(id,slug,name,summary,body,icon,deliverables,tech_tags,timeline_range,sort_order,published)
    VALUES(?,?,?,?,?,?,?,?,?,?,1)
  `)
  const services = [
    ['web-development', 'Web Development', 'Fast, accessible, conversion-focused websites for local businesses and growing teams.', 'Websites, landing pages, online stores and CMS-backed content.', '[]', '["React","TypeScript","PostgreSQL"]'],
    ['web-apps-saas', 'Web Apps & SaaS', 'Secure products that turn complex workflows into dependable digital experiences.', 'Planning, UX, development and deployment.', '[]', '["React","Node.js","PostgreSQL"]'],
    ['mobile-apps', 'Mobile Apps', 'Practical cross-platform apps for customers, operations and distributed teams.', 'Discovery, build, testing and release.', '[]', '["React Native"]'],
    ['backend-apis', 'Backend & APIs', 'Reliable APIs, integrations and infrastructure built for real business operations.', 'Architecture, API development, integrations and monitoring.', '[]', '["Node.js","PostgreSQL"]'],
    ['custom-software', 'Custom Software', 'Purpose-built internal tools that remove repetitive manual work.', 'Workflow discovery, system design, development and handover.', '[]', '["React","Node.js"]'],
    ['ui-ux-design', 'UI/UX Design', 'Clear interfaces grounded in usability, strategy and accessibility.', 'Research, wireframes, UI design and design systems.', '[]', '["Figma"]'],
    ['maintenance-support', 'Maintenance & Support', 'Ongoing updates, monitoring and responsive technical support.', 'Updates, fixes and improvements.', '[]', '["Monitoring"]'],
    ['technical-consulting', 'Technical Consulting', 'Practical direction for architecture, delivery and modernization.', 'Technical audit, architecture and delivery planning.', '[]', '["Strategy"]'],
  ]
  for (let i = 0; i < services.length; i += 1) {
    const [slug, name, summary, deliverablesDescription, techTags] = services[i]
    insert.run(crypto.randomUUID(), slug, name, summary, `${summary} ${deliverablesDescription}`, '', deliverablesDescription ? '["Strategy","Implementation","Handover"]' : '[]', techTags, 'Confirmed after discovery', i + 1)
  }
}

const faqCount = db.prepare('SELECT count(*) AS count FROM faqs').get().count
if (faqCount === 0) {
  const insert = db.prepare('INSERT INTO faqs(id,question,answer,scope,sort_order) VALUES(?,?,?,?,?)')
  insert.run(crypto.randomUUID(), 'How do projects start?', 'Every engagement starts with a consultation and a written scope, timeline and proposal.', 'home', 1)
  insert.run(crypto.randomUUID(), 'How is progress shared?', 'Project updates, decisions and deliverables are shared through a dedicated client workspace.', 'home', 2)
  insert.run(crypto.randomUUID(), 'Can scope change?', 'Yes. Scope changes are documented and agreed before additional work begins.', 'home', 3)
}

const planCount = db.prepare('SELECT count(*) AS count FROM plans').get().count
if (planCount === 0) {
  const insert = db.prepare('INSERT INTO plans(id,name,description,price_from_pkr,price_from_usd,features,sort_order) VALUES(?,?,?,?,?,?,?)')
  insert.run(crypto.randomUUID(), 'Fixed project', 'A defined scope, timeline and investment for a specific deliverable.', 150000, 600, '["Defined scope","Milestone plan","Launch support"]', 1)
  insert.run(crypto.randomUUID(), 'Monthly retainer', 'Ongoing delivery capacity for products that need continuous improvement.', 75000, 300, '["Monthly capacity","Priority support","Regular reporting"]', 2)
  insert.run(crypto.randomUUID(), 'Maintenance plan', 'Ongoing care for websites and applications after launch.', 25000, 100, '["Health monitoring","Updates","Issue response"]', 3)
}

const meetingCount = db.prepare('SELECT count(*) AS count FROM meeting_types').get().count
if (meetingCount === 0) {
  db.prepare('INSERT INTO meeting_types(id,name,duration_min,description,active) VALUES(?,?,?,?,1)').run('consultation-30', 'Discovery consultation', 30, 'A first conversation about the project goals and best next step.')
  for (let weekday = 1; weekday <= 5; weekday += 1) {
    db.prepare('INSERT OR IGNORE INTO availability_rules(id,weekday,start_time,end_time,buffer_min,meeting_type_ids) VALUES(?,?,?,?,?,?)')
      .run(`weekday-${weekday}`, weekday, '09:00', '17:00', 15, '["consultation-30"]')
  }
}

const settingsSeed = [
  ['timezone', 'Asia/Karachi'],
  ['min_notice_hours', '24'],
  ['max_days_ahead', '60'],
]
for (const [key, value] of settingsSeed) {
  db.prepare('INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)').run(key, value)
}

const app = express()
app.disable('x-powered-by')
const allowedOrigins = config.CORS_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean)
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'none'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      imgSrc: ["'self'", 'data:'],
      fontSrc: ["'self'"],
      connectSrc: ["'self'", ...allowedOrigins()],
      frameAncestors: ["'none'"],
      baseUri: ["'none'"],
      formAction: ["'self'"],
      objectSrc: ["'none'"],
    },
  },
}))
app.use(express.json({ limit: '64kb' }))
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true)
    return callback(new Error('Origin not allowed'))
  },
  methods: ['GET', 'POST'],
}))
app.set('trust proxy', 1)

app.use((req, res, next) => {
  const requestId = req.headers['x-request-id']
    && String(req.headers['x-request-id']).length <= 128
    ? String(req.headers['x-request-id'])
    : crypto.randomUUID()
  req.requestId = requestId
  res.setHeader('X-Request-Id', requestId)
  res.setHeader('Cache-Control', req.method === 'GET' ? 'no-store' : 'no-store')
  next()
})

app.use('/api', rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many requests. Please wait and try again.' },
}))

const cleanError = (res, status, message, code = 'INTERNAL', fields) => res.status(status).json({
  error: {
    code,
    message,
    ...(fields ? { fields } : {}),
    requestId: res.getHeader('X-Request-Id') || 'unknown',
  },
})

app.get('/api/health', (_req, res) => res.json({ status: 'ok', ok: true }))
app.get('/api/v1/health', (_req, res) => res.json({ status: 'ok', ok: true }))

app.get('/api/ready', (_req, res) => {
  try {
    db.prepare('SELECT 1').get()
    return res.json({ status: 'ready', ok: true, database: 'sqlite' })
  } catch {
    return res.status(503).json({ status: 'not_ready', ok: false })
  }
})
app.get('/api/v1/ready', (_req, res) => {
  try {
    db.prepare('SELECT 1').get()
    return res.json({ status: 'ready', ok: true, database: 'sqlite' })
  } catch {
    return res.status(503).json({ status: 'not_ready', ok: false })
  }
})

function sendCachedJson(req, res, body) {
  const serialized = JSON.stringify(body)
  const etag = `"${crypto.createHash('sha256').update(serialized).digest('base64url')}"`
  res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300')
  res.setHeader('ETag', etag)
  if (req.headers['if-none-match'] === etag) return res.status(304).end()
  return res.json(body)
}

app.get('/api/v1/services', (req, res) => {
  const rows = db.prepare('SELECT * FROM services WHERE published=1 ORDER BY sort_order').all()
  return sendCachedJson(req, res, rows.map((row) => ({
    $id: row.id, slug: row.slug, name: row.name, summary: row.summary, body: row.body,
    icon: row.icon, deliverables: jsonArray(row.deliverables), techTags: jsonArray(row.tech_tags),
    timelineRange: row.timeline_range, faq: row.faq, order: row.sort_order, published: Boolean(row.published),
  })))
})

app.get('/api/v1/services/:slug', (req, res) => {
  const slug = z.string().min(1).max(128).safeParse(req.params.slug)
  if (!slug.success) return cleanError(res, 400, 'Invalid service slug.', 'VALIDATION_FAILED')
  const row = db.prepare('SELECT * FROM services WHERE slug=? AND published=1').get(slug.data)
  if (!row) return cleanError(res, 404, 'Service not found.', 'NOT_FOUND')
  return sendCachedJson(req, res, {
    $id: row.id, slug: row.slug, name: row.name, summary: row.summary, body: row.body,
    icon: row.icon, deliverables: jsonArray(row.deliverables), techTags: jsonArray(row.tech_tags),
    timelineRange: row.timeline_range, faq: row.faq, order: row.sort_order, published: Boolean(row.published),
  })
})

app.get('/api/v1/faqs', (req, res) => {
  const scope = z.enum(['home']).safeParse(req.query.scope || 'home')
  if (!scope.success) return cleanError(res, 400, 'Invalid FAQ scope.')
  const rows = db.prepare('SELECT * FROM faqs WHERE scope=? ORDER BY sort_order').all(scope.data)
  return sendCachedJson(req, res, rows.map((row) => ({ $id: row.id, question: row.question, answer: row.answer, scope: row.scope, order: row.sort_order })))
})

app.get('/api/v1/plans', (req, res) => {
  const rows = db.prepare('SELECT * FROM plans ORDER BY sort_order').all()
  return sendCachedJson(req, res, rows.map((row) => ({
    $id: row.id, name: row.name, description: row.description,
    priceFromPKR: row.price_from_pkr, priceFromUSD: row.price_from_usd,
    features: jsonArray(row.features), order: row.sort_order,
  })))
})

app.get('/api/v1/case-studies', (req, res) => {
  const rows = db.prepare('SELECT * FROM case_studies WHERE published=1 ORDER BY created_at DESC').all()
  return sendCachedJson(req, res, rows.map((row) => ({
    $id: row.id, slug: row.slug, title: row.title, clientName: row.client_name,
    summary: row.summary, challenge: row.challenge, solution: row.solution,
    results: jsonArray(row.results), stack: jsonArray(row.stack), duration: row.duration,
  })))
})

app.get('/api/v1/case-studies/:slug', (req, res) => {
  const slug = z.string().min(1).max(128).safeParse(req.params.slug)
  if (!slug.success) return cleanError(res, 400, 'Invalid case study slug.', 'VALIDATION_FAILED')
  const row = db.prepare('SELECT * FROM case_studies WHERE slug=? AND published=1').get(slug.data)
  if (!row) return cleanError(res, 404, 'Case study not found.', 'NOT_FOUND')
  return sendCachedJson(req, res, {
    $id: row.id, slug: row.slug, title: row.title, clientName: row.client_name,
    summary: row.summary, challenge: row.challenge, solution: row.solution,
    results: jsonArray(row.results), stack: jsonArray(row.stack), duration: row.duration,
  })
})

app.get('/api/v1/testimonials', (req, res) => {
  const rows = db.prepare('SELECT * FROM testimonials WHERE published=1 AND verified=1').all()
  return sendCachedJson(req, res, rows.map((row) => ({
    $id: row.id, authorName: row.author_name, role: row.role, company: row.company,
    quote: row.quote, verified: true, published: true,
  })))
})

app.get('/api/v1/posts', (req, res) => {
  const rows = db.prepare('SELECT * FROM posts WHERE published_at IS NOT NULL ORDER BY published_at DESC').all()
  return sendCachedJson(req, res, rows.map((row) => ({ $id: row.id, slug: row.slug, title: row.title, excerpt: row.excerpt, body: row.body, tags: jsonArray(row.tags), publishedAt: row.published_at })))
})

app.get('/api/v1/posts/:slug', (req, res) => {
  const slug = z.string().min(1).max(128).safeParse(req.params.slug)
  if (!slug.success) return cleanError(res, 400, 'Invalid post slug.', 'VALIDATION_FAILED')
  const row = db.prepare("SELECT * FROM posts WHERE slug=? AND published_at IS NOT NULL").get(slug.data)
  if (!row) return cleanError(res, 404, 'Post not found.', 'NOT_FOUND')
  return sendCachedJson(req, res, {
    $id: row.id, slug: row.slug, title: row.title, excerpt: row.excerpt, body: row.body,
    tags: jsonArray(row.tags), publishedAt: row.published_at,
  })
})

const contactSchema = z.object({
  name: z.string().trim().min(2).max(255),
  email: z.email().max(254),
  phone: z.string().trim().max(40).optional().default(''),
  company: z.string().trim().max(255).optional().default(''),
  message: z.string().trim().min(10).max(10000),
  website: z.string().max(0).optional().default(''),
  consent: z.boolean().refine(Boolean),
}).strict()

function withinRateLimit(req, email) {
  const hash = sha256(`${req.ip}|${email}`)
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString()
  const ipCount = db.prepare("SELECT count(*) AS count FROM leads WHERE request_hash=? AND created_at > ?").get(hash, since).count
  const emailCount = db.prepare("SELECT count(*) AS count FROM leads WHERE email=? AND created_at > ?").get(email, since).count
  return { allowed: ipCount < 5 && emailCount < 3, hash }
}

function enqueueEmail(recipient, template, payload) {
  db.prepare(`
    INSERT INTO email_outbox(id,recipient,template,payload,status,attempts,next_attempt_at)
    VALUES(?,?,?,?, 'pending',0,CURRENT_TIMESTAMP)
  `).run(crypto.randomUUID(), recipient, template, JSON.stringify(payload))
}

async function sendBrevoEmail(row, payload) {
  if (!process.env.BREVO_API_KEY || !process.env.EMAIL_FROM_ADDRESS) {
    throw new Error('Brevo email is not configured')
  }
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'accept': 'application/json',
      'api-key': process.env.BREVO_API_KEY,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      sender: { name: process.env.EMAIL_FROM_NAME || 'Ismail Software House', email: process.env.EMAIL_FROM_ADDRESS },
      to: [{ email: row.recipient }],
      subject: payload.subject,
      textContent: payload.text,
    }),
    signal: AbortSignal.timeout(10000),
  })
  if (!response.ok) throw new Error(`Brevo returned HTTP ${response.status}`)
}

async function processEmailOutbox() {
  const rows = db.prepare("SELECT * FROM email_outbox WHERE status='pending' AND next_attempt_at <= CURRENT_TIMESTAMP LIMIT 20").all()
  for (const row of rows) {
    const payload = JSON.parse(row.payload)
    try {
      if (process.env.EMAIL_PROVIDER === 'brevo') {
        await sendBrevoEmail(row, payload)
      } else {
        console.log(`Email outbox: ${row.template} -> ${row.recipient}`)
      }
      db.prepare("UPDATE email_outbox SET status='sent',attempts=attempts+1,sent_at=CURRENT_TIMESTAMP,last_error=NULL WHERE id=?").run(row.id)
    } catch {
      const attempts = row.attempts + 1
      const backoffMinutes = [1, 5, 30, 120][Math.min(attempts - 1, 3)]
      db.prepare("UPDATE email_outbox SET status=?,attempts=?,next_attempt_at=datetime('now',?),last_error=? WHERE id=?")
        .run(attempts >= 5 ? 'failed' : 'pending', attempts, `+${backoffMinutes} minutes`, 'Email provider unavailable', row.id)
    }
  }
}

setInterval(processEmailOutbox, 15000).unref()

app.post('/api/v1/contact', async (req, res) => {
  if (typeof req.body?.website === 'string' && req.body.website.length > 0) {
    return res.status(202).json({ accepted: true })
  }
  const parsed = contactSchema.safeParse(req.body)
  if (!parsed.success) return cleanError(res, 400, 'Please check the required fields and try again.')
  const email = parsed.data.email.trim().toLowerCase()
  const rate = withinRateLimit(req, email)
  if (!rate.allowed) return cleanError(res, 429, 'Too many requests. Please wait before trying again.')
  const ref = uniqueRef('leads', 'C')
  const token = crypto.randomBytes(32).toString('base64url')
  const trackingExpires = new Date(Date.now() + 30 * 86400000).toISOString()
  db.prepare(`
    INSERT INTO leads(id,ref,name,email,phone,company,source,service,message,status,tracking_token_hash,tracking_expires_at,request_hash)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(crypto.randomUUID(), ref, parsed.data.name, email, parsed.data.phone, parsed.data.company, 'contact', '', parsed.data.message, 'New', pepperHash(token), trackingExpires, rate.hash)
  const trackingUrl = `${siteUrl}/request-tracking?reference=${encodeURIComponent(ref)}&token=${encodeURIComponent(token)}`
  enqueueEmail(email, 'contact_receipt', {
    subject: `We received your message (${ref})`,
    text: `Hello ${parsed.data.name},\n\nReference: ${ref}\nTrack: ${trackingUrl}`,
  })
  if (process.env.ADMIN_NOTIFY_EMAIL) {
    enqueueEmail(process.env.ADMIN_NOTIFY_EMAIL, 'owner_contact_alert', {
      subject: `New general contact · ${ref}`,
      text: `Reference: ${ref}\nName: ${parsed.data.name}\nEmail: ${email}\nMessage: ${parsed.data.message}`,
    })
  }
  processEmailOutbox()
  res.status(201).json({ ref, trackingToken: token, trackingUrl, emailSent: false })
})

app.get('/api/v1/contact/tracking/:token', (req, res) => {
  const token = z.string().min(40).max(128).safeParse(req.params.token)
  if (!token.success) return cleanError(res, 404, 'This tracking link is invalid or expired.')
  const lead = db.prepare("SELECT * FROM leads WHERE tracking_token_hash=? AND tracking_expires_at > datetime('now')").get(pepperHash(token.data))
  if (!lead) return cleanError(res, 404, 'This tracking link is invalid or expired.')
  res.json({ ref: lead.ref, status: lead.status, service: lead.service || '', submittedAt: lead.created_at, updatedAt: lead.updated_at })
})

app.get('/api/v1/contact/track', (req, res) => {
  const reference = z.string().min(1).max(20).safeParse(req.query.reference)
  const token = z.string().min(40).max(128).safeParse(req.query.token)
  if (!reference.success || !token.success) return cleanError(res, 404, 'This tracking link is invalid or expired.', 'TOKEN_INVALID')
  const lead = db.prepare("SELECT * FROM leads WHERE ref=? AND tracking_token_hash=? AND tracking_expires_at > datetime('now')")
    .get(reference.data, pepperHash(token.data))
  if (!lead) return cleanError(res, 404, 'This tracking link is invalid or expired.', 'TOKEN_INVALID')
  res.json({ ref: lead.ref, status: lead.status, submittedAt: lead.created_at, updatedAt: lead.updated_at })
})

app.get('/api/v1/booking/options', (_req, res) => {
  const rows = db.prepare('SELECT * FROM meeting_types WHERE active=1 ORDER BY name').all()
  const minNoticeSetting = db.prepare("SELECT value FROM settings WHERE key='min_notice_hours'").get()
  const maxDaysSetting = db.prepare("SELECT value FROM settings WHERE key='max_days_ahead'").get()
  res.json({
    timezone,
    minNoticeHours: Number(minNoticeSetting?.value || 24),
    maxDaysAhead: Number(maxDaysSetting?.value || 60),
    meetingTypes: rows.map((row) => ({ id: row.id, name: row.name, durationMin: row.duration_min, description: row.description })),
  })
})

const slotsSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  meetingTypeId: z.string().min(1).max(36),
  timezone: z.string().min(1).max(64),
}).strict()

function dateTimeInZone(date, time, timeZone) {
  if (!isValidTimeZone(timeZone)) return null
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(time)
  if (!match || !timeMatch) return null
  const [, year, month, day] = match
  const [, hour, minute] = timeMatch
  const target = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute))
  let candidate = target
  for (let i = 0; i < 4; i += 1) {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(candidate))
    const values = Object.fromEntries(parts.map((part) => [part.type, Number(part.value)]))
    const shown = Date.UTC(values.year, values.month - 1, values.day, values.hour, values.minute)
    candidate += target - shown
  }
  return new Date(candidate)
}

function isValidTimeZone(timeZone) {
  try { new Intl.DateTimeFormat('en-US', { timeZone }).format(); return true } catch { return false }
}

app.post('/api/v1/booking/slots', (req, res) => {
  const parsed = slotsSchema.safeParse(req.body)
  if (!parsed.success) return cleanError(res, 400, 'Choose a valid date, meeting type, and timezone.')
  if (parsed.data.timezone !== timezone) return cleanError(res, 400, 'The selected timezone is not available for bookings.')
  const meeting = db.prepare('SELECT * FROM meeting_types WHERE id=? AND active=1').get(parsed.data.meetingTypeId)
  if (!meeting) return cleanError(res, 404, 'Meeting type not found.')
  const minNoticeSetting = db.prepare("SELECT value FROM settings WHERE key='min_notice_hours'").get()
  const maxDaysSetting = db.prepare("SELECT value FROM settings WHERE key='max_days_ahead'").get()
  const minNoticeMs = Number(minNoticeSetting?.value || 24) * 3600000
  const maxDaysAhead = Number(maxDaysSetting?.value || 60)
  const today = new Date()
  const latest = new Date(today)
  latest.setUTCDate(latest.getUTCDate() + maxDaysAhead)
  if (parsed.data.date < today.toISOString().slice(0, 10) || parsed.data.date > latest.toISOString().slice(0, 10)) {
    return res.json({ slots: [] })
  }
  const blockedDate = db.prepare('SELECT 1 FROM blocked_dates WHERE date=?').get(parsed.data.date)
  if (blockedDate) return res.json({ slots: [] })
  const weekday = new Date(`${parsed.data.date}T00:00:00Z`).getUTCDay()
  const rules = db.prepare('SELECT * FROM availability_rules WHERE weekday=?').all(weekday)
  const exceptions = db.prepare('SELECT * FROM availability_exceptions WHERE date=?').all(parsed.data.date)
  const slots = new Map()
  for (const rule of rules) {
    const meetingIds = jsonArray(rule.meeting_type_ids)
    if (meetingIds.length > 0 && !meetingIds.includes(parsed.data.meetingTypeId)) continue
    const start = dateTimeInZone(parsed.data.date, rule.start_time, timezone)
    const end = dateTimeInZone(parsed.data.date, rule.end_time, timezone)
    if (!start || !end) continue
    const step = (meeting.duration_min + rule.buffer_min) * 60000
    for (let cursor = start.getTime(); cursor + meeting.duration_min * 60000 <= end.getTime(); cursor += step) {
      const slotStart = cursor
      const slotEnd = cursor + meeting.duration_min * 60000
      if (slotStart <= Date.now() + minNoticeMs) continue
      const blocked = exceptions.some((item) => item.type === 'blocked'
        && item.start_time && item.end_time
        && slotStart < dateTimeInZone(parsed.data.date, item.end_time, timezone).getTime()
        && slotEnd > dateTimeInZone(parsed.data.date, item.start_time, timezone).getTime())
      const busy = db.prepare("SELECT 1 FROM bookings WHERE status IN ('pending','confirmed','rescheduled') AND starts_at < ? AND ends_at > ? LIMIT 1")
        .get(new Date(slotEnd).toISOString(), new Date(slotStart).toISOString())
      if (!blocked && !busy) slots.set(new Date(slotStart).toISOString(), { startsAt: new Date(slotStart).toISOString(), endsAt: new Date(slotEnd).toISOString() })
    }
  }
  res.json({ slots: [...slots.values()].sort((a, b) => a.startsAt.localeCompare(b.startsAt)) })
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
}).strict()

function escapeIcs(value = '') {
  return String(value).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;')
}
function icsDate(value) { return new Date(value).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '') }
function buildIcs(booking, meetingName, cancelled = false) {
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Ismail Software House//Consultation//EN','CALSCALE:GREGORIAN',`METHOD:${cancelled ? 'CANCEL' : 'PUBLISH'}`,'BEGIN:VEVENT',
    `UID:${escapeIcs(`${booking.id}@localhost`)}`,`DTSTAMP:${icsDate(new Date())}`,`DTSTART:${icsDate(booking.starts_at)}`,`DTEND:${icsDate(booking.ends_at)}`,
    `STATUS:${cancelled ? 'CANCELLED' : 'CONFIRMED'}`,`SUMMARY:${escapeIcs(`Ismail Software House consultation — ${meetingName}`)}`,'DESCRIPTION:Consultation with Ismail Software House',
    `LOCATION:${escapeIcs(booking.meeting_url)}`,`URL:${escapeIcs(booking.meeting_url)}`,'END:VEVENT','END:VCALENDAR',''].join('\r\n')
}

app.post('/api/v1/booking', async (req, res) => {
  const parsed = bookingSchema.safeParse(req.body)
  if (!parsed.success) return cleanError(res, 400, 'Please check the booking details and try again.')
  if (parsed.data.website) return res.status(202).json({ accepted: true })
  if (parsed.data.timezone !== timezone) return cleanError(res, 400, 'The selected timezone is not available for bookings.')
  const email = parsed.data.email.trim().toLowerCase()
  const meeting = db.prepare('SELECT * FROM meeting_types WHERE id=? AND active=1').get(parsed.data.meetingTypeId)
  if (!meeting) return cleanError(res, 404, 'Meeting type not found.')
  const startsAt = new Date(parsed.data.startsAt)
  const endsAt = new Date(startsAt.getTime() + meeting.duration_min * 60000)
  const minNoticeSetting = db.prepare("SELECT value FROM settings WHERE key='min_notice_hours'").get()
  const maxDaysSetting = db.prepare("SELECT value FROM settings WHERE key='max_days_ahead'").get()
  const minNoticeMs = Number(minNoticeSetting?.value || 24) * 3600000
  const maxDate = new Date()
  maxDate.setUTCDate(maxDate.getUTCDate() + Number(maxDaysSetting?.value || 60))
  if (!Number.isFinite(startsAt.getTime()) || startsAt.getTime() <= Date.now() + minNoticeMs) return cleanError(res, 409, 'That time is no longer available.')
  if (startsAt > maxDate) return cleanError(res, 409, 'That date is outside the booking window.')
  if (db.prepare('SELECT 1 FROM blocked_dates WHERE date=?').get(parsed.data.date)) return cleanError(res, 409, 'That date is unavailable.')
  const alreadyBooked = db.prepare("SELECT 1 FROM bookings WHERE status IN ('pending','confirmed','rescheduled') AND starts_at < ? AND ends_at > ? LIMIT 1").get(endsAt.toISOString(), startsAt.toISOString())
  if (alreadyBooked) return cleanError(res, 409, 'That time was just booked. Please choose another slot.')
  const duplicateSlot = db.prepare("SELECT 1 FROM bookings WHERE starts_at=? LIMIT 1").get(startsAt.toISOString())
  if (duplicateSlot) return cleanError(res, 409, 'That time was just booked. Please choose another slot.')
  const ref = uniqueRef('bookings', 'B')
  const leadRef = uniqueRef('leads', 'L')
  const manageToken = crypto.randomBytes(32).toString('base64url')
  const requestHash = sha256(`${req.ip}|${email}`)
  const roomToken = crypto.randomBytes(20).toString('hex')
  const meetingUrl = `https://meet.jit.si/ish-consult-${roomToken}`
  db.exec('BEGIN')
  try {
    const leadId = crypto.randomUUID()
    db.prepare(`
      INSERT INTO leads(id,ref,name,email,phone,company,source,service,message,status,request_hash)
      VALUES(?,?,?,?,?,?,?,?,?,?,?)
    `).run(leadId, leadRef, parsed.data.name, email, parsed.data.phone, parsed.data.company, 'booking', parsed.data.service, parsed.data.projectBrief, 'Meeting booked', requestHash)
    const bookingId = crypto.randomUUID()
    db.prepare(`
      INSERT INTO bookings(id,ref,lead_id,meeting_type_id,starts_at,ends_at,timezone,name,email,topic,meeting_url,status,manage_token_hash,manage_expires_at,request_hash,buffer_min)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    `).run(bookingId, ref, leadId, meeting.id, startsAt.toISOString(), endsAt.toISOString(), timezone, parsed.data.name, email, `${parsed.data.service}\n\n${parsed.data.projectBrief}`, meetingUrl, 'confirmed', pepperHash(manageToken), new Date(endsAt.getTime() + 90 * 86400000).toISOString(), requestHash, 15)
    db.exec('COMMIT')
    const booking = db.prepare('SELECT * FROM bookings WHERE id=?').get(bookingId)
    const manageUrl = `${siteUrl}/booking/confirmed?reference=${encodeURIComponent(ref)}&token=${encodeURIComponent(manageToken)}`
    enqueueEmail(email, 'booking_confirmation', {
      subject: `Consultation confirmed (${ref})`,
      text: `Your consultation is confirmed.\nReference: ${ref}\nMeeting: ${meetingUrl}\nManage: ${manageUrl}`,
      ics: buildIcs(booking, meeting.name),
    })
    if (process.env.ADMIN_NOTIFY_EMAIL) {
      enqueueEmail(process.env.ADMIN_NOTIFY_EMAIL, 'owner_booking_alert', {
        subject: `New consultation booking · ${ref}`,
        text: `Reference: ${ref}\nName: ${parsed.data.name}\nEmail: ${email}\nProject brief: ${parsed.data.projectBrief}`,
      })
    }
    processEmailOutbox()
    res.status(201).json({
      ref, status: 'confirmed', meetingType: meeting.name, startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(),
      timezone, name: parsed.data.name, email, topic: `${parsed.data.service}\n\n${parsed.data.projectBrief}`,
      meetingUrl, manageToken, ics: buildIcs(booking, meeting.name), emailSent: false,
    })
  } catch {
    db.exec('ROLLBACK')
    return cleanError(res, 409, 'That time was just booked. Please choose another slot.')
  }
})

const manageSchema = z.object({ token: z.string().min(40).max(128) })
app.get('/api/v1/booking/manage/:token', (req, res) => {
  const parsed = manageSchema.safeParse({ token: req.params.token })
  if (!parsed.success) return cleanError(res, 404, 'This booking link is invalid.')
  const booking = db.prepare("SELECT b.*,m.name AS meeting_name FROM bookings b JOIN meeting_types m ON m.id=b.meeting_type_id WHERE b.manage_token_hash=? AND b.manage_expires_at>?").get(pepperHash(parsed.data.token), new Date().toISOString())
  if (!booking) return cleanError(res, 404, 'This booking link is invalid.')
  res.json({ ref: booking.ref, status: booking.status, meetingType: booking.meeting_name, startsAt: booking.starts_at, endsAt: booking.ends_at, timezone: booking.timezone, name: booking.name, email: booking.email, topic: booking.topic, meetingUrl: booking.meeting_url, manageToken: parsed.data.token, ics: buildIcs(booking, booking.meeting_name, booking.status === 'cancelled') })
})

app.get('/api/v1/booking/manage', (req, res) => {
  const reference = z.string().min(1).max(20).safeParse(req.query.reference)
  const token = z.string().min(40).max(128).safeParse(req.query.token)
  if (!reference.success || !token.success) return cleanError(res, 404, 'This booking link is invalid.', 'TOKEN_INVALID')
  const booking = db.prepare("SELECT b.*,m.name AS meeting_name FROM bookings b JOIN meeting_types m ON m.id=b.meeting_type_id WHERE b.ref=? AND b.manage_token_hash=? AND b.manage_expires_at>?")
    .get(reference.data, pepperHash(token.data), new Date().toISOString())
  if (!booking) return cleanError(res, 404, 'This booking link is invalid.', 'TOKEN_INVALID')
  res.json({ ref: booking.ref, status: booking.status, meetingType: booking.meeting_name, startsAt: booking.starts_at, endsAt: booking.ends_at, timezone: booking.timezone, name: booking.name, email: booking.email, topic: booking.topic, meetingUrl: booking.meeting_url, manageToken: token.data, ics: buildIcs(booking, booking.meeting_name, booking.status === 'cancelled') })
})

app.get('/api/v1/booking/ics', (req, res) => {
  const reference = z.string().min(1).max(20).safeParse(req.query.reference)
  const token = z.string().min(40).max(128).safeParse(req.query.token)
  if (!reference.success || !token.success) return cleanError(res, 404, 'This booking link is invalid.', 'TOKEN_INVALID')
  const booking = db.prepare("SELECT b.*,m.name AS meeting_name FROM bookings b JOIN meeting_types m ON m.id=b.meeting_type_id WHERE b.ref=? AND b.manage_token_hash=? AND b.manage_expires_at>?")
    .get(reference.data, pepperHash(token.data), new Date().toISOString())
  if (!booking) return cleanError(res, 404, 'This booking link is invalid.', 'TOKEN_INVALID')
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename="${booking.ref}.ics"`)
  res.send(buildIcs(booking, booking.meeting_name, booking.status === 'cancelled'))
})

app.post('/api/v1/booking/cancel', async (req, res) => {
  const parsed = z.object({
    reference: z.string().min(1).max(20).optional(),
    token: z.string().min(40).max(128),
  }).safeParse(req.body)
  if (!parsed.success) return cleanError(res, 404, 'This booking link is invalid.')
  const booking = parsed.data.reference
    ? db.prepare("SELECT b.*,m.name AS meeting_name FROM bookings b JOIN meeting_types m ON m.id=b.meeting_type_id WHERE b.ref=? AND b.manage_token_hash=? AND b.manage_expires_at>?")
      .get(parsed.data.reference, pepperHash(parsed.data.token), new Date().toISOString())
    : db.prepare("SELECT b.*,m.name AS meeting_name FROM bookings b JOIN meeting_types m ON m.id=b.meeting_type_id WHERE b.manage_token_hash=? AND b.manage_expires_at>?")
      .get(pepperHash(parsed.data.token), new Date().toISOString())
  if (!booking) return cleanError(res, 404, 'This booking link is invalid.')
  if (new Date(booking.starts_at).getTime() <= Date.now()) return cleanError(res, 409, 'A meeting that has already started cannot be cancelled online.')
  db.prepare("UPDATE bookings SET status='cancelled',updated_at=CURRENT_TIMESTAMP WHERE id=?").run(booking.id)
  enqueueEmail(booking.email, 'booking_cancellation', {
    subject: `Consultation cancelled (${booking.ref})`,
    text: `Your consultation ${booking.ref} has been cancelled.`,
    ics: buildIcs(booking, booking.meeting_name, true),
  })
  if (process.env.ADMIN_NOTIFY_EMAIL) {
    enqueueEmail(process.env.ADMIN_NOTIFY_EMAIL, 'owner_booking_cancellation', {
      subject: `Consultation cancelled · ${booking.ref}`,
      text: `Consultation ${booking.ref} was cancelled.`,
    })
  }
  processEmailOutbox()
  res.json({ ref: booking.ref, status: 'cancelled', notificationSent: false })
})

const adminLoginSchema = z.object({
  email: z.email(),
  password: z.string().min(8).max(128),
}).strict()

function audit(actor, action, entity, entityId, meta = {}) {
  db.prepare(`
    INSERT INTO audit_log(id,actor,action,entity,entity_id,meta)
    VALUES(?,?,?,?,?,?)
  `).run(crypto.randomUUID(), actor, action, entity, entityId || null, JSON.stringify(meta))
}

function adminAuth(req, res, next) {
  const authorization = req.headers.authorization
  if (!authorization?.startsWith('Bearer ')) return cleanError(res, 401, 'Authentication required.', 'UNAUTHORIZED')
  const token = authorization.slice(7)
  const session = db.prepare("SELECT * FROM admin_sessions WHERE token_hash=? AND expires_at>?")
    .get(pepperHash(token), new Date().toISOString())
  if (!session) return cleanError(res, 401, 'Authentication required.', 'UNAUTHORIZED')
  req.admin = { id: session.id }
  next()
}

app.post('/api/v1/admin/login', async (req, res) => {
  const parsed = adminLoginSchema.safeParse(req.body)
  if (!parsed.success) return cleanError(res, 400, 'Enter a valid email and password.', 'VALIDATION_FAILED')
  if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD_HASH) {
    return res.status(503).json({ error: { code: 'INTERNAL', message: 'Admin login is not configured.', requestId: res.getHeader('X-Request-Id') } })
  }
  if (parsed.data.email.trim().toLowerCase() !== process.env.ADMIN_EMAIL.trim().toLowerCase()) {
    return cleanError(res, 401, 'Invalid email or password.', 'UNAUTHORIZED')
  }
  let valid = false
  try {
    valid = await argon2.verify(process.env.ADMIN_PASSWORD_HASH, parsed.data.password)
  } catch {
    valid = false
  }
  if (!valid) return cleanError(res, 401, 'Invalid email or password.', 'UNAUTHORIZED')
  const token = crypto.randomBytes(32).toString('base64url')
  db.prepare(`
    INSERT INTO admin_sessions(id,token_hash,expires_at,ip_hash)
    VALUES(?,?,?,?)
  `).run(crypto.randomUUID(), pepperHash(token), new Date(Date.now() + 8 * 3600000).toISOString(), sha256(req.ip || 'unknown'))
  audit(process.env.ADMIN_EMAIL, 'login', 'admin', null, {})
  res.json({ token, expiresAt: new Date(Date.now() + 8 * 3600000).toISOString(), email: process.env.ADMIN_EMAIL })
})

app.post('/api/v1/admin/logout', adminAuth, (req, res) => {
  const authorization = req.headers.authorization || ''
  db.prepare('DELETE FROM admin_sessions WHERE token_hash=?').run(pepperHash(authorization.slice(7)))
  audit(process.env.ADMIN_EMAIL || 'admin', 'logout', 'admin', null, {})
  res.json({ ok: true })
})

app.get('/api/v1/admin/me', adminAuth, (_req, res) => {
  res.json({ email: process.env.ADMIN_EMAIL || '' })
})

app.get('/api/v1/admin/stats', adminAuth, (_req, res) => {
  const newInquiries = db.prepare("SELECT count(*) AS count FROM leads WHERE status='New'").get().count
  const upcomingBookings = db.prepare("SELECT count(*) AS count FROM bookings WHERE status='confirmed' AND starts_at > CURRENT_TIMESTAMP").get().count
  const failedEmails = db.prepare("SELECT count(*) AS count FROM email_outbox WHERE status='failed'").get().count
  res.json({ newInquiries, upcomingBookings, failedEmails })
})

app.get('/api/v1/admin/contact-requests', adminAuth, (_req, res) => {
  const rows = db.prepare('SELECT id,ref,name,email,phone,company,source,service,message,status,created_at,updated_at FROM leads ORDER BY created_at DESC LIMIT 500').all()
  res.json(rows)
})

app.patch('/api/v1/admin/contact-requests/:id', adminAuth, (req, res) => {
  const schema = z.object({ status: z.enum(['New', 'Contacted', 'Closed']) })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) return cleanError(res, 400, 'Invalid status.', 'VALIDATION_FAILED')
  const result = db.prepare("UPDATE leads SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").run(parsed.data.status, req.params.id)
  if (!result.changes) return cleanError(res, 404, 'Inquiry not found.', 'NOT_FOUND')
  audit(process.env.ADMIN_EMAIL || 'admin', 'update', 'contact_request', req.params.id, parsed.data)
  res.json({ ok: true })
})

app.get('/api/v1/admin/bookings', adminAuth, (_req, res) => {
  const rows = db.prepare('SELECT id,ref,name,email,meeting_type_id,starts_at,ends_at,status,meeting_url,topic,created_at FROM bookings ORDER BY starts_at DESC LIMIT 500').all()
  res.json(rows)
})

app.patch('/api/v1/admin/bookings/:id', adminAuth, (req, res) => {
  const schema = z.object({ status: z.enum(['confirmed', 'cancelled', 'completed', 'no_show']) })
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) return cleanError(res, 400, 'Invalid booking status.', 'VALIDATION_FAILED')
  const result = db.prepare("UPDATE bookings SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").run(parsed.data.status, req.params.id)
  if (!result.changes) return cleanError(res, 404, 'Booking not found.', 'NOT_FOUND')
  audit(process.env.ADMIN_EMAIL || 'admin', 'update', 'booking', req.params.id, parsed.data)
  res.json({ ok: true })
})

app.get('/api/v1/admin/email-outbox', adminAuth, (_req, res) => {
  const rows = db.prepare('SELECT id,recipient,template,status,attempts,next_attempt_at,last_error,created_at,sent_at FROM email_outbox ORDER BY created_at DESC LIMIT 500').all()
  res.json(rows)
})

app.use((error, req, res, _next) => {
  if (error?.message === 'Origin not allowed') {
    return cleanError(res, 403, 'Origin not allowed.', 'FORBIDDEN')
  }
  return cleanError(res, 500, 'The server could not complete your request.', 'INTERNAL')
})

app.use((req, res) => cleanError(res, 404, 'API route not found.', 'NOT_FOUND'))

const port = Number(process.env.PORT || 3001)
app.listen(port, () => console.log(`SQLite API listening on port ${port}`))

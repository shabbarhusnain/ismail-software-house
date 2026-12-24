import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import http from 'node:http'
import test from 'node:test'
import * as argon2 from '@node-rs/argon2'
import { loadServerConfig } from '../config.js'
import { createApp } from '../createApp.js'
import { runMigrations } from '../db/migrations.js'
import { createPostgresDb } from '../db/postgres.js'
import { seedDatabase } from '../db/seed.js'
import { createSqliteDb } from '../db/sqlite.js'
import { silentLogger } from '../logger.js'
import { addDays, localDateString, weekdayForDate } from '../time.js'

const ADMIN_EMAIL = 'owner@test.invalid'
const ADMIN_PASSWORD = 'very-secure-test-password-123'

function nextWeekday(minDaysAhead = 2) {
  let candidate = addDays(localDateString('Asia/Karachi'), minDaysAhead)
  for (let i = 0; i < 10; i += 1) {
    const day = weekdayForDate(candidate)
    if (day >= 1 && day <= 5) return candidate
    candidate = addDays(candidate, 1)
  }
  return candidate
}

// In-process dispatcher so full Express integration tests run even in restricted sandboxes
function invokeApp(app, path, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? null : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body), 'utf8')
    const socket = new EventEmitter()
    socket.remoteAddress = '127.0.0.1'
    socket.encrypted = false
    socket.writable = true
    socket.readable = true
    socket.destroy = () => {}
    socket.cork = () => {}
    socket.uncork = () => {}
    socket.write = () => true
    socket.end = () => {}
    socket._writableState = { corked: 0, writing: false, finished: false, destroyed: false, length: 0 }

    const req = new http.IncomingMessage(socket)
    req.method = method
    req.url = path
    req.originalUrl = path
    req.httpVersion = '1.1'
    req.httpVersionMajor = 1
    req.httpVersionMinor = 1
    for (const [k, v] of Object.entries(headers)) req.headers[k.toLowerCase()] = String(v)
    if (payload) {
      if (!req.headers['content-length']) req.headers['content-length'] = String(payload.length)
      if (!req.headers['content-type']) req.headers['content-type'] = 'application/json'
      req.push(payload)
    }
    req.push(null)

    const chunks = []
    const res = new http.ServerResponse(req)
    res.assignSocket(socket)
    const origWrite = res.write.bind(res)
    const origEnd = res.end.bind(res)
    let resolved = false
    res.write = (chunk, encoding, cb) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), typeof encoding === 'string' ? encoding : 'utf8'))
      return origWrite(chunk, encoding, cb)
    }
    res.end = (chunk, encoding, cb) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), typeof encoding === 'string' ? encoding : 'utf8'))
      const headerMap = res.getHeaders()
      const status = res.statusCode
      const bodyText = Buffer.concat(chunks).toString('utf8')
      origEnd(undefined, undefined, cb)
      if (!resolved) {
        resolved = true
        resolve({
          status,
          headers: {
            get: (name) => {
              const val = headerMap[String(name).toLowerCase()]
              return val === undefined ? null : String(val)
            },
          },
          text: async () => bodyText,
          json: async () => JSON.parse(bodyText),
        })
      }
      return res
    }

    try {
      app.handle(req, res, (err) => {
        if (err) reject(err)
      })
    } catch (err) {
      reject(err)
    }
  })
}

async function createTestServer({ failEmail = false } = {}) {
  const passwordHash = await argon2.hash(ADMIN_PASSWORD)
  const testPgUrl = process.env.TEST_DATABASE_URL || ''
  const config = loadServerConfig({
    NODE_ENV: 'test',
    DATABASE_URL: testPgUrl,
    PGSSL: process.env.PGSSL || 'disable',
    SQLITE_PATH: ':memory:',
    PUBLIC_SITE_URL: 'https://test-site.invalid',
    CORS_ORIGINS: 'https://test-site.invalid',
    TOKEN_PEPPER: 'test-token-pepper-with-at-least-32-characters',
    OWNER_NOTIFY_EMAIL: 'notify@test.invalid',
    ADMIN_EMAIL,
    ADMIN_PASSWORD_HASH: passwordHash,
    TIMEZONE: 'Asia/Karachi',
  })

  const db = testPgUrl ? createPostgresDb(config) : createSqliteDb(':memory:')
  await runMigrations(db)
  await seedDatabase(db, { onlyIfEmpty: true })

  const sentEmails = []
  const emailProvider = {
    name: 'mock',
    async send(msg) {
      if (failEmail) throw new Error('Simulated provider outage')
      sentEmails.push(msg)
      return { id: `mock-${sentEmails.length}` }
    },
  }

  const { app, outbox } = createApp({ db, config, emailProvider, logger: silentLogger })

  return {
    req: (path, opts) => invokeApp(app, path, opts),
    db,
    outbox,
    sentEmails,
    async close() {
      await outbox.flush()
      await db.close()
    },
  }
}

test('health, ready, security headers, CORS, and public content ETag work', async () => {
  const ctx = await createTestServer()
  try {
    const health = await ctx.req('/health')
    assert.equal(health.status, 200)
    assert.ok(health.headers.get('x-request-id'))
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff')
    assert.match(health.headers.get('content-security-policy') || '', /default-src 'none'/)
    assert.equal(health.headers.get('x-powered-by'), null)

    const ready = await ctx.req('/ready')
    assert.equal(ready.status, 200)
    const readyBody = await ready.json()
    assert.equal(readyBody.status, 'ready')

    const blockedCors = await ctx.req('/api/v1/services', {
      headers: { Origin: 'https://evil.example' },
    })
    assert.equal(blockedCors.status, 403)
    const corsError = await blockedCors.json()
    assert.equal(corsError.error.code, 'FORBIDDEN')

    const services = await ctx.req('/api/v1/services', {
      headers: { Origin: 'https://test-site.invalid' },
    })
    assert.equal(services.status, 200)
    assert.equal(services.headers.get('access-control-allow-origin'), 'https://test-site.invalid')
    assert.match(services.headers.get('cache-control') || '', /max-age=60/)
    const etag = services.headers.get('etag')
    assert.ok(etag)
    const list = await services.json()
    assert.ok(list.length >= 1)

    const notModified = await ctx.req('/api/v1/services', {
      headers: { 'If-None-Match': etag },
    })
    assert.equal(notModified.status, 304)

    const detail = await ctx.req(`/api/v1/services/${list[0].slug}`)
    assert.equal(detail.status, 200)

    const testimonials = await ctx.req('/api/v1/testimonials')
    assert.deepEqual(await testimonials.json(), [])
  } finally {
    await ctx.close()
  }
})

test('contact submission, honeypot silence, fast-fill bot silence, and tracking work', async () => {
  const ctx = await createTestServer()
  try {
    const bot = await ctx.req('/api/v1/contact', {
      method: 'POST',
      body: {
        name: 'Bot',
        email: 'bot@example.com',
        message: 'Spam message that should be ignored silently.',
        website: 'http://spam.invalid',
        consent: true,
      },
    })
    assert.equal(bot.status, 202)
    assert.equal(Number((await ctx.db.get('SELECT COUNT(*) AS count FROM leads')).count), 0)

    const fast = await ctx.req('/api/v1/contact', {
      method: 'POST',
      body: {
        name: 'Fast Bot',
        email: 'fast@example.com',
        message: 'Submitted too fast to be human.',
        consent: true,
        formStartedAt: Date.now() - 100,
      },
    })
    assert.equal(fast.status, 202)
    assert.equal(Number((await ctx.db.get('SELECT COUNT(*) AS count FROM leads')).count), 0)

    const created = await ctx.req('/api/v1/contact', {
      method: 'POST',
      body: {
        name: 'Ayesha Khan',
        email: 'ayesha@example.com',
        message: 'I need a clean website for my clinic in Chiniot.',
        consent: true,
        formStartedAt: Date.now() - 10_000,
      },
    })
    assert.equal(created.status, 201)
    const receipt = await created.json()
    assert.match(receipt.ref, /^ISH-/)
    assert.ok(receipt.trackingToken)

    const track = await ctx.req(
      `/api/v1/contact/track?reference=${encodeURIComponent(receipt.ref)}&token=${encodeURIComponent(receipt.trackingToken)}`,
    )
    assert.equal(track.status, 200)
    const trackBody = await track.json()
    assert.equal(trackBody.ref, receipt.ref)
    assert.equal(trackBody.status, 'new')
    assert.equal(trackBody.email, undefined)
    assert.equal(trackBody.name, undefined)

    const tampered = await ctx.req(
      `/api/v1/contact/track?reference=${encodeURIComponent(receipt.ref)}&token=${'x'.repeat(48)}`,
    )
    assert.equal(tampered.status, 404)
    assert.equal((await tampered.json()).error.code, 'TOKEN_INVALID')

    await ctx.outbox.processPending()
    assert.ok(ctx.sentEmails.length >= 1)
  } finally {
    await ctx.close()
  }
})

test('email outbox retries on failure without breaking booking or contact creation', async () => {
  const ctx = await createTestServer({ failEmail: true })
  try {
    const created = await ctx.req('/api/v1/contact', {
      method: 'POST',
      body: {
        name: 'Retry Test',
        email: 'retry@example.com',
        message: 'Testing email outbox resilience when provider fails.',
        consent: true,
      },
    })
    assert.equal(created.status, 201)
    await ctx.outbox.processPending()
    const row = await ctx.db.get('SELECT status, attempts, last_error FROM email_outbox LIMIT 1')
    assert.equal(row.status, 'pending')
    assert.ok(Number(row.attempts) >= 1)
    assert.ok(row.last_error)
  } finally {
    await ctx.close()
  }
})

test('booking enforces 20-way concurrency, manage, ICS, and cancel frees slot', async () => {
  const ctx = await createTestServer()
  try {
    const date = nextWeekday(3)
    const slotsRes = await ctx.req(`/api/v1/booking/slots?date=${date}&meetingType=consultation-30&timezone=Asia/Karachi`)
    assert.equal(slotsRes.status, 200)
    const { slots } = await slotsRes.json()
    assert.ok(slots.length > 0)
    const chosenSlot = slots[0].startsAt

    const payload = (index) => ({
      meetingTypeId: 'consultation-30',
      date,
      startsAt: chosenSlot,
      timezone: 'Asia/Karachi',
      service: 'Web Development',
      projectBrief: `Concurrent booking test number ${index} for a business site.`,
      budgetRange: 'Not sure yet',
      name: `Client ${index}`,
      email: `client${index}@example.com`,
      consent: true,
    })

    const responses = await Promise.all(
      Array.from({ length: 20 }, (_, i) => ctx.req('/api/v1/booking', {
        method: 'POST',
        headers: { 'x-forwarded-for': `203.0.113.${i + 1}` },
        body: payload(i),
      })),
    )

    const successes = responses.filter((r) => r.status === 201)
    const conflicts = responses.filter((r) => r.status === 409)
    assert.equal(successes.length, 1, `Expected 1x201, got statuses: ${responses.map((r) => r.status).join(',')}`)
    assert.equal(conflicts.length, 19, `Expected 19x409, got statuses: ${responses.map((r) => r.status).join(',')}; sample=${await responses.find((r) => r.status !== 201)?.text()}`)

    const booking = await successes[0].json()
    assert.match(booking.meetingUrl, /^https:\/\/meet\.jit\.si\/ish-consult-/)

    const manageRes = await ctx.req(
      `/api/v1/booking/manage?reference=${encodeURIComponent(booking.ref)}&token=${encodeURIComponent(booking.manageToken)}`,
    )
    assert.equal(manageRes.status, 200)

    const icsRes = await ctx.req(
      `/api/v1/booking/ics?reference=${encodeURIComponent(booking.ref)}&token=${encodeURIComponent(booking.manageToken)}`,
    )
    assert.equal(icsRes.status, 200)
    assert.match(icsRes.headers.get('content-type') || '', /text\/calendar/)
    const icsText = await icsRes.text()
    assert.match(icsText, /BEGIN:VEVENT\r\n/)

    const cancel1 = await ctx.req('/api/v1/booking/cancel', {
      method: 'POST',
      body: { reference: booking.ref, token: booking.manageToken },
    })
    assert.equal(cancel1.status, 200)

    const cancel2 = await ctx.req('/api/v1/booking/cancel', {
      method: 'POST',
      body: { reference: booking.ref, token: booking.manageToken },
    })
    assert.equal(cancel2.status, 200)
    assert.equal((await cancel2.json()).alreadyCancelled, true)

    const slotsAfter = await (await ctx.req(`/api/v1/booking/slots?date=${date}&meetingType=consultation-30&timezone=Asia/Karachi`)).json()
    assert.ok(slotsAfter.slots.some((s) => s.startsAt === chosenSlot), 'Cancelled slot must be available again')
  } finally {
    await ctx.close()
  }
})

test('admin API rejects unauthenticated access, enforces testimonial guard, and exports CSV', async () => {
  const ctx = await createTestServer()
  try {
    const unauth = await ctx.req('/api/v1/admin/stats')
    assert.equal(unauth.status, 401)

    const badLogin = await ctx.req('/api/v1/admin/login', {
      method: 'POST',
      body: { email: ADMIN_EMAIL, password: 'wrong-password-123' },
    })
    assert.equal(badLogin.status, 401)

    const login = await ctx.req('/api/v1/admin/login', {
      method: 'POST',
      body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    })
    assert.equal(login.status, 200)
    const { token } = await login.json()
    const authHeaders = { Authorization: `Bearer ${token}` }

    const badTestimonial = await ctx.req('/api/v1/admin/testimonials', {
      method: 'POST',
      headers: authHeaders,
      body: {
        quote: 'Great work!',
        authorName: 'Ali',
        verified: false,
        consentToPublish: false,
        published: true,
      },
    })
    assert.equal(badTestimonial.status, 400)

    const csv = await ctx.req('/api/v1/admin/export/contact-requests.csv', {
      headers: authHeaders,
    })
    assert.equal(csv.status, 200)
    assert.match(csv.headers.get('content-type') || '', /text\/csv/)

    const logout = await ctx.req('/api/v1/admin/logout', {
      method: 'POST',
      headers: authHeaders,
    })
    assert.equal(logout.status, 200)

    const afterLogout = await ctx.req('/api/v1/admin/stats', {
      headers: authHeaders,
    })
    assert.equal(afterLogout.status, 401)
  } finally {
    await ctx.close()
  }
})

test('contact endpoint enforces per-IP rate limiting (5 per hour)', async () => {
  const ctx = await createTestServer()
  try {
    const statuses = []
    for (let i = 0; i < 7; i += 1) {
      const res = await ctx.req('/api/v1/contact', {
        method: 'POST',
        headers: { 'x-forwarded-for': '198.51.100.42' },
        body: {
          name: `Visitor ${i}`,
          email: `visitor${i}@example.com`,
          message: 'Checking rate limit protection on contact endpoint.',
          consent: true,
        },
      })
      statuses.push(res.status)
    }
    assert.equal(statuses.slice(0, 5).every((s) => s === 201), true)
    assert.equal(statuses[5], 429)
    assert.equal(statuses[6], 429)
  } finally {
    await ctx.close()
  }
})

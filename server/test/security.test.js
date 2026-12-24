import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { convertPlaceholders } from '../db/postgres.js'
import { renderEmailTemplate } from '../email/templates.js'
import {
  buildIcs,
  escapeHtml,
  escapeIcs,
  generateReference,
  generateToken,
  pepperHash,
  safeEqual,
  sanitizeCsvCell,
  stripHeaderChars,
} from '../security.js'
import { addDays, dateTimeInZone, formatInZone, localDateString } from '../time.js'
import { contactInputSchema } from '../validation.js'

test('source contains no Appwrite runtime dependency or public secret variable', () => {
  const sourceFiles = [
    'src/services/publicContent.ts',
    'src/services/leadIntake.ts',
    'src/config/env.ts',
  ].map((file) => fs.readFileSync(file, 'utf8')).join('\n')
  assert.doesNotMatch(sourceFiles, /Appwrite|appwrite|VITE_APPWRITE/)
  if (fs.existsSync('.env')) {
    const rootEnv = fs.readFileSync('.env', 'utf8')
    assert.doesNotMatch(rootEnv, /(API_KEY|SECRET|PASSWORD|TOKEN)\s*=/i)
  }
})

test('generateReference produces Crockford ISH-XXXXXX format', () => {
  for (let i = 0; i < 25; i += 1) {
    assert.match(generateReference(), /^ISH-[0-9A-HJKMNP-TV-Z]{6}$/)
  }
})

test('pepperHash and safeEqual verify tokens securely', () => {
  const token = generateToken(32)
  const h1 = pepperHash(token, 'pepper-a')
  const h2 = pepperHash(token, 'pepper-a')
  const h3 = pepperHash(token, 'pepper-b')
  assert.equal(safeEqual(h1, h2), true)
  assert.equal(safeEqual(h1, h3), false)
  assert.equal(safeEqual(h1, `${h1}x`), false)
})

test('sanitizeCsvCell prevents spreadsheet formula injection', () => {
  assert.equal(sanitizeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)")
  assert.equal(sanitizeCsvCell('+cmd'), "'+cmd")
  assert.equal(sanitizeCsvCell('hello, "world"'), '"hello, ""world"""')
})

test('escapeHtml and stripHeaderChars neutralize injection', () => {
  assert.equal(escapeHtml('<script>alert("x")</script>'), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;')
  assert.equal(stripHeaderChars('Hello\r\nBcc: evil@example.com'), 'Hello Bcc: evil@example.com')
})

test('buildIcs uses CRLF framing, UTC times, and escapes special characters', () => {
  const ics = buildIcs({
    id: 'abc-123',
    ref: 'ISH-7K3Q9X',
    starts_at: '2026-12-30T10:00:00.000Z',
    ends_at: '2026-12-30T10:30:00.000Z',
    meeting_url: 'https://meet.jit.si/ish-consult-testroom',
  }, 'Discovery; 30, min', 'https://ismail-software-house.pages.dev')

  assert.match(ics, /\r\n/)
  assert.match(ics, /BEGIN:VCALENDAR\r\n/)
  assert.match(ics, /UID:abc-123@ismail-software-house\.pages\.dev\r\n/)
  assert.match(ics, /DTSTART:20261230T100000Z\r\n/)
  assert.match(ics, /DTEND:20261230T103000Z\r\n/)
  assert.match(ics, /SUMMARY:Ismail Software House consultation — Discovery\\; 30\\, min\r\n/)
  assert.equal(escapeIcs('a,b;c\nd'), 'a\\,b\\;c\\nd')
})

test('email templates escape user-supplied HTML', () => {
  const rendered = renderEmailTemplate('owner_contact_alert', {
    ref: 'ISH-ABC123',
    name: '<img src=x onerror=alert(1)>',
    email: 'visitor@example.com',
    message: '<script>bad()</script>',
  }, 'https://example.com')

  assert.doesNotMatch(rendered.html, /<script>/)
  assert.doesNotMatch(rendered.html, /<img src=x/)
  assert.match(rendered.html, /&lt;script&gt;bad\(\)&lt;\/script&gt;/)
})

test('time helpers respect Asia/Karachi UTC+5 offset', () => {
  const utc = dateTimeInZone('2026-12-28', '09:00', 'Asia/Karachi')
  assert.ok(utc)
  assert.equal(utc.toISOString(), '2026-12-28T04:00:00.000Z')
  assert.equal(localDateString('Asia/Karachi', new Date('2026-12-28T20:00:00.000Z')), '2026-12-29')
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
  assert.match(formatInZone(utc.toISOString(), 'Asia/Karachi'), /Pakistan time/)
})

test('convertPlaceholders leaves quoted question marks untouched', () => {
  const sql = "SELECT * FROM items WHERE name = ? AND note = 'why?' AND status = ?"
  assert.equal(convertPlaceholders(sql), "SELECT * FROM items WHERE name = $1 AND note = 'why?' AND status = $2")
})

test('contactInputSchema rejects unknown keys and short messages', () => {
  const bad = contactInputSchema.safeParse({
    name: 'Test User',
    email: 'test@example.com',
    message: 'short',
    consent: true,
    injected: 'nope',
  })
  assert.equal(bad.success, false)
})

test('Cloudflare _headers and render.yaml exist with required security settings', () => {
  const headers = fs.readFileSync('public/_headers', 'utf8')
  assert.match(headers, /Content-Security-Policy:/)
  assert.match(headers, /Strict-Transport-Security:/)
  assert.match(headers, /X-Content-Type-Options: nosniff/)
  assert.match(headers, /frame-ancestors 'none'/)

  const render = fs.readFileSync('render.yaml', 'utf8')
  assert.match(render, /plan: free/)
  assert.match(render, /healthCheckPath: \/health/)
})

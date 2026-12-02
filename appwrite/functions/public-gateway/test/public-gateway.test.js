import assert from 'node:assert/strict'
import test from 'node:test'
import handler from '../src/main.js'
import { contactSchema } from '../src/lead-intake.js'
import { bookingSchema as consultationSchema, buildCalendar, lockDocumentIds } from '../src/booking.js'
import { dateTimeInZone, generateSlots } from '../src/shared.js'

test('contact requests accept only general contact fields', () => {
  const valid = contactSchema.safeParse({
    name: 'A User',
    email: 'person@example.com',
    message: 'I have a general question.',
    consent: true,
  })
  assert.equal(valid.success, true)
  const parsed = contactSchema.safeParse({
    name: 'A User',
    email: 'person@example.com',
    type: 'quote',
    message: 'I want a project quote.',
    consent: true,
  })
  assert.equal(parsed.success, true)
  if (parsed.success) assert.equal('type' in parsed.data, false)
})

test('booking validation requires a real slot, project brief, and consent', () => {
  const valid = {
    meetingTypeId: 'consultation-30',
    date: '2026-12-01',
    startsAt: '2026-12-01T04:00:00.000Z',
    timezone: 'Asia/Karachi',
    service: 'Web Development',
    projectBrief: 'We need a site for our organization.',
    name: 'A User',
    email: 'person@example.com',
    consent: true,
  }
  assert.equal(consultationSchema.safeParse(valid).success, true)
  assert.equal(consultationSchema.safeParse({ ...valid, consent: false }).success, false)
  assert.equal(consultationSchema.safeParse({ ...valid, projectBrief: 'Short' }).success, false)
})

test('availability uses meeting length, buffer, bookings, and blocked exceptions', () => {
  const slots = generateSlots({
    date: '2026-12-01',
    durationMin: 30,
    timeZone: 'Asia/Karachi',
    now: new Date('2026-11-30T00:00:00.000Z'),
    rules: [{ startTime: '09:00', endTime: '11:00', bufferMin: 15 }],
    bookings: [{ startsAt: '2026-12-01T04:45:00.000Z', endsAt: '2026-12-01T05:15:00.000Z', status: 'confirmed' }],
    blocked: [{ startTime: '10:30', endTime: '10:45', type: 'blocked' }],
  })
  assert.deepEqual(slots.map((slot) => slot.startsAt), ['2026-12-01T04:00:00.000Z'])
})

test('overlapping booking intervals share atomic lock IDs', () => {
  const first = lockDocumentIds('2026-12-01T04:00:00.000Z', '2026-12-01T04:30:00.000Z', 15)
  const second = lockDocumentIds('2026-12-01T04:15:00.000Z', '2026-12-01T04:45:00.000Z', 15)
  assert.ok(first.some((lockId) => second.includes(lockId)))
})

test('nonexistent local daylight-saving times are rejected', () => {
  assert.equal(dateTimeInZone('2026-03-08', '02:30', 'America/New_York'), null)
})

test('calendar output has valid CRLF framing and escapes user text', () => {
  process.env.SITE_URL = 'https://ish.example'
  const ics = buildCalendar({
    $id: 'booking-1',
    startsAt: '2026-12-01T04:00:00.000Z',
    endsAt: '2026-12-01T04:30:00.000Z',
    topic: 'A, brief\nwith details',
    meetingUrl: 'https://meet.jit.si/room',
  }, 'Discovery consultation')
  assert.match(ics, /BEGIN:VCALENDAR\r\n/)
  assert.match(ics, /DESCRIPTION:Consultation with Ismail Software House\r\n/)
  assert.doesNotMatch(ics, /A\\, brief/)
  assert.match(ics, /END:VCALENDAR\r\n$/)
  const cancellation = buildCalendar({
    $id: 'booking-1',
    startsAt: '2026-12-01T04:00:00.000Z',
    endsAt: '2026-12-01T04:30:00.000Z',
  }, 'Discovery consultation', { method: 'CANCEL', status: 'CANCELLED', sequence: 1 })
  assert.match(cancellation, /METHOD:CANCEL\r\n/)
  assert.match(cancellation, /STATUS:CANCELLED\r\n/)
})

test('honeypot submissions exit before persistence', async () => {
  let status
  let body
  const result = await handler({
    req: { method: 'POST', bodyJson: { action: 'booking.create', website: 'bot-filled' }, headers: {} },
    res: { json(value, code) { body = value; status = code; return { status, body } } },
    log() {},
    error() {},
  })

  test('gateway rejects non-POST requests', async () => {
    let status
    await handler({
      req: { method: 'GET', bodyJson: { action: 'booking.options' }, headers: {} },
      res: { json(_value, code) { status = code; return code } },
      log() {},
      error() {},
    })
    assert.equal(status, 405)
  })
  assert.equal(status, 202)
  assert.deepEqual(body, { accepted: true })
  assert.deepEqual(result, { status: 202, body: { accepted: true } })
})

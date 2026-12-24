import { z } from 'zod'
import { getPublicConfig } from '../config/env'
import { bookingSchema, contactSchema } from '../features/leads/leadSchema'
import type {
  BookingDetails,
  BookingSubmission,
  ContactReceipt,
  ContactSubmission,
  ContactTracking,
  MeetingSlot,
  MeetingType,
} from '../features/leads/leadSchema'

const config = getPublicConfig()
async function execute<T>(path: string, payload?: Record<string, unknown>, method: 'GET'|'POST'='POST'): Promise<T> {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 15000)
  const started = performance.now()
  let response: Response
  try {
    response = await fetch(`${config.apiUrl}${path.replace('/api/public/', '/api/v1/')}`, {
      method,
      headers: payload ? { 'content-type': 'application/json', accept: 'application/json' } : { accept: 'application/json' },
      body: payload ? JSON.stringify(payload) : undefined,
      signal: controller.signal,
    })
  } catch {
    throw new Error(performance.now() - started > 3000
      ? 'Waking up the server, one moment…'
      : 'We could not reach the server. Please try again.')
  } finally {
    window.clearTimeout(timeout)
  }
  const body = await response.json().catch(() => ({ error: 'The server returned an invalid response.' }))
  if (!response.ok) throw new Error(body.error || 'We could not complete your request.')
  return body as T
}

const contactReceiptSchema = z.object({
  ref: z.string().min(1),
  trackingToken: z.string().min(40).optional(),
  trackingUrl: z.url().optional(),
  emailSent: z.boolean().optional(),
})

const bookingDetailsSchema = z.object({
  ref: z.string().min(1),
  status: z.string().min(1),
  meetingType: z.string().min(1),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  timezone: z.string().min(1),
  name: z.string(),
  email: z.email(),
  topic: z.string(),
  meetingUrl: z.url(),
  manageToken: z.string().min(40),
  ics: z.string().min(1),
})

export async function submitContact(input: ContactSubmission): Promise<ContactReceipt> {
  const payload = contactSchema.parse(input)
  const result = await execute<unknown>('/api/public/contact', payload)
  const receipt = contactReceiptSchema.safeParse(result)
  if (!receipt.success) throw new Error('The server could not confirm your message. Please contact the team before submitting again.')
  return receipt.data
}

export async function getContactTracking(reference: string, token: string): Promise<ContactTracking> {
  if (token.length < 40 || token.length > 128 || reference.length < 1) throw new Error('This tracking link is invalid or expired.')
  const result = z.object({
    ref: z.string().min(1),
    status: z.string().min(1),
    submittedAt: z.iso.datetime({ offset: true }),
    updatedAt: z.iso.datetime({ offset: true }),
  }).parse(await execute<unknown>(`/api/public/contact/track?reference=${encodeURIComponent(reference)}&token=${encodeURIComponent(token)}`, undefined, 'GET'))
  return { ...result, service: '' }
}

export async function getMeetingTypes(): Promise<{ timezone: string; meetingTypes: MeetingType[] }> {
  const result = await execute<unknown>('/api/public/booking/options', undefined, 'GET')
  return z.object({
    timezone: z.string().min(1),
    meetingTypes: z.array(z.object({
      id: z.string().min(1),
      name: z.string().min(1),
      durationMin: z.number().int().positive(),
      description: z.string(),
    })),
  }).parse(result)
}

export async function getMeetingSlots(input: { date: string; meetingTypeId: string; timezone: string }): Promise<MeetingSlot[]> {
  const result = await execute<unknown>('/api/public/booking/slots', input)
  return z.object({
    slots: z.array(z.object({ startsAt: z.iso.datetime(), endsAt: z.iso.datetime() })),
  }).parse(result).slots
}

export async function createBooking(input: BookingSubmission): Promise<BookingDetails> {
  const payload = bookingSchema.parse(input)
  const result = bookingDetailsSchema.safeParse(await execute<unknown>('/api/public/booking', payload))
  if (!result.success) throw new Error('The server could not confirm the booking. Contact the team before trying again.')
  return result.data
}

export async function getBooking(reference: string, token: string): Promise<BookingDetails> {
  if (token.length < 40 || token.length > 128 || reference.length < 1) throw new Error('This booking link is invalid.')
  const result = bookingDetailsSchema.safeParse(await execute<unknown>(`/api/public/booking/manage?reference=${encodeURIComponent(reference)}&token=${encodeURIComponent(token)}`, undefined, 'GET'))
  if (!result.success) throw new Error('The server returned invalid booking details. Contact the team.')
  return result.data
}

export async function cancelBooking(reference: string, token: string): Promise<{ ref: string; status: string; notificationSent: boolean }> {
  const result = await execute<unknown>('/api/public/booking/cancel', { reference, token })
  return z.object({
    ref: z.string().min(1),
    status: z.literal('cancelled'),
    notificationSent: z.boolean(),
  }).parse(result)
}

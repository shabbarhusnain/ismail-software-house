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
import { apiFetch, extractApiError } from './publicContent'

const config = getPublicConfig()

export class ApiClientError extends Error {
  code?: string
  status: number
  fields?: Record<string, string>

  constructor(message: string, status = 0, code?: string, fields?: Record<string, string>) {
    super(message)
    this.status = status
    this.code = code
    this.fields = fields
  }
}

async function execute<T>(
  path: string,
  payload?: Record<string, unknown>,
  method: 'GET' | 'POST' = 'POST',
): Promise<T> {
  const started = performance.now()
  let response: Response
  try {
    response = await apiFetch(
      `${config.apiUrl}${path}`,
      {
        method,
        headers: payload ? { 'content-type': 'application/json' } : {},
        body: payload ? JSON.stringify(payload) : undefined,
      },
      { retries: method === 'GET' ? 2 : 0 },
    )
  } catch {
    throw new ApiClientError(
      performance.now() - started > 3000
        ? 'Waking up the server, one moment…'
        : 'We could not reach the server. Please check your connection and try again.',
    )
  }

  const body = await response.json().catch(() => null)
  if (!response.ok) {
    const errObj = body && typeof body === 'object' ? (body as { error?: { code?: string; message?: string; fields?: Record<string, string> } }).error : undefined
    throw new ApiClientError(
      extractApiError(body, 'We could not complete your request. Please try again.'),
      response.status,
      errObj?.code,
      errObj?.fields,
    )
  }
  return body as T
}

const contactReceiptSchema = z.object({
  ref: z.string().min(1),
  reference: z.string().optional(),
  trackingToken: z.string().min(40).optional(),
  trackingUrl: z.url().optional(),
  emailSent: z.boolean().optional(),
})

const bookingDetailsSchema = z.object({
  ref: z.string().min(1),
  reference: z.string().optional(),
  status: z.string().min(1),
  meetingType: z.string().min(1),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  formattedTime: z.string().optional(),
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
  const result = await execute<unknown>('/api/v1/contact', payload)
  const receipt = contactReceiptSchema.safeParse(result)
  if (!receipt.success) {
    throw new ApiClientError('We could not confirm your message. Please contact us before submitting again.')
  }
  return receipt.data
}

export async function getContactTracking(reference: string, token: string): Promise<ContactTracking> {
  if (token.trim().length < 40 || token.trim().length > 128 || reference.trim().length < 4) {
    throw new ApiClientError('This tracking link is invalid or expired.', 404, 'TOKEN_INVALID')
  }
  const result = z.object({
    ref: z.string().min(1),
    status: z.string().min(1),
    submittedAt: z.iso.datetime({ offset: true }),
    updatedAt: z.iso.datetime({ offset: true }),
  }).parse(
    await execute<unknown>(
      `/api/v1/contact/track?reference=${encodeURIComponent(reference.trim())}&token=${encodeURIComponent(token.trim())}`,
      undefined,
      'GET',
    ),
  )
  return { ...result, service: '' }
}

export async function getMeetingTypes(): Promise<{
  timezone: string
  minNoticeHours: number
  maxDaysAhead: number
  meetingTypes: MeetingType[]
}> {
  const result = await execute<unknown>('/api/v1/booking/options', undefined, 'GET')
  return z.object({
    timezone: z.string().min(1),
    minNoticeHours: z.number().nonnegative().optional().default(24),
    maxDaysAhead: z.number().positive().optional().default(60),
    meetingTypes: z.array(z.object({
      id: z.string().min(1),
      name: z.string().min(1),
      durationMin: z.number().int().positive(),
      bufferMin: z.number().int().nonnegative().optional(),
      description: z.string(),
    })),
  }).parse(result)
}

export async function getMeetingSlots(input: {
  date: string
  meetingTypeId: string
  timezone: string
}): Promise<MeetingSlot[]> {
  const params = new URLSearchParams({
    date: input.date,
    meetingType: input.meetingTypeId,
    timezone: input.timezone,
  })
  const result = await execute<unknown>(`/api/v1/booking/slots?${params.toString()}`, undefined, 'GET')
  return z.object({
    slots: z.array(z.object({
      startsAt: z.iso.datetime(),
      endsAt: z.iso.datetime(),
      label: z.string().optional(),
    })),
  }).parse(result).slots
}

export async function createBooking(input: BookingSubmission): Promise<BookingDetails> {
  const payload = bookingSchema.parse(input)
  const result = bookingDetailsSchema.safeParse(await execute<unknown>('/api/v1/booking', payload))
  if (!result.success) {
    throw new ApiClientError('We could not confirm your booking. Please contact us before trying again.')
  }
  return result.data
}

export async function getBooking(reference: string, token: string): Promise<BookingDetails> {
  if (token.trim().length < 40 || token.trim().length > 128 || reference.trim().length < 4) {
    throw new ApiClientError('This booking link is invalid or expired.', 404, 'TOKEN_INVALID')
  }
  const result = bookingDetailsSchema.safeParse(
    await execute<unknown>(
      `/api/v1/booking/manage?reference=${encodeURIComponent(reference.trim())}&token=${encodeURIComponent(token.trim())}`,
      undefined,
      'GET',
    ),
  )
  if (!result.success) {
    throw new ApiClientError('We could not load these booking details. Please contact us.')
  }
  return result.data
}

export async function cancelBooking(reference: string, token: string, reason = ''): Promise<{
  ref: string
  status: 'cancelled'
  alreadyCancelled?: boolean
  notificationSent: boolean
}> {
  const result = await execute<unknown>('/api/v1/booking/cancel', {
    reference: reference.trim(),
    token: token.trim(),
    reason,
  })
  return z.object({
    ref: z.string().min(1),
    status: z.literal('cancelled'),
    alreadyCancelled: z.boolean().optional(),
    notificationSent: z.boolean(),
  }).parse(result)
}

export function bookingIcsUrl(reference: string, token: string) {
  return `${config.apiUrl}/api/v1/booking/ics?reference=${encodeURIComponent(reference)}&token=${encodeURIComponent(token)}`
}

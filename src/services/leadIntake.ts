import { Client, ExecutionMethod, Functions } from 'appwrite'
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
const client = new Client()
  .setEndpoint(config.appwriteEndpoint)
  .setProject(config.appwriteProjectId)
const functions = new Functions(client)

function parseExecutionBody<T>(body: string): T {
  try {
    return JSON.parse(body) as T
  } catch {
    throw new Error('The server returned an invalid response. Please try again later.')
  }
}

async function execute<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  if (!config.publicFunctionId) throw new Error('The public gateway is not configured yet. Please contact the team directly.')

  const execution = await functions.createExecution({
    functionId: config.publicFunctionId,
    body: JSON.stringify({ ...payload, action }),
    async: false,
    xpath: '/',
    method: ExecutionMethod.POST,
    headers: { 'content-type': 'application/json' },
  })

  const result = parseExecutionBody<{ error?: string } & T>(execution.responseBody)
  if (execution.responseStatusCode < 200 || execution.responseStatusCode >= 300) {
    throw new Error(result.error || 'We could not complete your request. Please try again.')
  }
  return result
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
  const result = await execute<unknown>('lead-intake', payload)
  const receipt = contactReceiptSchema.safeParse(result)
  if (!receipt.success) throw new Error('The server could not confirm your message. Please contact the team before submitting again.')
  return receipt.data
}

export async function getContactTracking(token: string): Promise<ContactTracking> {
  if (token.length < 40 || token.length > 128) throw new Error('This tracking link is invalid or expired.')
  return z.object({
    ref: z.string().min(1),
    status: z.string().min(1),
    service: z.string(),
    submittedAt: z.iso.datetime({ offset: true }),
    updatedAt: z.iso.datetime({ offset: true }),
  }).parse(await execute<unknown>('tracking', { token }))
}

export async function getMeetingTypes(): Promise<{ timezone: string; meetingTypes: MeetingType[] }> {
  const result = await execute<unknown>('booking.options')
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
  const result = await execute<unknown>('booking.slots', input)
  return z.object({
    slots: z.array(z.object({ startsAt: z.iso.datetime(), endsAt: z.iso.datetime() })),
  }).parse(result).slots
}

export async function createBooking(input: BookingSubmission): Promise<BookingDetails> {
  const payload = bookingSchema.parse(input)
  const result = bookingDetailsSchema.safeParse(await execute<unknown>('booking.create', payload))
  if (!result.success) throw new Error('The server could not confirm the booking. Contact the team before trying again.')
  return result.data
}

export async function getBooking(token: string): Promise<BookingDetails> {
  if (token.length < 40 || token.length > 128) throw new Error('This booking link is invalid.')
  const result = bookingDetailsSchema.safeParse(await execute<unknown>('booking.manage', { token }))
  if (!result.success) throw new Error('The server returned invalid booking details. Contact the team.')
  return result.data
}

export async function cancelBooking(token: string): Promise<{ ref: string; status: string; notificationSent: boolean }> {
  const result = await execute<unknown>('booking.cancel', { token })
  return z.object({
    ref: z.string().min(1),
    status: z.literal('cancelled'),
    notificationSent: z.boolean(),
  }).parse(result)
}

import { z } from 'zod'

export const contactSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(100),
  email: z.email('Enter a valid email address').max(254),
  phone: z.string().trim().max(40).optional().default(''),
  company: z.string().trim().max(100).optional().default(''),
  message: z.string().trim().min(10, 'Please share a little more detail').max(5000),
  website: z.string().max(0).optional().default(''),
  consent: z.boolean().refine((value) => value, 'Please confirm we may contact you'),
  formStartedAt: z.number().optional(),
  turnstileToken: z.string().max(2048).optional(),
})

export const bookingSchema = z.object({
  meetingTypeId: z.string().min(1, 'Choose a meeting type'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid date'),
  startsAt: z.string().min(1, 'Choose an available time'),
  timezone: z.string().min(1).max(64),
  service: z.string().trim().min(1, 'Choose a project area').max(128),
  projectBrief: z.string().trim().min(10, 'Please describe the project in a little more detail').max(5000),
  budgetRange: z.string().trim().max(100).optional().default(''),
  name: z.string().trim().min(2, 'Enter your name').max(100),
  email: z.email('Enter a valid email address').max(254),
  phone: z.string().trim().max(40).optional().default(''),
  company: z.string().trim().max(100).optional().default(''),
  website: z.string().max(0).optional().default(''),
  consent: z.boolean().refine((value) => value, 'Please confirm we may contact you'),
  formStartedAt: z.number().optional(),
  turnstileToken: z.string().max(2048).optional(),
})

export type ContactSubmission = z.input<typeof contactSchema>
export type BookingSubmission = z.input<typeof bookingSchema>

export type ContactReceipt = {
  ref: string
  reference?: string
  trackingToken?: string
  trackingUrl?: string
  emailSent?: boolean
}

export type ContactTracking = {
  ref: string
  status: string
  service: string
  submittedAt: string
  updatedAt: string
}

export type MeetingType = {
  id: string
  name: string
  durationMin: number
  bufferMin?: number
  description: string
}

export type MeetingSlot = {
  startsAt: string
  endsAt: string
  label?: string
}

export type BookingDetails = {
  ref: string
  reference?: string
  status: string
  meetingType: string
  startsAt: string
  endsAt: string
  formattedTime?: string
  timezone: string
  name: string
  email: string
  topic: string
  meetingUrl: string
  manageToken: string
  ics: string
}

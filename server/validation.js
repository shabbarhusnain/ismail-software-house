import { z } from 'zod'

export const slugParamSchema = z.string().trim().min(1).max(128).regex(/^[a-z0-9-]+$/i)
export const idParamSchema = z.string().trim().min(1).max(128)
export const referenceSchema = z.string().trim().min(4).max(32).regex(/^ISH-[A-Z0-9-]+$/i)
export const tokenSchema = z.string().trim().min(40).max(128)

export const contactInputSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(100),
  email: z.email('Enter a valid email address').max(254),
  phone: z.string().trim().max(40).optional().default(''),
  company: z.string().trim().max(100).optional().default(''),
  message: z.string().trim().min(10, 'Please share a little more detail').max(5000),
  website: z.string().max(500).optional().default(''),
  consent: z.boolean().refine(Boolean, 'Please confirm we may contact you'),
  formStartedAt: z.number().optional(),
  turnstileToken: z.string().max(2048).optional().default(''),
}).strict()

export const slotsInputSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid date'),
  meetingTypeId: z.string().trim().min(1).max(64),
  timezone: z.string().trim().min(1).max(64).optional(),
}).strict()

export const bookingInputSchema = z.object({
  meetingTypeId: z.string().trim().min(1, 'Choose a meeting type').max(64),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid date'),
  startsAt: z.iso.datetime('Choose a valid time'),
  timezone: z.string().trim().min(1).max(64),
  service: z.string().trim().min(1, 'Choose a project area').max(128),
  projectBrief: z.string().trim().min(10, 'Please describe the project in a little more detail').max(5000),
  budgetRange: z.string().trim().max(100).optional().default(''),
  name: z.string().trim().min(2, 'Enter your name').max(100),
  email: z.email('Enter a valid email address').max(254),
  phone: z.string().trim().max(40).optional().default(''),
  company: z.string().trim().max(100).optional().default(''),
  website: z.string().max(500).optional().default(''),
  consent: z.boolean().refine(Boolean, 'Please confirm we may contact you'),
  formStartedAt: z.number().optional(),
  turnstileToken: z.string().max(2048).optional().default(''),
}).strict()

export const cancelBookingSchema = z.object({
  reference: referenceSchema.optional(),
  token: tokenSchema,
  reason: z.string().trim().max(500).optional().default(''),
}).strict()

export const adminLoginSchema = z.object({
  email: z.email('Enter a valid email').max(254),
  password: z.string().min(8, 'Enter your password').max(128),
}).strict()

export const adminServiceSchema = z.object({
  slug: z.string().trim().min(1).max(128).regex(/^[a-z0-9-]+$/).optional(),
  name: z.string().trim().min(2).max(120),
  summary: z.string().trim().min(2).max(500),
  body: z.string().max(10000).optional().default(''),
  icon: z.string().max(64).optional().default(''),
  deliverables: z.array(z.string().trim().min(1).max(120)).max(20).optional().default([]),
  techTags: z.array(z.string().trim().min(1).max(60)).max(20).optional().default([]),
  timelineRange: z.string().trim().max(120).optional().default(''),
  sortOrder: z.coerce.number().int().min(0).max(999).optional().default(0),
  published: z.boolean().optional().default(false),
}).strict()

export const adminPlanSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional().default(''),
  priceFromPKR: z.number().min(0).max(100000000).nullable().optional().default(null),
  priceFromUSD: z.number().min(0).max(1000000).nullable().optional().default(null),
  features: z.array(z.string().trim().min(1).max(160)).max(20).optional().default([]),
  sortOrder: z.coerce.number().int().min(0).max(999).optional().default(0),
  published: z.boolean().optional().default(true),
}).strict()

export const adminCaseStudySchema = z.object({
  slug: z.string().trim().min(1).max(128).regex(/^[a-z0-9-]+$/).optional(),
  kind: z.enum(['client', 'own_project']).optional().default('client'),
  title: z.string().trim().min(2).max(160),
  clientName: z.string().trim().max(120).optional().default(''),
  summary: z.string().trim().min(2).max(600),
  challenge: z.string().max(10000).optional().default(''),
  solution: z.string().max(10000).optional().default(''),
  results: z.array(z.string().trim().min(1).max(200)).max(15).optional().default([]),
  stack: z.array(z.string().trim().min(1).max(60)).max(20).optional().default([]),
  duration: z.string().trim().max(80).optional().default(''),
  published: z.boolean().optional().default(false),
  publishedAt: z.string().datetime({ offset: true }).nullable().optional().default(null),
}).strict()

export const adminPostSchema = z.object({
  slug: z.string().trim().min(1).max(128).regex(/^[a-z0-9-]+$/).optional(),
  title: z.string().trim().min(2).max(180),
  excerpt: z.string().trim().max(600).optional().default(''),
  body: z.string().max(40000).optional().default(''),
  tags: z.array(z.string().trim().min(1).max(50)).max(15).optional().default([]),
  seoTitle: z.string().trim().max(120).optional().default(''),
  seoDescription: z.string().trim().max(300).optional().default(''),
  published: z.boolean().optional().default(false),
  publishedAt: z.string().datetime({ offset: true }).nullable().optional().default(null),
}).strict()

export const adminFaqSchema = z.object({
  question: z.string().trim().min(3).max(300),
  answer: z.string().trim().min(3).max(4000),
  scope: z.enum(['home', 'booking', 'general']).default('home'),
  sortOrder: z.coerce.number().int().min(0).max(999).optional().default(0),
  published: z.boolean().optional().default(true),
}).strict()

export const adminTestimonialSchema = z.object({
  quote: z.string().trim().min(5).max(2000),
  authorName: z.string().trim().min(2).max(100),
  role: z.string().trim().max(100).optional().default(''),
  company: z.string().trim().max(100).optional().default(''),
  verified: z.boolean().optional().default(false),
  consentToPublish: z.boolean().optional().default(false),
  published: z.boolean().optional().default(false),
}).strict()

export const adminInquiryPatchSchema = z.object({
  status: z.enum(['new', 'contacted', 'closed', 'New', 'Contacted', 'Closed']).optional(),
  notes: z.string().max(5000).optional(),
}).strict()

export const adminBookingPatchSchema = z.object({
  status: z.enum(['confirmed', 'cancelled', 'completed', 'no_show']),
  cancelReason: z.string().max(500).optional().default(''),
}).strict()

export const adminAvailabilityRuleSchema = z.object({
  weekday: z.coerce.number().int().min(0).max(6),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  bufferMin: z.coerce.number().int().min(0).max(120).optional().default(15),
  meetingTypeIds: z.array(z.string().trim().min(1).max(64)).max(20).optional().default([]),
  active: z.boolean().optional().default(true),
}).strict()

export const adminBlockedDateSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().default(''),
  reason: z.string().trim().max(240).optional().default(''),
}).strict()

export const adminMeetingTypeSchema = z.object({
  key: z.string().trim().min(2).max(64).regex(/^[a-z0-9-]+$/).optional(),
  name: z.string().trim().min(2).max(120),
  durationMin: z.coerce.number().int().min(15).max(240),
  bufferMin: z.coerce.number().int().min(0).max(120).optional().default(15),
  description: z.string().trim().max(400).optional().default(''),
  active: z.boolean().optional().default(true),
}).strict()

export const adminSettingsSchema = z.object({
  company_name: z.string().trim().min(2).max(120).optional(),
  min_notice_hours: z.coerce.number().int().min(0).max(720).optional(),
  max_days_ahead: z.coerce.number().int().min(1).max(365).optional(),
}).strict()

export function zodFieldErrors(zodError) {
  const fields = {}
  for (const issue of zodError.issues) {
    const key = issue.path.join('.') || 'form'
    if (!fields[key]) fields[key] = issue.message
  }
  return fields
}

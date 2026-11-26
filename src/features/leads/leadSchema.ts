import { z } from 'zod'

export const leadSchema = z.object({
  type: z.enum(['quote', 'contact', 'chat', 'newsletter']),
  name: z.string().trim().min(2, 'Enter your name').max(255),
  email: z.email('Enter a valid email address').max(254),
  phone: z.string().trim().max(40).optional().default(''),
  company: z.string().trim().max(255).optional().default(''),
  service: z.string().trim().max(128).optional().default(''),
  budgetRange: z.string().trim().max(128).optional().default(''),
  timeline: z.string().trim().max(128).optional().default(''),
  features: z.array(z.string().trim().min(1).max(255)).max(30).optional().default([]),
  message: z.string().trim().min(10, 'Please share a little more detail').max(10000),
  website: z.string().max(0).optional().default(''),
  consent: z.boolean().refine((value) => value, 'Please confirm we may contact you'),
})

export type LeadSubmission = z.input<typeof leadSchema>

export type LeadReceipt = {
  ref: string
  trackingToken: string
  trackingUrl: string
}

export type LeadTracking = {
  ref: string
  status: string
  service: string
  submittedAt: string
  updatedAt: string
}

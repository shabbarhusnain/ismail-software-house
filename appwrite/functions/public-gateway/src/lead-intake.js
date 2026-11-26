import { randomBytes } from 'node:crypto'
import { Query } from 'node-appwrite'
import { z } from 'zod'
import {
  assertSiteUrl,
  createMailer,
  getDatabases,
  getRequestHash,
  internalPermissions,
  response,
  withinRateLimit,
} from './shared.js'

const contactSchema = z.object({
  name: z.string().trim().min(2).max(255),
  email: z.email().max(254),
  phone: z.string().trim().max(40).optional().default(''),
  company: z.string().trim().max(255).optional().default(''),
  message: z.string().trim().min(10).max(10000),
  website: z.string().max(0).optional().default(''),
  consent: z.boolean().refine(Boolean),
})

export async function submitContact(input, req, res, log, error) {
  const parsed = contactSchema.safeParse(input)
  if (!parsed.success) return response(res, 400, { error: 'Please check the required fields and try again.' })

  let createdRef = ''
  try {
    const databases = getDatabases()
    const values = parsed.data
    const email = values.email.trim().toLowerCase()
    const requestHash = getRequestHash(req, email)
    if (!await withinRateLimit(databases, 'leads', requestHash, email)) {
      return response(res, 429, { error: 'Too many requests. Please wait before trying again.' })
    }
    const mailer = createMailer()
    const siteUrl = assertSiteUrl()
    await mailer.verify()
    const year = new Date().getUTCFullYear()
    let ref
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const candidate = `ISH-C-${year}-${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`
      const existing = await databases.listDocuments({
        databaseId: process.env.APPWRITE_DATABASE_ID,
        collectionId: 'leads',
        queries: [Query.equal('ref', candidate), Query.limit(1)],
      })
      if (!existing.total) {
        ref = candidate
        break
      }
    }
    if (!ref) throw new Error('Unable to allocate a contact reference.')

    const trackingToken = randomBytes(32).toString('base64url')
    const lead = await databases.createDocument({
      databaseId: process.env.APPWRITE_DATABASE_ID,
      collectionId: 'leads',
      documentId: 'unique()',
      data: {
        ref,
        name: values.name,
        email,
        phone: values.phone,
        company: values.company,
        source: 'contact',
        service: '',
        budgetRange: '',
        timeline: '',
        features: [],
        message: values.message,
        status: 'New',
        trackingToken,
        trackingExpiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        requestHash,
      },
      permissions: internalPermissions(),
    })
    createdRef = ref
    const trackingUrl = `${siteUrl}/request-tracking?token=${encodeURIComponent(trackingToken)}`
    try {
      await Promise.all([
        mailer.sendMail({
          from: process.env.MAIL_FROM_SALES,
          to: email,
          subject: `We received your message (${ref})`,
          text: `Hello ${values.name},\n\nThank you for contacting Ismail Software House. Our team will follow up.\n\nReference: ${ref}\nTrack your message: ${trackingUrl}`,
        }),
        mailer.sendMail({
          from: process.env.MAIL_FROM_SALES,
          to: process.env.ADMIN_NOTIFY_EMAIL,
          subject: `New general contact · ${ref}`,
          text: `Reference: ${ref}\nName: ${values.name}\nEmail: ${email}\nCompany: ${values.company || 'Not provided'}\nMessage: ${values.message}\nLead ID: ${lead.$id}`,
        }),
      ])
    } catch (mailError) {
      error(`Contact saved, but notification delivery failed (${mailError instanceof Error ? mailError.name : 'unknown error'}).`)
      return response(res, 201, { ref, trackingToken, trackingUrl, emailSent: false })
    }

    log(`General contact recorded: ${ref}`)
    return response(res, 201, { ref, trackingToken, trackingUrl, emailSent: true })
  } catch (caught) {
    error(`Contact intake failed (${caught instanceof Error ? caught.name : 'unknown error'}).`)
    if (createdRef) return response(res, 201, { ref: createdRef, emailSent: false })
    return response(res, 500, { error: 'We could not send your message. Please try again or contact the team.' })
  }
}

export { contactSchema }

import { createHash, randomBytes, randomInt } from 'node:crypto'
import nodemailer from 'nodemailer'
import { Client, Databases, Permission, Query, Role } from 'node-appwrite'
import { z } from 'zod'

const requestSchema = z.object({
  type: z.enum(['quote', 'contact', 'chat', 'newsletter']),
  name: z.string().trim().min(2).max(255),
  email: z.email().max(254),
  phone: z.string().trim().max(40).optional().default(''),
  company: z.string().trim().max(255).optional().default(''),
  service: z.string().trim().max(128).optional().default(''),
  budgetRange: z.string().trim().max(128).optional().default(''),
  timeline: z.string().trim().max(128).optional().default(''),
  features: z.array(z.string().trim().min(1).max(255)).max(30).optional().default([]),
  message: z.string().trim().min(10).max(10000),
  website: z.string().max(0).optional().default(''),
  consent: z.boolean().refine(Boolean),
})

function response(res, status, body) {
  return res.json(body, status)
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex')
}

function requiredEnv(names) {
  return names.filter((name) => !process.env[name])
}

function getClient() {
  const client = new Client()
    .setEndpoint(process.env.APPWRITE_ENDPOINT)
    .setProject(process.env.APPWRITE_PROJECT_ID)
    .setKey(process.env.APPWRITE_API_KEY)
  return new Databases(client)
}

async function enforceRateLimit(databases, databaseId, ipHash, email) {
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString()
  const [byIp, byEmail] = await Promise.all([
    databases.listDocuments({
      databaseId,
      collectionId: 'leads',
      queries: [Query.equal('requestHash', ipHash), Query.greaterThan('$createdAt', since), Query.limit(5)],
    }),
    databases.listDocuments({
      databaseId,
      collectionId: 'leads',
      queries: [Query.equal('email', email), Query.greaterThan('$createdAt', since), Query.limit(3)],
    }),
  ])
  return byIp.total < 5 && byEmail.total < 3
}

async function uniqueReference(databases, databaseId) {
  const year = new Date().getUTCFullYear()
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const suffix = randomInt(0, 10000).toString().padStart(4, '0')
    const ref = `ISH-Q-${year}-${suffix}`
    const existing = await databases.listDocuments({
      databaseId,
      collectionId: 'leads',
      queries: [Query.equal('ref', ref), Query.limit(1)],
    })
    if (existing.total === 0) return ref
  }
  throw new Error('Unable to allocate a unique inquiry reference.')
}

export default async ({ req, res, log, error }) => {
  let input
  try {
    input = typeof req.bodyJson === 'object' && req.bodyJson !== null
      ? req.bodyJson
      : JSON.parse(req.body || '{}')
  } catch {
    return response(res, 400, { error: 'Request must contain valid JSON.' })
  }

  if (typeof input.website === 'string' && input.website.length > 0) {
    return response(res, 202, { accepted: true })
  }

  const parsed = requestSchema.safeParse(input)
  if (!parsed.success) {
    return response(res, 400, { error: 'Please check the required fields and try again.' })
  }

  const missing = requiredEnv([
    'APPWRITE_ENDPOINT',
    'APPWRITE_PROJECT_ID',
    'APPWRITE_API_KEY',
    'APPWRITE_DATABASE_ID',
    'APPWRITE_TEAM_ADMINS',
    'SMTP_HOST',
    'SMTP_PORT',
    'SMTP_USER',
    'SMTP_PASSWORD',
    'MAIL_FROM_SALES',
    'ADMIN_NOTIFY_EMAIL',
    'SITE_URL',
  ])
  if (missing.length > 0) {
    error(`Lead intake missing function variables: ${missing.join(', ')}`)
    return response(res, 503, { error: 'Inquiry submission is temporarily unavailable. Please try again later.' })
  }

  const values = parsed.data
  const emailAddress = values.email.trim().toLowerCase()
  const forwardedIp = req.headers?.['x-forwarded-for']?.split(',')[0]?.trim()
    || req.headers?.['x-appwrite-user-ip']
  const requestHash = sha256(forwardedIp || emailAddress)
  const databaseId = process.env.APPWRITE_DATABASE_ID
  let createdRef = ''

  try {
    const smtpPort = Number(process.env.SMTP_PORT)
    if (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535) {
      return response(res, 503, { error: 'Inquiry submission is temporarily unavailable.' })
    }
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
    })
    await transporter.verify()

    const databases = getClient()
    if (!await enforceRateLimit(databases, databaseId, requestHash, emailAddress)) {
      return response(res, 429, { error: 'Too many requests. Please wait before trying again.' })
    }

    const ref = await uniqueReference(databases, databaseId)
    const trackingToken = randomBytes(32).toString('base64url')
    const trackingExpiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
    const adminRole = Role.team(process.env.APPWRITE_TEAM_ADMINS)
    const permissions = [Permission.read(adminRole), Permission.update(adminRole), Permission.delete(adminRole)]
    const lead = await databases.createDocument(databaseId, 'leads', 'unique()', {
      ref,
      name: values.name,
      email: emailAddress,
      phone: values.phone,
      company: values.company,
      source: values.type,
      service: values.service,
      budgetRange: values.budgetRange,
      timeline: values.timeline,
      features: values.features,
      message: values.message,
      status: 'New',
      trackingToken,
      trackingExpiresAt,
      requestHash,
    }, permissions)
    createdRef = ref

    const trackingUrl = `${process.env.SITE_URL.replace(/\/$/, '')}/request-received?token=${encodeURIComponent(trackingToken)}`
    await Promise.all([
      transporter.sendMail({
        from: process.env.MAIL_FROM_SALES,
        to: emailAddress,
        subject: `We received your inquiry (${ref})`,
        text: `Hello ${values.name},\n\nThank you for contacting Ismail Software House. Our Sales team will review your request and follow up.\n\nReference: ${ref}\nTrack your request: ${trackingUrl}\n\nIsmail Software House · Sales`,
      }),
      transporter.sendMail({
        from: process.env.MAIL_FROM_SALES,
        to: process.env.ADMIN_NOTIFY_EMAIL,
        subject: `New ${values.type} inquiry · ${ref}`,
        text: `A new inquiry was submitted.\n\nReference: ${ref}\nName: ${values.name}\nEmail: ${emailAddress}\nCompany: ${values.company || 'Not provided'}\nService: ${values.service || 'Not specified'}\nBudget: ${values.budgetRange || 'Not specified'}\nTimeline: ${values.timeline || 'Not specified'}\nMessage: ${values.message}\nLead ID: ${lead.$id}`,
      }),
    ])

    log(`Lead created and notifications sent: ${ref}`)
    return response(res, 201, { ref, trackingToken, trackingUrl })
  } catch (caught) {
    error(`Lead intake failed (${caught instanceof Error ? caught.name : 'unknown error'}).`)
    if (createdRef) {
      return response(res, 503, { error: `Your request was saved as ${createdRef}, but confirmation emails could not be sent. Please do not resubmit; our team has the request.` })
    }
    return response(res, 500, { error: 'We could not complete your inquiry. Please try again or contact the team.' })
  }
}

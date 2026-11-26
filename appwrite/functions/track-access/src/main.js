import { Client, Databases, Query } from 'node-appwrite'
import { z } from 'zod'

const requestSchema = z.object({
  token: z.string().min(40).max(128),
})

function response(res, status, body) {
  return res.json(body, status)
}

export default async ({ req, res, error }) => {
  let body
  try {
    body = typeof req.bodyJson === 'object' && req.bodyJson !== null
      ? req.bodyJson
      : JSON.parse(req.body || '{}')
  } catch {
    return response(res, 400, { error: 'Invalid tracking request.' })
  }

  const parsed = requestSchema.safeParse(body)
  if (!parsed.success) return response(res, 404, { error: 'This tracking link is invalid or expired.' })

  const missing = ['APPWRITE_ENDPOINT', 'APPWRITE_PROJECT_ID', 'APPWRITE_API_KEY', 'APPWRITE_DATABASE_ID']
    .filter((name) => !process.env[name])
  if (missing.length > 0) {
    error(`Tracking function missing variables: ${missing.join(', ')}`)
    return response(res, 503, { error: 'Tracking is temporarily unavailable.' })
  }

  try {
    const client = new Client()
      .setEndpoint(process.env.APPWRITE_ENDPOINT)
      .setProject(process.env.APPWRITE_PROJECT_ID)
      .setKey(process.env.APPWRITE_API_KEY)
    const databases = new Databases(client)
    const result = await databases.listDocuments({
      databaseId: process.env.APPWRITE_DATABASE_ID,
      collectionId: 'leads',
      queries: [
        Query.equal('trackingToken', parsed.data.token),
        Query.greaterThan('trackingExpiresAt', new Date().toISOString()),
        Query.limit(1),
      ],
    })
    const lead = result.documents[0]
    if (!lead) return response(res, 404, { error: 'This tracking link is invalid or expired.' })

    return response(res, 200, {
      ref: lead.ref,
      status: lead.status,
      service: lead.service || '',
      submittedAt: lead.$createdAt,
      updatedAt: lead.$updatedAt,
    })
  } catch (caught) {
    error(`Tracking lookup failed: ${caught instanceof Error ? caught.message : 'unknown error'}`)
    return response(res, 500, { error: 'Tracking is temporarily unavailable.' })
  }
}

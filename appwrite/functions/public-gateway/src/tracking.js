import { Query } from 'node-appwrite'
import { z } from 'zod'
import { getDatabases, response } from './shared.js'

const trackingSchema = z.object({ token: z.string().min(40).max(128) })

export async function trackContact(input, res, error) {
  const parsed = trackingSchema.safeParse(input)
  if (!parsed.success) return response(res, 404, { error: 'This tracking link is invalid or expired.' })
  try {
    const databases = getDatabases()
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
    error(`Contact tracking failed (${caught instanceof Error ? caught.name : 'unknown error'}).`)
    return response(res, 500, { error: 'Tracking is temporarily unavailable.' })
  }
}

export { trackingSchema }

import { Client, Databases, Query } from 'appwrite'
import { getPublicConfig } from '../config/env'
import { COLLECTIONS } from '../config/constants'

const config = getPublicConfig()

const client = new Client()
  .setEndpoint(config.appwriteEndpoint)
  .setProject(config.appwriteProjectId)

const databases = new Databases(client)

export type PublicDocument = Record<string, unknown> & { $id: string }

async function list(collectionId: string, queries: string[] = []) {
  if (!config.appwriteEndpoint || !config.appwriteProjectId || !config.appwriteDatabaseId) {
    throw new Error('Appwrite is not configured')
  }
  const response = await databases.listDocuments({
    databaseId: config.appwriteDatabaseId,
    collectionId,
    queries,
  })
  return response.documents as PublicDocument[]
}

export function getPublishedServices() {
  return list(COLLECTIONS.services, [Query.equal('published', true), Query.orderAsc('order'), Query.limit(100)])
}

export function getPublishedCaseStudies() {
  return list(COLLECTIONS.caseStudies, [Query.equal('published', true), Query.orderDesc('$createdAt'), Query.limit(100)])
}

export function getPublishedTestimonials() {
  return list(COLLECTIONS.testimonials, [Query.equal('published', true), Query.limit(100)])
}

export function getPublishedPosts() {
  return list(COLLECTIONS.posts, [Query.orderDesc('publishedAt'), Query.limit(100)])
}

export function getPlans() {
  return list(COLLECTIONS.plans, [Query.orderAsc('order'), Query.limit(100)])
}

export function getFaqs(scope = 'home') {
  return list(COLLECTIONS.faqs, [Query.equal('scope', scope), Query.orderAsc('order'), Query.limit(100)])
}

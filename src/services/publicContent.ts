import { getPublicConfig } from '../config/env'
const config = getPublicConfig()

export type PublicDocument = Record<string, unknown> & { $id: string }

async function list(collectionId: string): Promise<PublicDocument[]> {
  const collection = collectionId === 'case_studies' ? 'case-studies' : collectionId
  const response = await fetch(`${config.apiUrl}/api/v1/${collection}`, { headers: { accept: 'application/json' } })
  if (!response.ok) throw new Error('Public content could not be loaded')
  return response.json()
}

export function getPublishedServices() {
  return list('services')
}

export function getPublishedCaseStudies() {
  return list('case_studies')
}

export function getPublishedTestimonials() {
  return list('testimonials')
}

export function getPublishedPosts() {
  return list('posts')
}

export function getPlans() {
  return list('plans')
}

export function getFaqs(scope = 'home') {
  const url = new URL(`${config.apiUrl}/api/v1/faqs`)
  url.searchParams.set('scope', scope)
  return fetch(url).then(async (response): Promise<PublicDocument[]> => {
    if (!response.ok) throw new Error('FAQs could not be loaded')
    return response.json()
  })
}

export async function getCaseStudyBySlug(slug: string) {
  const response = await fetch(`${config.apiUrl}/api/v1/case-studies/${encodeURIComponent(slug)}`)
  if (response.status === 404) return null
  if (!response.ok) throw new Error('Case study could not be loaded')
  return response.json()
}

export async function getPostBySlug(slug: string) {
  const response = await fetch(`${config.apiUrl}/api/v1/posts/${encodeURIComponent(slug)}`)
  if (response.status === 404) return null
  if (!response.ok) throw new Error('Post could not be loaded')
  return response.json()
}

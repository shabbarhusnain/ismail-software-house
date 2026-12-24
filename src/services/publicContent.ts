import { getPublicConfig } from '../config/env'
const config = getPublicConfig()

export type PublicDocument = Record<string, unknown> & { $id: string }

async function list(collectionId: string): Promise<PublicDocument[]> {
  const collection = collectionId === 'case_studies' ? 'case-studies' : collectionId
  const response = await fetch(`${config.apiUrl}/api/public/${collection}`, { headers: { accept: 'application/json' } })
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
  const url = new URL(`${config.apiUrl}/api/public/faqs`)
  url.searchParams.set('scope', scope)
  return fetch(url).then(async (response): Promise<PublicDocument[]> => {
    if (!response.ok) throw new Error('FAQs could not be loaded')
    return response.json()
  })
}

export async function getCaseStudyBySlug(slug: string) {
  const docs = await list('case_studies')
  return docs.find((item) => item.slug === slug) ?? null
}

export async function getPostBySlug(slug: string) {
  const docs = await list('posts')
  return docs.find((item) => item.slug === slug) ?? null
}

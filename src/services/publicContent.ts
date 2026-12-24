import { getPublicConfig } from '../config/env'
const config = getPublicConfig()

export type PublicDocument = Record<string, unknown> & { $id: string }

async function publicFetch(url: string, retries = 2): Promise<Response> {
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 15000)
    try {
      const response = await fetch(url, { headers: { accept: 'application/json' }, signal: controller.signal })
      window.clearTimeout(timeout)
      return response
    } catch {
      window.clearTimeout(timeout)
      if (attempt === retries) throw new Error('Waking up the server, one moment…')
      await new Promise((resolve) => window.setTimeout(resolve, 400 * (attempt + 1)))
    }
  }
  throw new Error('Public content could not be loaded')
}

async function list(collectionId: string): Promise<PublicDocument[]> {
  const collection = collectionId === 'case_studies' ? 'case-studies' : collectionId
  const response = await publicFetch(`${config.apiUrl}/api/v1/${collection}`)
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
  return publicFetch(url.toString()).then(async (response): Promise<PublicDocument[]> => {
    if (!response.ok) throw new Error('FAQs could not be loaded')
    return response.json()
  })
}

export async function getCaseStudyBySlug(slug: string) {
  const response = await publicFetch(`${config.apiUrl}/api/v1/case-studies/${encodeURIComponent(slug)}`)
  if (response.status === 404) return null
  if (!response.ok) throw new Error('Case study could not be loaded')
  return response.json()
}

export async function getPostBySlug(slug: string) {
  const response = await publicFetch(`${config.apiUrl}/api/v1/posts/${encodeURIComponent(slug)}`)
  if (response.status === 404) return null
  if (!response.ok) throw new Error('Post could not be loaded')
  return response.json()
}

import { getPublicConfig } from '../config/env'

const config = getPublicConfig()

export type PublicDocument = Record<string, unknown> & { $id: string }

// Global waking-server indicator for cold starts (> 3 seconds)
let inFlightSlowCount = 0
const wakingListeners = new Set<(waking: boolean) => void>()

function notifyWaking() {
  const isWaking = inFlightSlowCount > 0
  for (const listener of wakingListeners) {
    listener(isWaking)
  }
}

export function subscribeServerWaking(listener: (waking: boolean) => void) {
  wakingListeners.add(listener)
  listener(inFlightSlowCount > 0)
  return () => {
    wakingListeners.delete(listener)
  }
}

export async function apiFetch(
  url: string,
  options: RequestInit = {},
  { retries = 0, timeoutMs = 15000 }: { retries?: number; timeoutMs?: number } = {},
): Promise<Response> {
  let markedSlow = false
  const slowTimer = window.setTimeout(() => {
    markedSlow = true
    inFlightSlowCount += 1
    notifyWaking()
  }, 3000)

  try {
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      const controller = new AbortController()
      const abortTimer = window.setTimeout(() => controller.abort(), timeoutMs)
      try {
        const response = await fetch(url, {
          ...options,
          headers: {
            accept: 'application/json',
            ...options.headers,
          },
          signal: controller.signal,
        })
        window.clearTimeout(abortTimer)
        if (response.status >= 502 && response.status <= 504 && attempt < retries) {
          await new Promise((resolve) => window.setTimeout(resolve, 400 * (attempt + 1)))
          continue
        }
        return response
      } catch (error) {
        window.clearTimeout(abortTimer)
        if (attempt >= retries) {
          throw error
        }
        await new Promise((resolve) => window.setTimeout(resolve, 400 * (attempt + 1)))
      }
    }
    throw new Error('Request failed')
  } finally {
    window.clearTimeout(slowTimer)
    if (markedSlow) {
      inFlightSlowCount = Math.max(0, inFlightSlowCount - 1)
      notifyWaking()
    }
  }
}

export function extractApiError(body: unknown, fallback = 'We could not complete your request.'): string {
  if (!body || typeof body !== 'object') return fallback
  const err = (body as { error?: unknown }).error
  if (typeof err === 'string' && err.trim()) return err
  if (err && typeof err === 'object' && typeof (err as { message?: unknown }).message === 'string') {
    return (err as { message: string }).message
  }
  return fallback
}

async function list(collectionId: string): Promise<PublicDocument[]> {
  const collection = collectionId === 'case_studies' ? 'case-studies' : collectionId
  const response = await apiFetch(`${config.apiUrl}/api/v1/${collection}`, {}, { retries: 2 })
  if (!response.ok) throw new Error('Public content could not be loaded')
  return response.json()
}

export function getPublishedServices() {
  return list('services')
}

export async function getServiceBySlug(slug: string): Promise<PublicDocument | null> {
  const response = await apiFetch(`${config.apiUrl}/api/v1/services/${encodeURIComponent(slug)}`, {}, { retries: 2 })
  if (response.status === 404) return null
  if (!response.ok) throw new Error('Service could not be loaded')
  return response.json()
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

export async function getFaqs(scope: 'home' | 'booking' | 'general' = 'home'): Promise<PublicDocument[]> {
  const url = new URL(`${config.apiUrl}/api/v1/faqs`)
  url.searchParams.set('scope', scope)
  const response = await apiFetch(url.toString(), {}, { retries: 2 })
  if (!response.ok) throw new Error('FAQs could not be loaded')
  return response.json()
}

export async function getCaseStudyBySlug(slug: string): Promise<PublicDocument | null> {
  const response = await apiFetch(`${config.apiUrl}/api/v1/case-studies/${encodeURIComponent(slug)}`, {}, { retries: 2 })
  if (response.status === 404) return null
  if (!response.ok) throw new Error('Case study could not be loaded')
  return response.json()
}

export async function getPostBySlug(slug: string): Promise<PublicDocument | null> {
  const response = await apiFetch(`${config.apiUrl}/api/v1/posts/${encodeURIComponent(slug)}`, {}, { retries: 2 })
  if (response.status === 404) return null
  if (!response.ok) throw new Error('Article could not be loaded')
  return response.json()
}

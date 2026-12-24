import fs from 'node:fs'
import path from 'node:path'

const siteUrl = (process.env.VITE_SITE_URL || process.env.PUBLIC_SITE_URL || 'https://ismail-software-house.pages.dev').replace(/\/$/, '')
const apiUrl = (process.env.VITE_API_URL || '').replace(/\/$/, '')

const staticRoutes = [
  '/',
  '/services',
  '/plans',
  '/process',
  '/work',
  '/insights',
  '/about',
  '/contact',
  '/booking',
  '/privacy',
  '/terms',
]

async function fetchSlugs(endpoint) {
  if (!apiUrl) return []
  try {
    const response = await fetch(`${apiUrl}${endpoint}`, { signal: AbortSignal.timeout(4000) })
    if (!response.ok) return []
    const items = await response.json()
    return Array.isArray(items)
      ? items.map((item) => item?.slug).filter((slug) => typeof slug === 'string' && slug.length > 0)
      : []
  } catch {
    return []
  }
}

const [serviceSlugs, caseSlugs, postSlugs] = await Promise.all([
  fetchSlugs('/api/v1/services'),
  fetchSlugs('/api/v1/case-studies'),
  fetchSlugs('/api/v1/posts'),
])

const urls = [
  ...staticRoutes,
  ...serviceSlugs.map((slug) => `/services/${slug}`),
  ...caseSlugs.map((slug) => `/work/${slug}`),
  ...postSlugs.map((slug) => `/insights/${slug}`),
]

const today = new Date().toISOString().slice(0, 10)
const escapeXml = (str) => str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const xml = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...urls.map((route) => `  <url><loc>${escapeXml(`${siteUrl}${route}`)}</loc><lastmod>${today}</lastmod></url>`),
  '</urlset>',
  '',
].join('\n')

const target = path.resolve('public/sitemap.xml')
fs.writeFileSync(target, xml, 'utf8')
process.stdout.write(`Generated ${target} with ${urls.length} URLs\n`)

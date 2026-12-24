import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Menu, MessageCircle, Moon, Sun, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { getPublicConfig } from '../config/env'
import { siteInfo, whatsappLink } from '../config/siteInfo'
import { siteContent } from '../content/siteContent'
import { getPublishedCaseStudies, subscribeServerWaking } from '../services/publicContent'
import { WakingNotice } from './ui'

const currentYear = new Date().getFullYear()

export function Brand() {
  return (
    <Link className="brand" to="/" aria-label="Ismail Software House home">
      <span className="brand-mark" aria-hidden="true">
        <span>{'{ }'}</span>
      </span>
      <span className="brand-name">{siteContent.brand.shortName}</span>
    </Link>
  )
}

export function ThemeToggle() {
  const [light, setLight] = useState(() => document.documentElement.dataset.theme === 'light')

  useEffect(() => {
    document.documentElement.dataset.theme = light ? 'light' : 'dark'
    try {
      localStorage.setItem('ish-theme', light ? 'light' : 'dark')
    } catch {
      // Ignore storage errors in private mode
    }
  }, [light])

  return (
    <button
      className="theme-button"
      type="button"
      onClick={() => setLight((value) => !value)}
      aria-label={light ? 'Switch to dark theme' : 'Switch to light theme'}
      title={light ? 'Switch to dark theme' : 'Switch to light theme'}
    >
      {light ? <Moon size={18} aria-hidden="true" /> : <Sun size={18} aria-hidden="true" />}
    </button>
  )
}

export function Header() {
  const [menuOpenPath, setMenuOpenPath] = useState<string | null>(null)
  const [waking, setWaking] = useState(false)
  const location = useLocation()
  const menuOpen = menuOpenPath === location.pathname
  const navRef = useRef<HTMLElement | null>(null)
  const work = useQuery({
    queryKey: ['public-header-case-studies'],
    queryFn: getPublishedCaseStudies,
    staleTime: 5 * 60_000,
  })

  useEffect(() => subscribeServerWaking(setWaking), [])

  useEffect(() => {
    if (!menuOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpenPath(null)
    }
    window.addEventListener('keydown', onKeyDown)
    const firstLink = navRef.current?.querySelector('a')
    if (firstLink instanceof HTMLElement) firstLink.focus()
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [menuOpen])

  return (
    <>
      <WakingNotice visible={waking} />
      <header className="site-header">
        <div className="nav-wrap">
          <Brand />
          <nav
            ref={navRef}
            id="primary-navigation"
            className={menuOpen ? 'main-nav is-open' : 'main-nav'}
            aria-label="Primary navigation"
          >
            <NavLink to="/services">{siteContent.nav.services}</NavLink>
            {work.data && work.data.length > 0 && <NavLink to="/work">{siteContent.nav.work}</NavLink>}
            <NavLink to="/process">{siteContent.nav.process}</NavLink>
            <NavLink to="/plans">{siteContent.nav.plans}</NavLink>
            <NavLink to="/insights">{siteContent.nav.insights}</NavLink>
            <NavLink to="/about">{siteContent.nav.about}</NavLink>
            <NavLink to="/contact">{siteContent.nav.contact}</NavLink>
          </nav>
          <div className="nav-actions">
            <ThemeToggle />
            <Link className="button button-primary nav-cta" to="/booking">
              <span className="nav-cta-label">{siteContent.nav.bookCta}</span>
              <span className="nav-cta-short">Book</span>
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <button
              className="menu-button"
              type="button"
              aria-expanded={menuOpen}
              aria-controls="primary-navigation"
              onClick={() => setMenuOpenPath(menuOpen ? null : location.pathname)}
              aria-label={siteContent.nav.toggleMenu}
            >
              {menuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
            </button>
          </div>
        </div>
      </header>
    </>
  )
}

export function Footer() {
  const work = useQuery({
    queryKey: ['public-footer-case-studies'],
    queryFn: getPublishedCaseStudies,
    staleTime: 5 * 60_000,
  })
  return (
    <footer className="site-footer">
      <div className="footer-main">
        <div className="footer-brand">
          <Brand />
          <p>{siteContent.brand.tagline}</p>
          <p className="footer-location">{siteInfo.location}</p>
        </div>
        <div>
          <h3>Company</h3>
          <Link to="/about">About</Link>
          {work.data && work.data.length > 0 && <Link to="/work">Work</Link>}
          <Link to="/process">Process</Link>
          <Link to="/insights">Insights</Link>
        </div>
        <div>
          <h3>Services</h3>
          <Link to="/services">All services</Link>
          <Link to="/plans">Plans & starting prices</Link>
          <Link to="/request-tracking">Track a request</Link>
        </div>
        <div>
          <h3>Connect</h3>
          {siteInfo.email && <a href={`mailto:${siteInfo.email}`}>{siteInfo.email}</a>}
          <Link to="/contact">Contact</Link>
          <Link to="/booking">Book a consultation</Link>
        </div>
      </div>
      <div className="footer-bottom">
        <span>© {currentYear} {siteContent.brand.name}</span>
        <div>
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
        </div>
      </div>
    </footer>
  )
}

export function WhatsAppButton() {
  const href = whatsappLink('Hello Ismail Software House, I would like to discuss a project.')
  if (!href) return null
  return (
    <a className="whatsapp-fab" href={href} target="_blank" rel="noopener noreferrer" aria-label="Chat on WhatsApp">
      <MessageCircle size={22} aria-hidden="true" />
      <span>WhatsApp</span>
    </a>
  )
}

export function SeoHead({
  title,
  description,
  path = '',
  noindex = false,
  jsonLd,
}: {
  title: string
  description?: string
  path?: string
  noindex?: boolean
  jsonLd?: Record<string, unknown>
}) {
  const config = getPublicConfig()
  const canonicalUrl = `${config.siteUrl.replace(/\/$/, '')}${path}`
  const ogImage = `${config.siteUrl.replace(/\/$/, '')}/og.png`
  const fullTitle = path === '/' ? title : `${title} | Ismail Software House`

  return (
    <Helmet>
      <title>{fullTitle}</title>
      {description && <meta name="description" content={description} />}
      {noindex && <meta name="robots" content="noindex, nofollow" />}
      <link rel="canonical" href={canonicalUrl} />
      <meta property="og:title" content={fullTitle} />
      {description && <meta property="og:description" content={description} />}
      <meta property="og:type" content="website" />
      <meta property="og:url" content={canonicalUrl} />
      <meta property="og:image" content={ogImage} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={fullTitle} />
      {description && <meta name="twitter:description" content={description} />}
      <meta name="twitter:image" content={ogImage} />
      {jsonLd && (
        <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>
      )}
    </Helmet>
  )
}

export function PageShell({
  title,
  description,
  noindex = false,
  path = '',
  jsonLd,
  children,
}: {
  title: string
  description?: string
  noindex?: boolean
  path?: string
  jsonLd?: Record<string, unknown>
  children: React.ReactNode
}) {
  return (
    <>
      <SeoHead title={title} description={description} path={path} noindex={noindex} jsonLd={jsonLd} />
      <Header />
      <main id="main-content" className="page-main">{children}</main>
      <Footer />
      <WhatsAppButton />
    </>
  )
}

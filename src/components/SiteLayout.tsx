import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import { ArrowRight, Menu, MessageCircle, Moon, Sun, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getPublishedCaseStudies } from '../services/publicContent'
import { getPublicConfig } from '../config/env'
import { siteInfo, whatsappLink } from '../config/siteInfo'

const currentYear = new Date().getFullYear()

export function Brand() {
  return (
    <Link className="brand" to="/" aria-label="Ismail Software House home">
      <span className="brand-mark" aria-hidden="true">
        <span>{'{ }'}</span>
      </span>
      <span className="brand-name">ISH</span>
    </Link>
  )
}

export function Header() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [light, setLight] = useState(() => document.documentElement.dataset.theme === 'light')
  const work = useQuery({ queryKey: ['public-header-case-studies'], queryFn: getPublishedCaseStudies })

  useEffect(() => {
    document.documentElement.dataset.theme = light ? 'light' : 'dark'
    try { localStorage.setItem('ish-theme', light ? 'light' : 'dark') } catch {}
  }, [light])

  return (
    <header className="site-header">
      <div className="nav-wrap">
        <Brand />
        <nav className={menuOpen ? 'main-nav is-open' : 'main-nav'} aria-label="Primary navigation">
          <Link to="/services">Services</Link>
          {work.data && work.data.length > 0 && <Link to="/work">Work</Link>}
          <Link to="/process">Process</Link>
          <Link to="/plans">Plans</Link>
          <Link to="/insights">Insights</Link>
          <Link to="/about">About</Link>
        </nav>
        <div className="nav-actions">
          <button className="theme-button" type="button" onClick={() => setLight((value) => !value)} aria-label="Toggle color theme">
            {light ? <Moon size={18} /> : <Sun size={18} />}
          </button>
          <Link className="login-link" to="/login">Client login</Link>
          <Link className="button button-primary nav-cta" to="/booking">
            Book a consultation <ArrowRight size={16} />
          </Link>
          <button className="menu-button" type="button" onClick={() => setMenuOpen((value) => !value)} aria-label="Toggle menu">
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>
    </header>
  )
}

export function Footer() {
  const work = useQuery({ queryKey: ['public-footer-case-studies'], queryFn: getPublishedCaseStudies })
  return (
    <footer className="site-footer">
      <div className="footer-main">
        <div className="footer-brand"><Brand /><p>Digital products, designed and built for measurable progress.</p></div>
        <div><h3>Company</h3><Link to="/about">About</Link>{work.data && work.data.length > 0 && <Link to="/work">Work</Link>}<Link to="/process">Process</Link></div>
        <div><h3>Services</h3><Link to="/services">Web development</Link><Link to="/services">Web apps</Link><Link to="/services">Product design</Link></div>
        <div><h3>Connect</h3>{siteInfo.email && <a href={`mailto:${siteInfo.email}`}>{siteInfo.email}</a>}<Link to="/contact">Contact</Link><Link to="/booking">Book a call</Link><Link to="/login">Client login</Link></div>
      </div>
      <div className="footer-bottom"><span>© {currentYear} Ismail Software House</span><div><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link></div></div>
    </footer>
  )
}


function WhatsAppButton() {
  const href = whatsappLink('Hello Ismail Software House, I would like to discuss a project.')
  if (!href) return null
  return (
    <a className="whatsapp-fab" href={href} target="_blank" rel="noopener noreferrer" aria-label="Chat on WhatsApp">
      <MessageCircle size={22} />
      <span>WhatsApp</span>
    </a>
  )
}

export function PageShell({ title, description, noindex = false, path = '', children }: { title: string; description?: string; noindex?: boolean; path?: string; children: React.ReactNode }) {
  return (
    <>
      <Helmet>
        <title>{`${title} | Ismail Software House`}</title>
        {description && <meta name="description" content={description} />}
        {noindex && <meta name="robots" content="noindex" />}
        <link rel="canonical" href={getPublicConfig().siteUrl + path} />
      </Helmet>
      <Header />
      <main id="main-content" className="placeholder-page">{children}</main>
      <Footer />
      <WhatsAppButton />
    </>
  )
}

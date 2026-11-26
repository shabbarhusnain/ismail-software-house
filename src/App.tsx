import { BrowserRouter, Link, Navigate, Route, Routes, useParams } from 'react-router-dom'
import { Helmet, HelmetProvider } from 'react-helmet-async'
import {
  ArrowRight,
  Boxes,
  Check,
  ChevronRight,
  Code2,
  Globe2,
  Layers3,
  LayoutDashboard,
  Menu,
  Moon,
  MoveUpRight,
  Play,
  ShieldCheck,
  Sparkles,
  Sun,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import DOMPurify from 'dompurify'
import { getFaqs, getPlans, getPublishedCaseStudies, getPublishedPosts, getPublishedServices } from './services/publicContent'
import { getPublicConfig } from './config/env'
import { BookingConfirmedPage, BookingPage, ContactForm, ContactTrackingPage } from './features/leads/LeadCapture'
import './App.css'

function Brand() {
  return (
    <Link className="brand" to="/" aria-label="Ismail Software House home">
      <span className="brand-mark" aria-hidden="true">
        <span>{'{ }'}</span>
      </span>
      <span className="brand-name">ISH</span>
    </Link>
  )
}

function Header() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [light, setLight] = useState(false)
  const work = useQuery({ queryKey: ['public-header-case-studies'], queryFn: getPublishedCaseStudies })

  useEffect(() => {
    document.documentElement.dataset.theme = light ? 'light' : 'dark'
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

function PortalMockup() {
  return (
    <div className="portal-mockup" aria-label="Preview of the client portal">
      <div className="mockup-topbar">
        <div className="mockup-brand"><span className="mini-mark">{'{ }'}</span> ISH <b>WORKSPACE</b></div>
        <div className="mockup-avatar">SA</div>
      </div>
      <div className="mockup-body">
        <aside className="mockup-sidebar">
          {['Overview', 'Projects', 'Messages', 'Files', 'Invoices'].map((item, index) => (
            <span key={item} className={index === 0 ? 'active' : ''}>{item}</span>
          ))}
        </aside>
        <main className="mockup-main">
          <div className="mockup-heading">
            <div><small>OVERVIEW</small><h3>Good morning, Sahara</h3></div>
            <button type="button">+ New request</button>
          </div>
          <div className="mockup-grid">
            <div className="mockup-project">
              <div className="project-title"><span>Website Redesign</span><b>On track</b></div>
              <div className="progress-ring"><span>68%</span></div>
              <small>Current phase</small>
              <strong>Development</strong>
              <div className="progress-track"><span /></div>
              <div className="milestone-row"><span>Next milestone</span><strong>2d left</strong></div>
            </div>
            <div className="mockup-actions">
              <div className="action-card"><small>Needs your attention</small><p><b>Approve homepage</b><span>Due tomorrow</span></p><ChevronRight /></div>
              <div className="action-card"><small>Next meeting</small><p><b>Design review</b><span>Thu, 11:30 AM</span></p><ChevronRight /></div>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}

function HomePage() {
  const servicesQuery = useQuery({ queryKey: ['public-services'], queryFn: getPublishedServices })
  const faqsQuery = useQuery({ queryKey: ['public-faqs-home'], queryFn: () => getFaqs('home') })
  const iconForIndex = [Globe2, Layers3, Boxes, Code2, LayoutDashboard, Sparkles]

  return (
    <>
      <Helmet>
        <title>Ismail Software House | Digital Products & Software</title>
        <meta name="description" content="Ismail Software House designs and builds websites, web apps, mobile apps, internal tools, and ongoing technical support." />
        <link rel="canonical" href={getPublicConfig().siteUrl + '/'} />
      </Helmet>
      <Header />
      <main>
        <section className="hero-section">
          <div className="hero-glow hero-glow-one" />
          <div className="hero-glow hero-glow-two" />
          <div className="hero-inner">
            <div className="hero-copy">
              <div className="eyebrow"><span><Sparkles size={13} /></span> Software, built for the way you work</div>
              <h1>We build digital products that <em>move businesses forward.</em></h1>
              <p>From your first idea to launch and beyond, we design, develop, and operate high-quality digital experiences.</p>
              <div className="hero-actions">
                <Link className="button button-primary" to="/booking">Get a quote <ArrowRight size={17} /></Link>
                <Link className="button button-secondary" to="/work"><Play size={16} fill="currentColor" /> See our work</Link>
              </div>
              <div className="trust-row">
                <span><ShieldCheck size={17} /> Secure by design</span>
                <span><Check size={17} /> Transparent delivery</span>
              </div>
            </div>
            <div className="hero-product"><PortalMockup /></div>
          </div>
        </section>

        <section className="capability-strip" aria-label="Capabilities">
          <span>Strategy</span><i /> <span>Product Design</span><i /> <span>Development</span><i /> <span>Cloud Systems</span><i /> <span>Ongoing Support</span>
        </section>

        <section className="section services-section">
          <div className="section-heading">
            <div><span className="section-kicker">WHAT WE DO</span><h2>One team. <em>Every capability.</em></h2></div>
            <Link to="/services">Explore all services <ArrowRight size={16} /></Link>
          </div>
          <div className="service-grid">
            {servicesQuery.isLoading && <div className="content-state">Loading services...</div>}
            {servicesQuery.isError && <div className="content-state error">Services could not be loaded.</div>}
            {!servicesQuery.isLoading && !servicesQuery.isError && servicesQuery.data?.length === 0 && <div className="content-state">No published services yet.</div>}
            {servicesQuery.data?.slice(0, 6).map((service, index) => {
              const Icon = iconForIndex[index % iconForIndex.length]
              return (
              <Link className="service-card" to={`/services/${String(service.slug)}`} key={String(service.$id)}>
                <span className="service-icon"><Icon size={21} /></span>
                <h3>{String(service.name)}</h3>
                <p>{String(service.summary)}</p>
                <MoveUpRight className="card-arrow" size={18} />
              </Link>
              )
            })}
          </div>
        </section>

        <section className="section process-preview">
          <div className="section-heading centered">
            <div><span className="section-kicker">HOW WE WORK</span><h2>A clear path from <em>idea to impact.</em></h2></div>
          </div>
          <div className="process-line">
            {['Discover', 'Propose', 'Design', 'Build', 'Launch', 'Support'].map((step, index) => (
              <div className="process-step" key={step}>
                <span>{String(index + 1).padStart(2, '0')}</span>
                <div className="process-dot" />
                <strong>{step}</strong>
                <p>{['Shared goals', 'Fixed scope', 'Clear direction', 'Weekly progress', 'Confident release', 'Always improving'][index]}</p>
              </div>
            ))}
          </div>
        </section>

        {faqsQuery.data && faqsQuery.data.length > 0 && (
          <section className="section faq-preview">
            <div className="section-heading centered">
              <div><span className="section-kicker">COMMON QUESTIONS</span><h2>Clear answers, <em>before we begin.</em></h2></div>
            </div>
            <div className="faq-grid">
              {faqsQuery.data.map((faq) => (
                <article className="faq-item" key={String(faq.$id)}>
                  <h2>{String(faq.question)}</h2>
                  <p>{String(faq.answer)}</p>
                </article>
              ))}
            </div>
          </section>
        )}

        <section className="portal-section">
          <div className="portal-copy">
            <span className="section-kicker">THE ISH WORKSPACE</span>
            <h2>Never wonder where your project <em>stands.</em></h2>
            <p>A dedicated client workspace keeps every update, decision, and deadline in one transparent place.</p>
            <ul>
              <li><Check /> Live project progress</li>
              <li><Check /> Approvals and deliverables</li>
              <li><Check /> Budgets and invoices</li>
              <li><Check /> Direct team communication</li>
            </ul>
            <Link className="button button-primary" to="/login">Enter the workspace <ArrowRight size={16} /></Link>
          </div>
          <div className="portal-visual">
            <div className="dashboard-panel">
              <div className="dashboard-head"><span>Project overview</span><b>Website Redesign</b></div>
              <div className="dashboard-progress"><span style={{ width: '68%' }} /></div>
              <div className="dashboard-cards">
                <div><small>HEALTH</small><strong><i /> On track</strong></div>
                <div><small>PROGRESS</small><strong>68%</strong></div>
                <div><small>DUE IN</small><strong>12 days</strong></div>
              </div>
            </div>
          </div>
        </section>

        <section className="section final-cta">
          <div>
            <span className="section-kicker">READY WHEN YOU ARE</span>
            <h2>Let’s build something that <em>works.</em></h2>
          </div>
          <Link className="button button-primary" to="/booking">Book a consultation <ArrowRight size={16} /></Link>
        </section>
      </main>
      <Footer />
    </>
  )
}

function Footer() {
  const work = useQuery({ queryKey: ['public-footer-case-studies'], queryFn: getPublishedCaseStudies })
  return (
    <footer className="site-footer">
      <div className="footer-main">
        <div className="footer-brand"><Brand /><p>Digital products, designed and built for measurable progress.</p></div>
        <div><h3>Company</h3><Link to="/about">About</Link>{work.data && work.data.length > 0 && <Link to="/work">Work</Link>}<Link to="/process">Process</Link></div>
        <div><h3>Services</h3><Link to="/services">Web development</Link><Link to="/services">Web apps</Link><Link to="/services">Product design</Link></div>
        <div><h3>Connect</h3><Link to="/contact">Contact</Link><Link to="/booking">Book a call</Link><Link to="/login">Client login</Link></div>
      </div>
      <div className="footer-bottom"><span>© 2026 Ismail Software House</span><div><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link></div></div>
    </footer>
  )
}

function SetupScreen() {
  const config = getPublicConfig()
  return (
    <main className="setup-screen">
      <span className="section-kicker">INITIAL SETUP REQUIRED</span>
      <h1>Connect Appwrite</h1>
      <p>Missing public environment values:</p>
      <code>{config.missing.join(', ')}</code>
      <p>Copy <code>.env.example</code> to <code>.env</code>, fill the public values, and restart the site. Server secrets belong only in Appwrite Function variables.</p>
    </main>
  )
}

function DatabaseListPage({ title, collection }: { title: string; collection: 'services' | 'plans' | 'posts' | 'caseStudies' }) {
  const queries = {
    services: getPublishedServices,
    plans: getPlans,
    posts: getPublishedPosts,
    caseStudies: getPublishedCaseStudies,
  }
  const query = useQuery({ queryKey: [`public-${collection}`], queryFn: queries[collection] })

  return (
    <>
      <Header />
      <main className="placeholder-page">
        <span className="section-kicker">ISMAIL SOFTWARE HOUSE</span>
        <h1>{title}</h1>
        {query.isLoading && <div className="content-state">Loading...</div>}
        {query.isError && <div className="content-state error">Content could not be loaded.</div>}
        {!query.isLoading && !query.isError && query.data?.length === 0 && <div className="content-state">Nothing published yet.</div>}
        {collection === 'services' && <div className="database-grid">
          {query.data?.map((item) => <Link className="database-card" to={`/services/${String(item.slug)}`} key={String(item.$id)}><h2>{String(item.name)}</h2><p>{String(item.summary)}</p></Link>)}
        </div>}
        {collection === 'plans' && <div className="database-grid">
          {query.data?.map((item) => <article className="database-card" key={String(item.$id)}><h2>{String(item.name)}</h2><p>{String(item.description)}</p><strong>From PKR {Number(item.priceFromPKR).toLocaleString()} / USD {Number(item.priceFromUSD).toLocaleString()}</strong></article>)}
        </div>}
        {collection === 'posts' && <div className="database-grid">
          {query.data?.map((item) => <article className="database-card" key={String(item.$id)}><h2>{String(item.title)}</h2><p>{String(item.excerpt)}</p></article>)}
        </div>}
        {collection === 'caseStudies' && <div className="database-grid">
          {query.data?.map((item) => <article className="database-card" key={String(item.$id)}><h2>{String(item.title)}</h2><p>{String(item.summary)}</p></article>)}
        </div>}
        <Link className="button button-primary" to="/">Back home</Link>
      </main>
      <Footer />
    </>
  )
}

function ServiceDetailPage({ slug }: { slug: string }) {
  const query = useQuery({ queryKey: ['public-service', slug], queryFn: getPublishedServices })
  const item = query.data?.find((service) => String(service.slug) === slug)
  return (
    <>
      <Header />
      <main className="placeholder-page">
        {query.isLoading && <div className="content-state">Loading service...</div>}
        {query.isError && <div className="content-state error">This service could not be loaded.</div>}
        {!query.isLoading && !query.isError && !item && <div className="content-state">This service is not published.</div>}
        {item && <>
          <span className="section-kicker">SERVICE</span>
          <h1>{String(item.name)}</h1>
          <p>{String(item.summary)}</p>
          {String(item.body) && <div className="markdown-content" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(String(item.body).replace(/\n/g, '<br />')) }} />}
          <Link className="button button-primary" to={`/booking?service=${encodeURIComponent(String(item.name))}`}>Get a quote</Link>
        </>}
      </main>
      <Footer />
    </>
  )
}

function StaticPage({ title, scope }: { title: string; scope?: 'home' }) {
  const faqs = useQuery({ queryKey: [`public-faqs-${scope || title}`], queryFn: () => getFaqs(scope || 'home') })
  return (
    <>
      <Header />
      <main className="placeholder-page">
        <span className="section-kicker">ISMAIL SOFTWARE HOUSE</span>
        <h1>{title}</h1>
        {scope && <>
          {faqs.isLoading && <div className="content-state">Loading FAQs...</div>}
          {faqs.data?.map((faq) => <article className="faq-item" key={String(faq.$id)}><h2>{String(faq.question)}</h2><p>{String(faq.answer)}</p></article>)}
          {!faqs.isLoading && faqs.data?.length === 0 && <div className="content-state">No FAQs published yet.</div>}
        </>}
        {!scope && <p>Content for this page is managed in Appwrite.</p>}
        <Link className="button button-primary" to="/">Back home</Link>
      </main>
      <Footer />
    </>
  )
}

function ServiceDetailRoute() {
  const { slug = '' } = useParams()
  return <ServiceDetailPage slug={slug} />
}

function BookingRoute() {
  return <>
    <Helmet><title>Book a Consultation | Ismail Software House</title><meta name="description" content="Share a project brief and book a consultation with our team." /><meta name="robots" content="noindex" /></Helmet>
    <Header />
    <main className="placeholder-page"><BookingPage /></main>
    <Footer />
  </>
}

function BookingConfirmedRoute() {
  return <>
    <Helmet><title>Consultation Booking | Ismail Software House</title><meta name="robots" content="noindex" /></Helmet>
    <Header />
    <main className="placeholder-page"><BookingConfirmedPage /></main>
    <Footer />
  </>
}

function ContactPage() {
  return <>
    <Helmet><title>Contact | Ismail Software House</title><meta name="description" content="Contact the Ismail Software House team about software, design, and support." /></Helmet>
    <Header />
    <main className="placeholder-page"><ContactForm /></main>
    <Footer />
  </>
}

export default function App() {
  const config = getPublicConfig()
  if (config.missing.length > 0) return <SetupScreen />

  return (
    <HelmetProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/services" element={<DatabaseListPage title="Services" collection="services" />} />
          <Route path="/services/:slug" element={<ServiceDetailRoute />} />
          <Route path="/work" element={<DatabaseListPage title="Selected work" collection="caseStudies" />} />
          <Route path="/process" element={<StaticPage title="Our process" />} />
          <Route path="/plans" element={<DatabaseListPage title="Plans" collection="plans" />} />
          <Route path="/insights" element={<DatabaseListPage title="Insights" collection="posts" />} />
          <Route path="/about" element={<StaticPage title="About us" />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/booking" element={<BookingRoute />} />
          <Route path="/booking/confirmed" element={<BookingConfirmedRoute />} />
          <Route path="/request-tracking" element={<ContactTrackingPage />} />
          <Route path="/quote" element={<Navigate to="/booking" replace />} />
          <Route path="/login" element={<StaticPage title="Client login" />} />
          <Route path="/privacy" element={<StaticPage title="Privacy" />} />
          <Route path="/terms" element={<StaticPage title="Terms" />} />
          <Route path="*" element={<StaticPage title="Page not found" />} />
        </Routes>
      </BrowserRouter>
    </HelmetProvider>
  )
}

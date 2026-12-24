import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Helmet, HelmetProvider } from 'react-helmet-async'
import {
  ArrowRight,
  Boxes,
  Check,
  Code2,
  Globe2,
  Layers3,
  LayoutDashboard,
  MoveUpRight,
  Play,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { lazy, Suspense, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getFaqs, getPublishedServices, getPublishedTestimonials } from './services/publicContent'
import type { PublicDocument } from './services/publicContent'
import { getPublicConfig } from './config/env'
import { Footer, Header, PageShell } from './components/SiteLayout'
import './App.css'

const named = <T extends Record<string, React.ComponentType>>(loader: () => Promise<T>, name: keyof T & string) =>
  lazy(async () => ({ default: (await loader())[name] }))
const loadLeads = () => import('./features/leads/LeadCapture')
const loadPages = () => import('./features/pages/ContentPages')
const BookingPage = named(loadLeads, 'BookingPage')
const BookingConfirmedPage = named(loadLeads, 'BookingConfirmedPage')
const ContactForm = named(loadLeads, 'ContactForm')
const ContactTrackingPage = named(loadLeads, 'ContactTrackingPage')
const ServicesPage = named(loadPages, 'ServicesPage')
const ServiceDetailPage = named(loadPages, 'ServiceDetailPage')
const WorkPage = named(loadPages, 'WorkPage')
const WorkDetailPage = named(loadPages, 'WorkDetailPage')
const PlansPage = named(loadPages, 'PlansPage')
const InsightsPage = named(loadPages, 'InsightsPage')
const PostDetailPage = named(loadPages, 'PostDetailPage')
const ProcessPage = named(loadPages, 'ProcessPage')
const AboutPage = named(loadPages, 'AboutPage')
const ClientLoginPage = named(loadPages, 'ClientLoginPage')
const PrivacyPage = named(loadPages, 'PrivacyPage')
const TermsPage = named(loadPages, 'TermsPage')
const NotFoundPage = named(loadPages, 'NotFoundPage')
const AdminPage = lazy(() => import('./features/admin/AdminPage'))

function HomePage() {
  const servicesQuery = useQuery({ queryKey: ['public-services'], queryFn: getPublishedServices })
  const faqsQuery = useQuery({ queryKey: ['public-faqs-home'], queryFn: () => getFaqs('home') })
  const testimonialsQuery = useQuery({ queryKey: ['public-testimonials'], queryFn: getPublishedTestimonials })
  const testimonials = testimonialsQuery.data?.filter((item) => item.verified === true) ?? []
  const iconForIndex = [Globe2, Layers3, Boxes, Code2, LayoutDashboard, Sparkles]

  return (
    <>
      <Helmet>
        <title>Ismail Software House | Digital Products & Software</title>
        <meta name="description" content="Ismail Software House designs and builds websites, web apps, mobile apps, internal tools, and ongoing technical support." />
        <link rel="canonical" href={getPublicConfig().siteUrl + '/'} />
      </Helmet>
      <Header />
      <main id="main-content">
        <section className="hero-section">
          <div className="hero-glow hero-glow-one" />
          <div className="hero-glow hero-glow-two" />
          <div className="hero-inner">
            <div className="hero-copy">
              <div className="eyebrow"><span><Sparkles size={13} /></span> Software, built for the way you work</div>
              <h1>We build digital products that <em>move businesses forward.</em></h1>
              <p>From your first idea to launch and beyond, we design, develop, and operate high-quality digital experiences.</p>
              <div className="hero-actions">
                <Link className="button button-primary" to="/booking">Book a consultation <ArrowRight size={17} /></Link>
                <Link className="button button-secondary" to="/work"><Play size={16} fill="currentColor" /> See our work</Link>
              </div>
              <div className="trust-row">
                <span><ShieldCheck size={17} /> Secure by design</span>
                <span><Check size={17} /> Transparent delivery</span>
              </div>
            </div>
            <div className="hero-product">
              <div className="value-panel" aria-label="How we support software projects">
                <span className="section-kicker">DISCOVERY FIRST</span>
                <h3>A clear plan before work begins.</h3>
                <ul>
                  <li><Check /> Understand the business goal</li>
                  <li><Check /> Confirm scope and priorities</li>
                  <li><Check /> Agree timeline and next steps</li>
                </ul>
              </div>
            </div>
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
              {faqsQuery.data.map((faq: PublicDocument) => (
                <article className="faq-item" key={String(faq.$id)}>
                  <h2>{String(faq.question)}</h2>
                  <p>{String(faq.answer)}</p>
                </article>
              ))}
            </div>
          </section>
        )}

        {testimonials.length > 0 && (
          <section className="section faq-preview">
            <div className="section-heading centered">
              <div><span className="section-kicker">CLIENT WORDS</span><h2>What clients <em>say.</em></h2></div>
            </div>
            <div className="faq-grid">
              {testimonials.slice(0, 4).map((item) => (
                <figure className="faq-item" key={String(item.$id)}>
                  <blockquote style={{ margin: 0 }}><p>{String(item.quote)}</p></blockquote>
                  <figcaption><strong>{String(item.authorName)}</strong>{item.role || item.company ? `, ${[item.role, item.company].filter(Boolean).join(', ')}` : ''}</figcaption>
                </figure>
              ))}
            </div>
          </section>
        )}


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

function SetupScreen() {
  const config = getPublicConfig()
  return (
    <main className="setup-screen">
      <span className="section-kicker">INITIAL SETUP REQUIRED</span>
      <h1>Connect the API</h1>
      <p>Missing frontend environment values:</p>
      <code>{config.missing.join(', ')}</code>
      <p>Copy <code>.env.example</code> to <code>.env</code>, set <code>VITE_API_URL</code>, and restart the site. PostgreSQL and SMTP secrets belong only in server environment variables.</p>
    </main>
  )
}

function RouteManager() {
  const location = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
    const heading = document.querySelector('h1')
    if (heading instanceof HTMLElement) heading.setAttribute('tabindex', '-1')
    if (heading instanceof HTMLElement) heading.focus({ preventScroll: true })
  }, [location.pathname])
  return null
}

function BookingRoute() {
  return (
    <PageShell title="Book a Consultation" path="/booking" noindex description="Share a project brief and book a consultation with our team.">
      <BookingPage />
    </PageShell>
  )
}

function BookingConfirmedRoute() {
  return (
    <PageShell title="Consultation Booking" path="/booking/confirmed" noindex>
      <BookingConfirmedPage />
    </PageShell>
  )
}

function ContactPage() {
  return (
    <PageShell title="Contact" path="/contact" description="Contact the Ismail Software House team about software, design, and support.">
      <ContactForm />
    </PageShell>
  )
}

function TrackingRoute() {
  return (
    <PageShell title="Track your request" path="/request-tracking" noindex>
      <ContactTrackingPage />
    </PageShell>
  )
}

export default function App() {
  const config = getPublicConfig()
  if (config.missing.length > 0) return <SetupScreen />

  return (
    <HelmetProvider>
      <BrowserRouter>
        <RouteManager />
        <a className="skip-link" href="#main-content">Skip to content</a>
        <Suspense fallback={<div className="content-state" style={{ minHeight: '100vh' }}>Loading...</div>}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/services" element={<ServicesPage />} />
            <Route path="/services/:slug" element={<ServiceDetailPage />} />
            <Route path="/work" element={<WorkPage />} />
            <Route path="/work/:slug" element={<WorkDetailPage />} />
            <Route path="/process" element={<ProcessPage />} />
            <Route path="/plans" element={<PlansPage />} />
            <Route path="/insights" element={<InsightsPage />} />
            <Route path="/insights/:slug" element={<PostDetailPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/booking" element={<BookingRoute />} />
            <Route path="/booking/confirmed" element={<BookingConfirmedRoute />} />
            <Route path="/booking/manage" element={<BookingConfirmedRoute />} />
            <Route path="/request-tracking" element={<TrackingRoute />} />
            <Route path="/quote" element={<Navigate to="/booking" replace />} />
            <Route path="/login" element={<ClientLoginPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="/admin/*" element={<AdminPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </HelmetProvider>
  )
}

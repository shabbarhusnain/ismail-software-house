import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  Boxes,
  Check,
  Code2,
  Globe2,
  Layers3,
  LayoutDashboard,
  MoveUpRight,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { lazy, Suspense, useEffect } from 'react'
import { HelmetProvider } from 'react-helmet-async'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Footer, Header, PageShell, SeoHead, WhatsAppButton } from './components/SiteLayout'
import { Accordion, EmptyState, ErrorState, SkeletonGrid } from './components/ui'
import { getPublicConfig } from './config/env'
import { siteInfo } from './config/siteInfo'
import { siteContent } from './content/siteContent'
import {
  getFaqs,
  getPlans,
  getPublishedCaseStudies,
  getPublishedServices,
  getPublishedTestimonials,
} from './services/publicContent'
import type { PublicDocument } from './services/publicContent'
import './App.css'

const named = <T extends Record<string, React.ComponentType>>(loader: () => Promise<T>, name: keyof T & string) =>
  lazy(async () => ({ default: (await loader())[name] }))

const loadLeads = () => import('./features/leads/LeadCapture')
const loadPages = () => import('./features/pages/ContentPages')

const BookingPage = named(loadLeads, 'BookingPage')
const BookingConfirmedPage = named(loadLeads, 'BookingConfirmedPage')
const ContactPageContent = named(loadLeads, 'ContactPageContent')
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
const PrivacyPage = named(loadPages, 'PrivacyPage')
const TermsPage = named(loadPages, 'TermsPage')
const NotFoundPage = named(loadPages, 'NotFoundPage')

const AdminPage = lazy(() => import('./features/admin/AdminPage'))

function HomePage() {
  const config = getPublicConfig()
  const servicesQuery = useQuery({ queryKey: ['public-services'], queryFn: getPublishedServices, staleTime: 5 * 60_000 })
  const plansQuery = useQuery({ queryKey: ['public-plans'], queryFn: getPlans, staleTime: 5 * 60_000 })
  const workQuery = useQuery({ queryKey: ['public-caseStudies'], queryFn: getPublishedCaseStudies, staleTime: 5 * 60_000 })
  const faqsQuery = useQuery({ queryKey: ['public-faqs-home'], queryFn: () => getFaqs('home'), staleTime: 5 * 60_000 })
  const testimonialsQuery = useQuery({ queryKey: ['public-testimonials'], queryFn: getPublishedTestimonials, staleTime: 5 * 60_000 })

  const testimonials = testimonialsQuery.data?.filter((item) => item.verified === true && item.published === true) ?? []
  const featuredWork = workQuery.data?.slice(0, 3) ?? []
  const iconForIndex = [Globe2, Layers3, Boxes, Code2, LayoutDashboard, Sparkles]

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ProfessionalService',
    name: siteContent.brand.name,
    url: config.siteUrl,
    areaServed: ['Pakistan', 'Worldwide'],
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Bhowana, Chiniot',
      addressCountry: 'PK',
    },
    ...(siteInfo.email ? { email: siteInfo.email } : {}),
  }

  return (
    <>
      <SeoHead
        title="Ismail Software House | Websites, Web Apps & Custom Software"
        description="Ismail Software House builds fast websites, web apps, mobile apps, and custom software for local businesses in Pakistan and online clients."
        path="/"
        jsonLd={jsonLd}
      />
      <Header />
      <main id="main-content">
        <section className="hero-section">
          <div className="hero-inner">
            <div className="hero-copy">
              <div className="eyebrow">
                <span aria-hidden="true"><Sparkles size={13} /></span>
                {siteContent.home.eyebrow}
              </div>
              <h1>{siteContent.home.titleLead} <em>{siteContent.home.titleAccent}</em></h1>
              <p>{siteContent.home.subtitle}</p>
              <div className="hero-actions">
                <Link className="button button-primary" to="/booking">
                  {siteContent.home.primaryCta} <ArrowRight size={17} aria-hidden="true" />
                </Link>
                <Link className="button button-secondary" to="/services">
                  {siteContent.home.secondaryCta}
                </Link>
              </div>
              <div className="trust-row">
                {siteContent.home.trustPoints.map((point) => (
                  <span key={point}>
                    {point === 'Mobile-first & secure' ? <ShieldCheck size={16} aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}
                    {point}
                  </span>
                ))}
              </div>
            </div>
            <div className="hero-product">
              <div className="value-panel">
                <span className="section-kicker">DISCOVERY FIRST</span>
                <h2>A clear plan before work begins.</h2>
                <ul>
                  <li><Check size={16} aria-hidden="true" /> Understand the business goal</li>
                  <li><Check size={16} aria-hidden="true" /> Confirm written scope and timeline</li>
                  <li><Check size={16} aria-hidden="true" /> Ship mobile-first, secure software</li>
                  <li><Check size={16} aria-hidden="true" /> Stay available after launch</li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section className="section services-section">
          <div className="section-heading">
            <div>
              <span className="section-kicker">{siteContent.home.servicesKicker}</span>
              <h2>{siteContent.home.servicesTitle} <em>{siteContent.home.servicesAccent}</em></h2>
            </div>
            <Link to="/services">{siteContent.home.servicesLink} <ArrowRight size={16} aria-hidden="true" /></Link>
          </div>
          {servicesQuery.isLoading && <SkeletonGrid count={3} />}
          {servicesQuery.isError && (
            <ErrorState
              message="Services could not be loaded right now. Please try again."
              onRetry={() => void servicesQuery.refetch()}
            />
          )}
          {!servicesQuery.isLoading && !servicesQuery.isError && servicesQuery.data?.length === 0 && (
            <EmptyState title="No services published yet" description="We are updating our service list. Please contact us directly to discuss your project." />
          )}
          {!servicesQuery.isLoading && !servicesQuery.isError && servicesQuery.data && servicesQuery.data.length > 0 && (
            <div className="service-grid">
              {servicesQuery.data.slice(0, 6).map((service, index) => {
                const Icon = iconForIndex[index % iconForIndex.length]
                return (
                  <Link className="service-card" to={`/services/${String(service.slug)}`} key={String(service.$id)}>
                    <span className="service-icon" aria-hidden="true"><Icon size={20} /></span>
                    <h3>{String(service.name)}</h3>
                    <p>{String(service.summary)}</p>
                    <MoveUpRight className="card-arrow" size={18} aria-hidden="true" />
                  </Link>
                )
              })}
            </div>
          )}
        </section>

        <section className="section process-preview">
          <div className="section-heading centered">
            <div>
              <span className="section-kicker">{siteContent.home.howKicker}</span>
              <h2>{siteContent.home.howTitle} <em>{siteContent.home.howAccent}</em></h2>
            </div>
          </div>
          <div className="process-line-4">
            {siteContent.home.howSteps.map(([step, text], index) => (
              <div className="process-step" key={step}>
                <span className="process-num">{String(index + 1).padStart(2, '0')}</span>
                <h3>{step}</h3>
                <p>{text}</p>
              </div>
            ))}
          </div>
          <div className="section-center-link">
            <Link className="button button-secondary" to="/process">
              See all six delivery phases <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </section>

        <section className="section why-section">
          <div className="section-heading centered">
            <div>
              <span className="section-kicker">{siteContent.home.whyKicker}</span>
              <h2>{siteContent.home.whyTitle} <em>{siteContent.home.whyAccent}</em></h2>
            </div>
          </div>
          <div className="why-grid">
            {siteContent.home.whyPoints.map(([title, body]) => (
              <article className="why-card" key={title}>
                <h3>{title}</h3>
                <p>{body}</p>
              </article>
            ))}
          </div>
        </section>

        {plansQuery.data && plansQuery.data.length > 0 && (
          <section className="section plans-preview">
            <div className="section-heading">
              <div>
                <span className="section-kicker">{siteContent.home.plansKicker}</span>
                <h2>{siteContent.home.plansTitle} <em>{siteContent.home.plansAccent}</em></h2>
              </div>
              <Link to="/plans">Compare plans <ArrowRight size={16} aria-hidden="true" /></Link>
            </div>
            <div className="plans-teaser-grid">
              {plansQuery.data.slice(0, 3).map((plan) => {
                const hasPkr = typeof plan.priceFromPKR === 'number'
                const hasUsd = typeof plan.priceFromUSD === 'number'
                return (
                  <article className="pg-card" key={String(plan.$id)}>
                    <h3>{String(plan.name)}</h3>
                    <p>{String(plan.description)}</p>
                    <strong className="plan-price">
                      {hasPkr
                        ? `From PKR ${Number(plan.priceFromPKR).toLocaleString()}`
                        : 'Custom quote'}
                      {hasPkr && hasUsd && <small> / USD {Number(plan.priceFromUSD).toLocaleString()}</small>}
                    </strong>
                    <Link className="pg-more" to={`/booking?service=${encodeURIComponent(String(plan.name))}`}>
                      Discuss this plan <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                  </article>
                )
              })}
            </div>
            <p className="plans-note">{siteContent.home.plansNote}</p>
          </section>
        )}

        <section className="section work-preview">
          <div className="section-heading">
            <div>
              <span className="section-kicker">{siteContent.home.workKicker}</span>
              <h2>{siteContent.home.workTitle} <em>{siteContent.home.workAccent}</em></h2>
            </div>
            {featuredWork.length > 0 && (
              <Link to="/work">View all work <ArrowRight size={16} aria-hidden="true" /></Link>
            )}
          </div>
          {featuredWork.length > 0 ? (
            <div className="service-grid">
              {featuredWork.map((study) => (
                <Link className="pg-card" to={`/work/${String(study.slug)}`} key={String(study.$id)}>
                  <small className="pg-eyebrow">
                    {study.kind === 'own_project' ? 'Our own project' : String(study.clientName || 'Client project')}
                  </small>
                  <h3>{String(study.title)}</h3>
                  <p>{String(study.summary)}</p>
                  <span className="pg-more">Read case study <ArrowRight size={15} aria-hidden="true" /></span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="honest-line">{siteContent.home.workEmpty}</p>
          )}
        </section>

        {faqsQuery.data && faqsQuery.data.length > 0 && (
          <section className="section faq-preview">
            <div className="section-heading centered">
              <div>
                <span className="section-kicker">{siteContent.home.faqKicker}</span>
                <h2>{siteContent.home.faqTitle} <em>{siteContent.home.faqAccent}</em></h2>
              </div>
            </div>
            <div className="faq-wrap">
              <Accordion
                items={faqsQuery.data.map((faq: PublicDocument) => ({
                  id: String(faq.$id),
                  question: String(faq.question),
                  answer: String(faq.answer),
                }))}
              />
            </div>
          </section>
        )}

        {testimonials.length > 0 && (
          <section className="section">
            <div className="section-heading centered">
              <div>
                <span className="section-kicker">CLIENT WORDS</span>
                <h2>What clients <em>say.</em></h2>
              </div>
            </div>
            <div className="faq-grid">
              {testimonials.slice(0, 4).map((item) => (
                <figure className="pg-card testimonial-card" key={String(item.$id)}>
                  <blockquote><p>{String(item.quote)}</p></blockquote>
                  <figcaption>
                    <strong>{String(item.authorName)}</strong>
                    {item.role || item.company ? ` — ${[item.role, item.company].filter(Boolean).join(', ')}` : ''}
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        )}

        <section className="section final-cta">
          <div>
            <span className="section-kicker">{siteContent.home.finalKicker}</span>
            <h2>{siteContent.home.finalTitle} <em>{siteContent.home.finalAccent}</em></h2>
          </div>
          <div className="final-cta-actions">
            <Link className="button button-primary" to="/booking">
              {siteContent.home.primaryCta} <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link className="button button-secondary" to="/contact">
              Send a message
            </Link>
          </div>
        </section>
      </main>
      <Footer />
      <WhatsAppButton />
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
      <p>Copy <code>.env.example</code> to <code>.env</code>, set <code>VITE_API_URL</code>, and restart the site.</p>
    </main>
  )
}

function RouteManager() {
  const location = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
    const timer = window.setTimeout(() => {
      const heading = document.querySelector('h1')
      if (heading instanceof HTMLElement) {
        heading.setAttribute('tabindex', '-1')
        heading.focus({ preventScroll: true })
      }
    }, 30)
    return () => window.clearTimeout(timer)
  }, [location.pathname])
  return null
}

function BookingRoute() {
  return (
    <PageShell title="Book a consultation" path="/booking" description="Share a short project brief and book a free discovery consultation with Ismail Software House.">
      <BookingPage />
    </PageShell>
  )
}

function BookingConfirmedRoute() {
  return (
    <PageShell title="Manage consultation" path="/booking/manage" noindex>
      <BookingConfirmedPage />
    </PageShell>
  )
}

function ContactRoute() {
  return (
    <PageShell title="Contact" path="/contact" description="Contact Ismail Software House about websites, web apps, mobile apps, and custom software.">
      <ContactPageContent />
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
        <a className="skip-link" href="#main-content">{siteContent.nav.skipToContent}</a>
        <Suspense fallback={<div className="route-loading" role="status">{siteContent.states.loading}</div>}>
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
            <Route path="/contact" element={<ContactRoute />} />
            <Route path="/booking" element={<BookingRoute />} />
            <Route path="/booking/confirmed" element={<BookingConfirmedRoute />} />
            <Route path="/booking/manage" element={<BookingConfirmedRoute />} />
            <Route path="/request-tracking" element={<TrackingRoute />} />
            <Route path="/quote" element={<Navigate to="/booking" replace />} />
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

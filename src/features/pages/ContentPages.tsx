import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Check, Clock, Mail, MapPin, MessageCircle } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { PageShell } from '../../components/SiteLayout'
import { Accordion, EmptyState, ErrorState, SkeletonGrid } from '../../components/ui'
import { getPublicConfig } from '../../config/env'
import { siteInfo, whatsappLink } from '../../config/siteInfo'
import {
  getCaseStudyBySlug,
  getFaqs,
  getPlans,
  getPostBySlug,
  getPublishedCaseStudies,
  getPublishedPosts,
  getPublishedServices,
  getServiceBySlug,
} from '../../services/publicContent'
import type { PublicDocument } from '../../services/publicContent'
import './pages.css'

const asList = (value: unknown): string[] => (Array.isArray(value) ? value.map(String).filter(Boolean) : [])
const asText = (value: unknown): string => (typeof value === 'string' ? value : '')

function readingMinutes(text: string) {
  const words = text.trim().split(/\s+/).filter(Boolean).length
  return Math.max(1, Math.ceil(words / 200))
}

function Paragraphs({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/).map((block) => block.trim()).filter(Boolean)
  return (
    <div className="pg-prose">
      {blocks.map((block, index) => (
        <p key={index}>{block}</p>
      ))}
    </div>
  )
}

function PageHead({ kicker, title, intro }: { kicker: string; title: React.ReactNode; intro?: string }) {
  return (
    <header className="pg-head">
      <span className="section-kicker">{kicker}</span>
      <h1>{title}</h1>
      {intro && <p>{intro}</p>}
    </header>
  )
}

function BookCta({ title = 'Have a project in mind?' }: { title?: string }) {
  return (
    <section className="pg-cta">
      <h2>{title}</h2>
      <p>Book a free discovery consultation and we will tell you honestly what is needed and what it will take.</p>
      <div className="pg-cta-actions">
        <Link className="button button-primary" to="/booking">
          Book a consultation <ArrowRight size={16} aria-hidden="true" />
        </Link>
        <Link className="button button-secondary" to="/contact">
          Ask a question
        </Link>
      </div>
    </section>
  )
}

/* ---------- Services ---------- */
export function ServicesPage() {
  const query = useQuery({ queryKey: ['public-services'], queryFn: getPublishedServices, staleTime: 5 * 60_000 })
  return (
    <PageShell
      title="Services"
      path="/services"
      description="Websites, web apps, mobile apps, backend systems, custom software, design, and ongoing support from Ismail Software House."
    >
      <PageHead
        kicker="WHAT WE DO"
        title={<>Services built around <em>your goals.</em></>}
        intro="Pick one service or combine several. Every project starts with a conversation about what you actually need."
      />
      {query.isLoading && <SkeletonGrid count={6} />}
      {query.isError && (
        <ErrorState
          message="Services could not be loaded right now. Please try again."
          onRetry={() => void query.refetch()}
        />
      )}
      {!query.isLoading && !query.isError && query.data?.length === 0 && (
        <EmptyState title="No services published yet" description="We are updating our service catalog. Contact us directly to discuss your project." />
      )}
      {!query.isLoading && !query.isError && query.data && query.data.length > 0 && (
        <div className="pg-grid">
          {query.data.map((service) => {
            const deliverables = asList(service.deliverables)
            return (
              <Link className="pg-card" to={`/services/${asText(service.slug)}`} key={service.$id}>
                <h2>{asText(service.name)}</h2>
                <p>{asText(service.summary)}</p>
                {deliverables.length > 0 && (
                  <ul className="pg-chips">{deliverables.map((item) => <li key={item}>{item}</li>)}</ul>
                )}
                <span className="pg-more">Learn more <ArrowRight size={15} aria-hidden="true" /></span>
              </Link>
            )
          })}
        </div>
      )}
      <BookCta />
    </PageShell>
  )
}

export function ServiceDetailPage() {
  const { slug = '' } = useParams()
  const query = useQuery({
    queryKey: ['public-service', slug],
    queryFn: () => getServiceBySlug(slug),
    staleTime: 5 * 60_000,
    enabled: Boolean(slug),
  })
  const item = query.data
  const deliverables = asList(item?.deliverables)
  const tech = asList(item?.techTags)

  return (
    <PageShell
      title={item ? asText(item.name) : 'Service'}
      path={`/services/${slug}`}
      description={item ? asText(item.summary) : undefined}
      noindex={!query.isLoading && !item}
    >
      {query.isLoading && <SkeletonGrid count={1} />}
      {query.isError && (
        <ErrorState
          message="This service could not be loaded right now."
          onRetry={() => void query.refetch()}
        />
      )}
      {!query.isLoading && !query.isError && !item && (
        <div className="pg-narrow">
          <PageHead kicker="SERVICE" title="Service not found" intro="This service is not published or the link is wrong." />
          <Link className="button button-primary" to="/services">See all services</Link>
        </div>
      )}
      {item && (
        <article className="pg-narrow">
          <PageHead kicker="SERVICE" title={asText(item.name)} intro={asText(item.summary)} />
          <div className="pg-detail-cols">
            {deliverables.length > 0 && (
              <section>
                <h2>What you get</h2>
                <ul className="pg-checks">
                  {deliverables.map((d) => <li key={d}><Check size={16} aria-hidden="true" /> {d}</li>)}
                </ul>
              </section>
            )}
            <section>
              <h2>Details</h2>
              {asText(item.timelineRange) && (
                <p className="pg-fact"><Clock size={16} aria-hidden="true" /> {asText(item.timelineRange)}</p>
              )}
              {tech.length > 0 && (
                <ul className="pg-chips">{tech.map((t) => <li key={t}>{t}</li>)}</ul>
              )}
            </section>
          </div>
          {asText(item.body) && <Paragraphs text={asText(item.body)} />}
          <div className="pg-cta-inline">
            <Link className="button button-primary" to={`/booking?service=${encodeURIComponent(asText(item.name))}`}>
              Get a quote <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link className="button button-secondary" to="/services">All services</Link>
          </div>
        </article>
      )}
    </PageShell>
  )
}

/* ---------- Work ---------- */
export function WorkPage() {
  const query = useQuery({ queryKey: ['public-caseStudies'], queryFn: getPublishedCaseStudies, staleTime: 5 * 60_000 })
  return (
    <PageShell
      title="Selected work"
      path="/work"
      description="Published projects and software built by Ismail Software House."
    >
      <PageHead
        kicker="OUR WORK"
        title={<>Selected <em>work.</em></>}
        intro="Only real projects approved for publishing are listed here. Personal builds are clearly labelled as our own project."
      />
      {query.isLoading && <SkeletonGrid count={2} />}
      {query.isError && (
        <ErrorState
          message="Work samples could not be loaded right now."
          onRetry={() => void query.refetch()}
        />
      )}
      {!query.isLoading && !query.isError && query.data?.length === 0 && (
        <EmptyState
          title="No published case studies yet"
          description="We never show invented client logos or sample projects. Book a consultation if you would like to discuss relevant experience."
          action={<Link className="button button-primary" to="/booking">Book a consultation</Link>}
        />
      )}
      {!query.isLoading && !query.isError && query.data && query.data.length > 0 && (
        <div className="pg-grid">
          {query.data.map((study) => {
            const stack = asList(study.stack)
            const isOwn = study.kind === 'own_project'
            return (
              <Link className="pg-card" to={`/work/${asText(study.slug)}`} key={study.$id}>
                <small className="pg-eyebrow">
                  {isOwn ? 'Our own project' : asText(study.clientName) || 'Client project'}
                </small>
                <h2>{asText(study.title)}</h2>
                <p>{asText(study.summary)}</p>
                {stack.length > 0 && (
                  <ul className="pg-chips">{stack.map((s) => <li key={s}>{s}</li>)}</ul>
                )}
                <span className="pg-more">Read case study <ArrowRight size={15} aria-hidden="true" /></span>
              </Link>
            )
          })}
        </div>
      )}
    </PageShell>
  )
}

export function WorkDetailPage() {
  const { slug = '' } = useParams()
  const query = useQuery({
    queryKey: ['public-case-study', slug],
    queryFn: () => getCaseStudyBySlug(slug),
    staleTime: 5 * 60_000,
    enabled: Boolean(slug),
  })
  const study: PublicDocument | null | undefined = query.data
  const results = asList(study?.results)
  const stack = asList(study?.stack)
  const isOwn = study?.kind === 'own_project'

  return (
    <PageShell
      title={study ? asText(study.title) : 'Case study'}
      path={`/work/${slug}`}
      description={study ? asText(study.summary) : undefined}
      noindex={!query.isLoading && !study}
    >
      {query.isLoading && <SkeletonGrid count={1} />}
      {query.isError && (
        <ErrorState
          message="This case study could not be loaded right now."
          onRetry={() => void query.refetch()}
        />
      )}
      {!query.isLoading && !query.isError && !study && (
        <div className="pg-narrow">
          <PageHead kicker="CASE STUDY" title="Case study not found" intro="This case study is not published or the link is wrong." />
          <Link className="button button-primary" to="/work">Back to our work</Link>
        </div>
      )}
      {study && (
        <article className="pg-narrow">
          <PageHead
            kicker={isOwn ? 'OUR OWN PROJECT' : (asText(study.clientName).toUpperCase() || 'CASE STUDY')}
            title={asText(study.title)}
            intro={asText(study.summary)}
          />
          {asText(study.challenge) && <section><h2>The challenge</h2><Paragraphs text={asText(study.challenge)} /></section>}
          {asText(study.solution) && <section><h2>What we built</h2><Paragraphs text={asText(study.solution)} /></section>}
          {results.length > 0 && (
            <section>
              <h2>Results</h2>
              <ul className="pg-checks">{results.map((r) => <li key={r}><Check size={16} aria-hidden="true" /> {r}</li>)}</ul>
            </section>
          )}
          <div className="pg-facts">
            {asText(study.duration) && <p className="pg-fact"><Clock size={16} aria-hidden="true" /> {asText(study.duration)}</p>}
            {stack.length > 0 && <ul className="pg-chips">{stack.map((s) => <li key={s}>{s}</li>)}</ul>}
          </div>
          <BookCta title="Want to build something similar?" />
        </article>
      )}
    </PageShell>
  )
}

/* ---------- Plans ---------- */
export function PlansPage() {
  const query = useQuery({ queryKey: ['public-plans'], queryFn: getPlans, staleTime: 5 * 60_000 })
  return (
    <PageShell
      title="Plans"
      path="/plans"
      description="Fixed project, monthly retainer, and maintenance starting prices from Ismail Software House."
    >
      <PageHead
        kicker="PLANS"
        title={<>Simple ways to <em>work together.</em></>}
        intro="Starting prices only. The final cost is confirmed in a written proposal after discovery."
      />
      {query.isLoading && <SkeletonGrid count={3} />}
      {query.isError && (
        <ErrorState
          message="Plans could not be loaded right now."
          onRetry={() => void query.refetch()}
        />
      )}
      {!query.isLoading && !query.isError && query.data?.length === 0 && (
        <EmptyState title="Plans are being updated" description="Book a free consultation and we will share a tailored written quote." />
      )}
      {!query.isLoading && !query.isError && query.data && query.data.length > 0 && (
        <div className="pg-grid pg-grid-3">
          {query.data.map((plan) => {
            const features = asList(plan.features)
            const hasPkr = typeof plan.priceFromPKR === 'number'
            const hasUsd = typeof plan.priceFromUSD === 'number'
            return (
              <article className="pg-card pg-plan" key={plan.$id}>
                <h2>{asText(plan.name)}</h2>
                <p>{asText(plan.description)}</p>
                <strong className="pg-price">
                  {hasPkr ? `From PKR ${Number(plan.priceFromPKR).toLocaleString()}` : 'Custom quote'}
                  {hasPkr && hasUsd && <small> / USD {Number(plan.priceFromUSD).toLocaleString()}</small>}
                </strong>
                {features.length > 0 && (
                  <ul className="pg-checks">{features.map((f) => <li key={f}><Check size={16} aria-hidden="true" /> {f}</li>)}</ul>
                )}
                <Link className="button button-secondary" to={`/booking?service=${encodeURIComponent(asText(plan.name))}`}>
                  Discuss this plan
                </Link>
              </article>
            )
          })}
        </div>
      )}
      <BookCta />
    </PageShell>
  )
}

/* ---------- Insights ---------- */
function formatDate(value: unknown) {
  const date = new Date(asText(value))
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}

export function InsightsPage() {
  const query = useQuery({ queryKey: ['public-posts'], queryFn: getPublishedPosts, staleTime: 5 * 60_000 })
  const posts = query.data ?? []
  return (
    <PageShell
      title="Insights"
      path="/insights"
      description="Practical writing on websites, software, and running a digital business."
    >
      <PageHead
        kicker="INSIGHTS"
        title={<>Notes from <em>the workshop.</em></>}
        intro="Plain-language writing on building, launching, and maintaining reliable software."
      />
      {query.isLoading && <SkeletonGrid count={2} />}
      {query.isError && (
        <ErrorState
          message="Articles could not be loaded right now."
          onRetry={() => void query.refetch()}
        />
      )}
      {!query.isLoading && !query.isError && posts.length === 0 && (
        <EmptyState
          title="No articles published yet"
          description="We publish practical notes when we have something genuinely useful to share."
        />
      )}
      {!query.isLoading && !query.isError && posts.length > 0 && (
        <div className="pg-grid">
          {posts.map((post) => {
            const tags = asList(post.tags)
            const mins = readingMinutes(`${asText(post.excerpt)} ${asText(post.body)}`)
            return (
              <Link className="pg-card" to={`/insights/${asText(post.slug)}`} key={post.$id}>
                <small className="pg-eyebrow">
                  {[formatDate(post.publishedAt), `${mins} min read`].filter(Boolean).join(' · ')}
                </small>
                <h2>{asText(post.title)}</h2>
                <p>{asText(post.excerpt)}</p>
                {tags.length > 0 && <ul className="pg-chips">{tags.map((t) => <li key={t}>{t}</li>)}</ul>}
                <span className="pg-more">Read article <ArrowRight size={15} aria-hidden="true" /></span>
              </Link>
            )
          })}
        </div>
      )}
    </PageShell>
  )
}

export function PostDetailPage() {
  const { slug = '' } = useParams()
  const config = getPublicConfig()
  const query = useQuery({
    queryKey: ['public-post', slug],
    queryFn: () => getPostBySlug(slug),
    staleTime: 5 * 60_000,
    enabled: Boolean(slug),
  })
  const post = query.data
  const tags = asList(post?.tags)
  const mins = post ? readingMinutes(asText(post.body)) : 1

  const jsonLd = post ? {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: asText(post.title),
    description: asText(post.seoDescription) || asText(post.excerpt),
    datePublished: asText(post.publishedAt) || undefined,
    author: { '@type': 'Organization', name: 'Ismail Software House' },
    publisher: { '@type': 'Organization', name: 'Ismail Software House', url: config.siteUrl },
  } : undefined

  return (
    <PageShell
      title={post ? asText(post.seoTitle) || asText(post.title) : 'Article'}
      path={`/insights/${slug}`}
      description={post ? asText(post.seoDescription) || asText(post.excerpt) : undefined}
      noindex={!query.isLoading && !post}
      jsonLd={jsonLd}
    >
      {query.isLoading && <SkeletonGrid count={1} />}
      {query.isError && (
        <ErrorState
          message="This article could not be loaded right now."
          onRetry={() => void query.refetch()}
        />
      )}
      {!query.isLoading && !query.isError && !post && (
        <div className="pg-narrow">
          <PageHead kicker="INSIGHTS" title="Article not found" intro="This article is not published or the link is wrong." />
          <Link className="button button-primary" to="/insights">Back to insights</Link>
        </div>
      )}
      {post && (
        <article className="pg-narrow">
          <PageHead
            kicker={[formatDate(post.publishedAt).toUpperCase(), `${mins} MIN READ`].filter(Boolean).join(' · ') || 'ARTICLE'}
            title={asText(post.title)}
            intro={asText(post.excerpt)}
          />
          <Paragraphs text={asText(post.body)} />
          {tags.length > 0 && <ul className="pg-chips">{tags.map((t) => <li key={t}>{t}</li>)}</ul>}
          <BookCta />
        </article>
      )}
    </PageShell>
  )
}

/* ---------- Process ---------- */
const phases = [
  ['Discover', 'We listen first. In a free consultation we learn about your business, your customers, and the problem you want solved.', ['A clear picture of your goals', 'Honest advice on what is worth building', 'A recommended next step']],
  ['Propose', 'You receive a written proposal with the scope, timeline, and cost so there are no surprises later.', ['Defined scope and deliverables', 'Milestone plan', 'Fixed price or clear estimate']],
  ['Design', 'We shape the structure and look of the product and agree on the direction with you before building.', ['Page or screen layouts', 'Visual style', 'Your feedback and approval']],
  ['Build', 'We develop in small steps and share progress regularly so you can see the work take shape.', ['Regular progress updates', 'Testing as we go', 'Changes handled openly']],
  ['Launch', 'We test everything, put it live, and make sure it works smoothly on phones and desktops.', ['Final checks', 'Deployment', 'Handover and walkthrough']],
  ['Support', 'After launch we stay available for fixes, updates, and improvements.', ['Bug fixes', 'Updates and improvements', 'Optional maintenance plan']],
] as const

export function ProcessPage() {
  return (
    <PageShell
      title="Our process"
      path="/process"
      description="How Ismail Software House takes a project from first conversation to launch and support."
    >
      <PageHead
        kicker="HOW WE WORK"
        title={<>A clear path from <em>idea to launch.</em></>}
        intro="Six steps, the same every time, so you always know where your project stands."
      />
      <ol className="pg-steps">
        {phases.map(([name, text, points], index) => (
          <li key={name}>
            <span className="pg-step-no">{String(index + 1).padStart(2, '0')}</span>
            <div>
              <h2>{name}</h2>
              <p>{text}</p>
              <ul className="pg-checks">{points.map((point) => <li key={point}><Check size={16} aria-hidden="true" /> {point}</li>)}</ul>
            </div>
          </li>
        ))}
      </ol>
      <BookCta title="Ready for step one?" />
    </PageShell>
  )
}

/* ---------- About ---------- */
const values = [
  ['Plain talk', 'We explain things in simple words and tell you honestly what you need and what you do not.'],
  ['Built to last', 'We write clean, maintainable software so your product keeps working and can grow.'],
  ['Clear commitments', 'Scope, timeline, and cost are agreed in writing before work begins.'],
  ['Direct support', 'You get regular updates and a real person to talk to, before and after launch.'],
] as const

export function AboutPage() {
  const config = getPublicConfig()
  const whatsapp = whatsappLink('Hello Ismail Software House, I would like to discuss a project.')
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ProfessionalService',
    name: 'Ismail Software House',
    url: config.siteUrl,
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Bhowana, Chiniot',
      addressCountry: 'PK',
    },
  }
  return (
    <PageShell
      title="About us"
      path="/about"
      description="Ismail Software House is a software studio in Bhowana, Chiniot building websites, web apps, and mobile apps."
      jsonLd={jsonLd}
    >
      <PageHead
        kicker="ABOUT US"
        title={<>A software studio that <em>listens first.</em></>}
        intro="Ismail Software House builds websites, web and mobile applications, and custom software for businesses that want to work smarter online."
      />
      <div className="pg-narrow pg-left">
        <Paragraphs
          text={`We are based in ${siteInfo.location}. We work with local shops, schools, clinics, and growing businesses, and with clients online.\n\nOur work covers business websites, web apps, management systems, mobile apps, and the backend systems behind them. We keep teams small and communication direct, so the person you talk to is the person building your product.`}
        />
        <h2>What we value</h2>
        <div className="pg-grid">
          {values.map(([title, text]) => (
            <article className="pg-card" key={title}>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
        <h2>How to reach us</h2>
        <ul className="pg-contact">
          <li><MapPin size={17} aria-hidden="true" /> {siteInfo.location}</li>
          <li><Clock size={17} aria-hidden="true" /> {siteInfo.hours}</li>
          {siteInfo.email && <li><Mail size={17} aria-hidden="true" /> <a href={`mailto:${siteInfo.email}`}>{siteInfo.email}</a></li>}
          {whatsapp && <li><MessageCircle size={17} aria-hidden="true" /> <a href={whatsapp} target="_blank" rel="noopener noreferrer">Chat on WhatsApp</a></li>}
        </ul>
      </div>
      <BookCta title="Let us talk about your project" />
    </PageShell>
  )
}

/* ---------- FAQ block ---------- */
export function FaqAccordionBlock({ scope = 'home' }: { scope?: 'home' | 'booking' | 'general' }) {
  const query = useQuery({ queryKey: [`public-faqs-${scope}`], queryFn: () => getFaqs(scope), staleTime: 5 * 60_000 })
  if (!query.data || query.data.length === 0) return null
  return (
    <Accordion
      items={query.data.map((faq: PublicDocument) => ({
        id: String(faq.$id),
        question: asText(faq.question),
        answer: asText(faq.answer),
      }))}
    />
  )
}

/* ---------- Legal ---------- */
const updated = '25 December 2026'

export function PrivacyPage() {
  return (
    <PageShell
      title="Privacy policy"
      path="/privacy"
      description="How Ismail Software House collects, stores, and uses information submitted through this website."
    >
      <article className="pg-legal">
        <PageHead kicker="LEGAL" title="Privacy policy" intro={`Last updated ${updated}`} />
        <h2>What we collect</h2>
        <p>When you use our contact form or book a consultation, we collect the details you enter: your name, email address, phone number (optional), company (optional), your message or project brief, optional budget range, and the date and time you choose for a meeting.</p>
        <h2>How we use it</h2>
        <p>We use this information only to reply to you, prepare for and hold your consultation, send confirmations, reminders, or cancellation notices, and follow up on your enquiry. We do not sell your personal information or run third-party ad trackers.</p>
        <h2>Where it is processed and stored</h2>
        <p>This website frontend is hosted on Cloudflare Pages. Our API runs on Render and stores enquiries and bookings in a Neon PostgreSQL database accessible only to the owner. Transactional emails are delivered through Brevo&apos;s HTTPS email API. Video consultations use a private, randomly named Jitsi Meet link generated for your booking.</p>
        <h2>Spam protection and logs</h2>
        <p>To prevent abuse, our forms use a hidden honeypot field, a minimum submission time check, and rate limiting. We store one-way cryptographic hashes (never raw values) of network addresses and browser user agents for abuse protection. Server logs exclude personal details such as emails, phone numbers, and message bodies.</p>
        <h2>How long we keep it</h2>
        <p>We keep enquiry and booking records for up to 24 months unless needed for an active project. Records older than 24 months can be permanently deleted via our retention cleanup process.</p>
        <h2>Your choices</h2>
        <p>You may ask to see, correct, or delete the information we hold about you by contacting us{siteInfo.email ? <> at <a href={`mailto:${siteInfo.email}`}>{siteInfo.email}</a></> : <> through our <Link to="/contact">contact page</Link></>}.</p>
        <h2>Changes</h2>
        <p>If we change this policy, we will update the date above.</p>
      </article>
    </PageShell>
  )
}

export function TermsPage() {
  return (
    <PageShell title="Terms of use" path="/terms" description="Terms for using the Ismail Software House website.">
      <article className="pg-legal">
        <PageHead kicker="LEGAL" title="Terms of use" intro={`Last updated ${updated}`} />
        <h2>Using this website</h2>
        <p>This website provides information about Ismail Software House and lets you contact us or book a consultation. Please use it lawfully and do not attempt to disrupt it, overload it, or access restricted areas.</p>
        <h2>Enquiries and consultations</h2>
        <p>Submitting a form or booking a consultation does not create a contract for project work. Prices shown on the Plans page are starting prices only.</p>
        <h2>Project work</h2>
        <p>Scope, price, timeline, payment schedule, and ownership of deliverables are set out in a written proposal agreed by both sides before work begins. That written proposal takes priority over general text on this website.</p>
        <h2>Accuracy</h2>
        <p>We try to keep information accurate and current, but we do not guarantee that every page is free of errors.</p>
        <h2>Liability</h2>
        <p>The website is provided as is. To the extent permitted by law, we are not responsible for losses arising from your use of this website.</p>
        <h2>Contact</h2>
        <p>Questions about these terms can be sent through our <Link to="/contact">contact page</Link>.</p>
      </article>
    </PageShell>
  )
}

/* ---------- 404 ---------- */
export function NotFoundPage() {
  return (
    <PageShell title="Page not found" noindex>
      <div className="pg-narrow pg-center">
        <PageHead kicker="404" title="Page not found" intro="The page you are looking for does not exist or has moved." />
        <div className="pg-cta-actions">
          <Link className="button button-primary" to="/">Back home</Link>
          <Link className="button button-secondary" to="/services">Explore services</Link>
          <Link className="button button-secondary" to="/contact">Contact us</Link>
        </div>
      </div>
    </PageShell>
  )
}

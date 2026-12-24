import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Check, Clock, Mail, MapPin, MessageCircle } from 'lucide-react'
import { PageShell } from '../../components/SiteLayout'
import { siteInfo, whatsappLink } from '../../config/siteInfo'
import {
  getCaseStudyBySlug,
  getFaqs,
  getPlans,
  getPostBySlug,
  getPublishedCaseStudies,
  getPublishedPosts,
  getPublishedServices,
} from '../../services/publicContent'
import type { PublicDocument } from '../../services/publicContent'
import './pages.css'

const asList = (value: unknown): string[] => (Array.isArray(value) ? value.map(String).filter(Boolean) : [])
const asText = (value: unknown): string => (typeof value === 'string' ? value : '')

function Paragraphs({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/).map((block) => block.trim()).filter(Boolean)
  return <div className="pg-prose">{blocks.map((block, index) => <p key={index}>{block}</p>)}</div>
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

function QueryState({ query, empty }: { query: { isLoading: boolean; isError: boolean; data?: unknown[] }; empty: string }) {
  if (query.isLoading) return <div className="content-state">Loading...</div>
  if (query.isError) return <div className="content-state error">This content could not be loaded. Please try again shortly.</div>
  if (query.data && query.data.length === 0) return <div className="content-state">{empty}</div>
  return null
}

function BookCta({ title = 'Have a project in mind?' }: { title?: string }) {
  return (
    <section className="pg-cta">
      <h2>{title}</h2>
      <p>Book a free discovery consultation and we will tell you honestly what is needed and what it will take.</p>
      <div className="pg-cta-actions">
        <Link className="button button-primary" to="/booking">Book a consultation <ArrowRight size={16} /></Link>
        <Link className="button button-secondary" to="/contact">Ask a question</Link>
      </div>
    </section>
  )
}

/* ---------- Services ---------- */
export function ServicesPage() {
  const query = useQuery({ queryKey: ['public-services'], queryFn: getPublishedServices })
  return (
    <PageShell title="Services" path="/services" description="Websites, web apps, mobile apps, backend systems, internal tools, design and ongoing support from Ismail Software House.">
      <PageHead kicker="WHAT WE DO" title={<>Services built around <em>your goals.</em></>} intro="Pick one service or combine several. Every project starts with a conversation about what you actually need." />
      <QueryState query={query} empty="Services will be published here soon." />
      <div className="pg-grid">
        {query.data?.map((service) => {
          const deliverables = asList(service.deliverables)
          return (
            <Link className="pg-card" to={`/services/${asText(service.slug)}`} key={service.$id}>
              <h2>{asText(service.name)}</h2>
              <p>{asText(service.summary)}</p>
              {deliverables.length > 0 && <ul className="pg-chips">{deliverables.map((item) => <li key={item}>{item}</li>)}</ul>}
              <span className="pg-more">Learn more <ArrowRight size={15} /></span>
            </Link>
          )
        })}
      </div>
      <BookCta />
    </PageShell>
  )
}

export function ServiceDetailPage() {
  const { slug = '' } = useParams()
  const query = useQuery({ queryKey: ['public-services'], queryFn: getPublishedServices })
  const item = query.data?.find((service) => asText(service.slug) === slug)
  const deliverables = asList(item?.deliverables)
  const tech = asList(item?.techTags)
  return (
    <PageShell title={item ? asText(item.name) : 'Service'} path={`/services/${slug}`} description={item ? asText(item.summary) : undefined} noindex={!item}>
      {query.isLoading && <div className="content-state">Loading service...</div>}
      {query.isError && <div className="content-state error">This service could not be loaded.</div>}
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
                <ul className="pg-checks">{deliverables.map((d) => <li key={d}><Check size={16} /> {d}</li>)}</ul>
              </section>
            )}
            <section>
              <h2>Details</h2>
              {asText(item.timelineRange) && <p className="pg-fact"><Clock size={16} /> {asText(item.timelineRange)}</p>}
              {tech.length > 0 && <ul className="pg-chips">{tech.map((t) => <li key={t}>{t}</li>)}</ul>}
            </section>
          </div>
          {asText(item.body) && <Paragraphs text={asText(item.body)} />}
          <Link className="button button-primary" to={`/booking?service=${encodeURIComponent(asText(item.name))}`}>Discuss this service <ArrowRight size={16} /></Link>
        </article>
      )}
    </PageShell>
  )
}

/* ---------- Work ---------- */
export function WorkPage() {
  const query = useQuery({ queryKey: ['public-caseStudies'], queryFn: getPublishedCaseStudies })
  return (
    <PageShell title="Selected work" path="/work" description="Projects delivered by Ismail Software House.">
      <PageHead kicker="OUR WORK" title={<>Selected <em>work.</em></>} intro="A look at what we have built and the results it delivered." />
      <QueryState query={query} empty="Case studies will be published here soon." />
      <div className="pg-grid">
        {query.data?.map((study) => {
          const stack = asList(study.stack)
          return (
            <Link className="pg-card" to={`/work/${asText(study.slug)}`} key={study.$id}>
              {asText(study.clientName) && <small className="pg-eyebrow">{asText(study.clientName)}</small>}
              <h2>{asText(study.title)}</h2>
              <p>{asText(study.summary)}</p>
              {stack.length > 0 && <ul className="pg-chips">{stack.map((s) => <li key={s}>{s}</li>)}</ul>}
              <span className="pg-more">Read case study <ArrowRight size={15} /></span>
            </Link>
          )
        })}
      </div>
    </PageShell>
  )
}

export function WorkDetailPage() {
  const { slug = '' } = useParams()
  const query = useQuery({ queryKey: ['public-case-study', slug], queryFn: () => getCaseStudyBySlug(slug) })
  const study: PublicDocument | null | undefined = query.data
  const results = asList(study?.results)
  const stack = asList(study?.stack)
  return (
    <PageShell title={study ? asText(study.title) : 'Case study'} path={`/work/${slug}`} description={study ? asText(study.summary) : undefined} noindex={!study}>
      {query.isLoading && <div className="content-state">Loading case study...</div>}
      {query.isError && <div className="content-state error">This case study could not be loaded.</div>}
      {!query.isLoading && !query.isError && !study && (
        <div className="pg-narrow">
          <PageHead kicker="CASE STUDY" title="Case study not found" />
          <Link className="button button-primary" to="/work">Back to our work</Link>
        </div>
      )}
      {study && (
        <article className="pg-narrow">
          <PageHead kicker={asText(study.clientName).toUpperCase() || 'CASE STUDY'} title={asText(study.title)} intro={asText(study.summary)} />
          {asText(study.challenge) && <section><h2>The challenge</h2><Paragraphs text={asText(study.challenge)} /></section>}
          {asText(study.solution) && <section><h2>What we built</h2><Paragraphs text={asText(study.solution)} /></section>}
          {results.length > 0 && <section><h2>Results</h2><ul className="pg-checks">{results.map((r) => <li key={r}><Check size={16} /> {r}</li>)}</ul></section>}
          <div className="pg-facts">
            {asText(study.duration) && <p className="pg-fact"><Clock size={16} /> {asText(study.duration)}</p>}
            {stack.length > 0 && <ul className="pg-chips">{stack.map((s) => <li key={s}>{s}</li>)}</ul>}
          </div>
          <BookCta title="Want a result like this?" />
        </article>
      )}
    </PageShell>
  )
}

/* ---------- Plans ---------- */
export function PlansPage() {
  const query = useQuery({ queryKey: ['public-plans'], queryFn: getPlans })
  return (
    <PageShell title="Plans" path="/plans" description="Fixed project, monthly retainer and maintenance plans from Ismail Software House.">
      <PageHead kicker="PLANS" title={<>Simple ways to <em>work together.</em></>} intro="Starting prices only. The final cost is confirmed in a written proposal after discovery." />
      <QueryState query={query} empty="Plans will be published here soon." />
      <div className="pg-grid pg-grid-3">
        {query.data?.map((plan) => {
          const features = asList(plan.features)
          return (
            <article className="pg-card pg-plan" key={plan.$id}>
              <h2>{asText(plan.name)}</h2>
              <p>{asText(plan.description)}</p>
              <strong className="pg-price">From PKR {Number(plan.priceFromPKR).toLocaleString()}<small> / USD {Number(plan.priceFromUSD).toLocaleString()}</small></strong>
              {features.length > 0 && <ul className="pg-checks">{features.map((f) => <li key={f}><Check size={16} /> {f}</li>)}</ul>}
              <Link className="button button-secondary" to={`/booking?service=${encodeURIComponent(asText(plan.name))}`}>Discuss this plan</Link>
            </article>
          )
        })}
      </div>
    </PageShell>
  )
}

/* ---------- Insights ---------- */
function formatDate(value: unknown) {
  const date = new Date(asText(value))
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}

export function InsightsPage() {
  const query = useQuery({ queryKey: ['public-posts'], queryFn: getPublishedPosts })
  const [now] = useState(() => Date.now())
  const posts = query.data?.filter((post) => !post.publishedAt || new Date(asText(post.publishedAt)).getTime() <= now)
  return (
    <PageShell title="Insights" path="/insights" description="Practical notes on websites, software and running a digital business.">
      <PageHead kicker="INSIGHTS" title={<>Notes from <em>the workshop.</em></>} intro="Practical writing on building and running software." />
      <QueryState query={{ isLoading: query.isLoading, isError: query.isError, data: posts }} empty="Articles will be published here soon." />
      <div className="pg-grid">
        {posts?.map((post) => (
          <Link className="pg-card" to={`/insights/${asText(post.slug)}`} key={post.$id}>
            {formatDate(post.publishedAt) && <small className="pg-eyebrow">{formatDate(post.publishedAt)}</small>}
            <h2>{asText(post.title)}</h2>
            <p>{asText(post.excerpt)}</p>
            <span className="pg-more">Read article <ArrowRight size={15} /></span>
          </Link>
        ))}
      </div>
    </PageShell>
  )
}

export function PostDetailPage() {
  const { slug = '' } = useParams()
  const query = useQuery({ queryKey: ['public-post', slug], queryFn: () => getPostBySlug(slug) })
  const post = query.data
  const tags = asList(post?.tags)
  return (
    <PageShell title={post ? asText(post.seoTitle) || asText(post.title) : 'Article'} path={`/insights/${slug}`} description={post ? asText(post.seoDescription) || asText(post.excerpt) : undefined} noindex={!post}>
      {query.isLoading && <div className="content-state">Loading article...</div>}
      {query.isError && <div className="content-state error">This article could not be loaded.</div>}
      {!query.isLoading && !query.isError && !post && (
        <div className="pg-narrow">
          <PageHead kicker="INSIGHTS" title="Article not found" />
          <Link className="button button-primary" to="/insights">Back to insights</Link>
        </div>
      )}
      {post && (
        <article className="pg-narrow">
          <PageHead kicker={formatDate(post.publishedAt).toUpperCase() || 'ARTICLE'} title={asText(post.title)} intro={asText(post.excerpt)} />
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
  ['Discover', 'We listen first. In a free consultation we learn about your business, your customers and the problem you want solved.', ['A clear picture of your goals', 'Honest advice on what is worth building', 'A recommended next step']],
  ['Propose', 'You receive a written proposal with the scope, timeline and cost, so there are no surprises later.', ['Defined scope and deliverables', 'Milestone plan', 'Fixed price or clear estimate']],
  ['Design', 'We shape the structure and look of the product and agree on the direction with you before building.', ['Page or screen layouts', 'Visual style', 'Your feedback and approval']],
  ['Build', 'We develop in small steps and share progress regularly, so you can see the work take shape.', ['Regular progress updates', 'Testing as we go', 'Changes handled openly']],
  ['Launch', 'We test everything, put it live and make sure it works for real users.', ['Final checks', 'Deployment', 'Handover and walkthrough']],
  ['Support', 'After launch we stay available for fixes, updates and improvements.', ['Bug fixes', 'Updates and improvements', 'Optional maintenance plan']],
] as const

export function ProcessPage() {
  return (
    <PageShell title="Our process" path="/process" description="How Ismail Software House takes a project from first conversation to launch and support.">
      <PageHead kicker="HOW WE WORK" title={<>A clear path from <em>idea to launch.</em></>} intro="Six steps, the same every time, so you always know where your project stands." />
      <ol className="pg-steps">
        {phases.map(([name, text, points], index) => (
          <li key={name}>
            <span className="pg-step-no">{String(index + 1).padStart(2, '0')}</span>
            <div>
              <h2>{name}</h2>
              <p>{text}</p>
              <ul className="pg-checks">{points.map((point) => <li key={point}><Check size={16} /> {point}</li>)}</ul>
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
  ['Clear commitments', 'Scope, timeline and cost are agreed in writing before work begins.'],
  ['We stay in touch', 'You get regular updates and a real person to talk to, before and after launch.'],
] as const

export function AboutPage() {
  const whatsapp = whatsappLink()
  return (
    <PageShell title="About us" path="/about" description="Ismail Software House is a software studio in Bhowana, Chiniot building websites, web apps and mobile apps.">
      <PageHead kicker="ABOUT US" title={<>A software studio that <em>listens first.</em></>} intro="Ismail Software House builds websites, web and mobile applications and custom software for businesses that want to work smarter online." />
      <div className="pg-narrow pg-left">
        <Paragraphs text={`We are based in ${siteInfo.location}. We work with local shops, schools, clinics and growing businesses, and with clients online.\n\nOur work covers business websites, online stores, management systems, mobile apps and the backend systems behind them. We keep teams small and communication direct, so the person you talk to is the person building your product.`} />
        <h2>What we value</h2>
        <div className="pg-grid">
          {values.map(([title, text]) => <article className="pg-card" key={title}><h3>{title}</h3><p>{text}</p></article>)}
        </div>
        <h2>Find us</h2>
        <ul className="pg-contact">
          <li><MapPin size={17} /> {siteInfo.location}</li>
          <li><Clock size={17} /> {siteInfo.hours}</li>
          {siteInfo.email && <li><Mail size={17} /> <a href={`mailto:${siteInfo.email}`}>{siteInfo.email}</a></li>}
          {whatsapp && <li><MessageCircle size={17} /> <a href={whatsapp} target="_blank" rel="noopener noreferrer">Chat on WhatsApp</a></li>}
        </ul>
      </div>
      <BookCta title="Let us talk about your project" />
    </PageShell>
  )
}

/* ---------- FAQ block reused on contact-style pages ---------- */
export function FaqList() {
  const query = useQuery({ queryKey: ['public-faqs-home'], queryFn: () => getFaqs('home') })
  if (!query.data || query.data.length === 0) return null
  return <>{query.data.map((faq: PublicDocument) => <article className="faq-item" key={faq.$id}><h2>{asText(faq.question)}</h2><p>{asText(faq.answer)}</p></article>)}</>
}

/* ---------- Client login ---------- */
export function ClientLoginPage() {
  return (
    <PageShell title="Client login" path="/login" noindex description="Client workspace access for Ismail Software House clients.">
      <div className="pg-narrow pg-center">
        <PageHead kicker="CLIENT WORKSPACE" title={<>Your workspace is <em>almost ready.</em></>} intro="The client workspace, where you will follow project progress, approve work and see invoices, is not open yet. Current clients will get access from us directly when it launches." />
        <div className="pg-cta-actions">
          <Link className="button button-primary" to="/request-tracking">Track a request</Link>
          <Link className="button button-secondary" to="/contact">Contact us</Link>
        </div>
      </div>
    </PageShell>
  )
}

/* ---------- Legal ---------- */
const updated = '24 December 2026'

export function PrivacyPage() {
  return (
    <PageShell title="Privacy policy" path="/privacy" description="How Ismail Software House collects and uses information submitted through this website.">
      <article className="pg-legal">
        <PageHead kicker="LEGAL" title="Privacy policy" intro={`Last updated ${updated}`} />
        <h2>What we collect</h2>
        <p>When you use our contact form or book a consultation, we collect the details you enter: your name, email address, phone number (optional), company (optional), your message or project brief, and the date and time you choose for a meeting.</p>
        <h2>How we use it</h2>
        <p>We use this information only to reply to you, prepare for and hold your consultation, send confirmations and reminders, and follow up on your enquiry. We do not sell your information.</p>
        <h2>Where it is stored</h2>
        <p>Enquiries and bookings are stored in our PostgreSQL database and are restricted to authorised team members. Confirmation emails are sent through our email provider. Consultations are held over a video link generated for your booking.</p>
        <h2>Spam protection</h2>
        <p>To prevent abuse, our forms use a hidden anti-spam field and limit how often a form can be submitted. This may briefly process technical details such as your network address.</p>
        <h2>How long we keep it</h2>
        <p>We keep enquiry and booking records for as long as needed to respond to you and to manage any project that follows. You can ask us to delete your information at any time.</p>
        <h2>Your choices</h2>
        <p>You may ask to see, correct or delete the information we hold about you, or to stop receiving messages from us, by contacting us{siteInfo.email ? <> at <a href={`mailto:${siteInfo.email}`}>{siteInfo.email}</a></> : <> through our <Link to="/contact">contact page</Link></>}.</p>
        <h2>Changes</h2>
        <p>If we change this policy we will update the date above.</p>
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
        <p>This website is provided to give information about Ismail Software House and to let you contact us or book a consultation. Please use it lawfully and do not try to disrupt it, overload it or access areas you are not authorised to use.</p>
        <h2>Enquiries and consultations</h2>
        <p>Submitting a form or booking a consultation does not create a contract for project work. A consultation is a conversation to understand your needs. Prices shown on the Plans page are starting prices only.</p>
        <h2>Project work</h2>
        <p>If you decide to work with us, the scope, price, timeline, payment schedule and ownership of the work are set out in a written proposal that both sides agree to before work begins. That proposal takes priority over anything general on this website.</p>
        <h2>Accuracy</h2>
        <p>We try to keep the information here correct and up to date, but we do not guarantee that it is free of errors or always current.</p>
        <h2>Liability</h2>
        <p>The website is provided as it is. To the extent allowed by law, we are not responsible for losses arising from your use of this website.</p>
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
          <Link className="button button-secondary" to="/contact">Contact us</Link>
        </div>
      </div>
    </PageShell>
  )
}

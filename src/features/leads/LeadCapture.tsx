import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { useState } from 'react'
import { ArrowRight, Check, LoaderCircle, MessageCircle, Send, X } from 'lucide-react'
import { leadSchema, type LeadReceipt, type LeadSubmission } from './leadSchema'
import { getLeadTracking, submitLead } from '../../services/leadIntake'
import './leadCapture.css'

const initialValues: LeadSubmission = {
  type: 'quote',
  name: '',
  email: '',
  phone: '',
  company: '',
  service: '',
  budgetRange: '',
  timeline: '',
  features: [],
  message: '',
  website: '',
  consent: false,
}

function Receipt({ receipt }: { receipt: LeadReceipt }) {
  const link = `/request-received?token=${encodeURIComponent(receipt.trackingToken)}`
  return (
    <div className="lead-receipt" role="status">
      <span className="receipt-icon"><Check /></span>
      <span className="section-kicker">REQUEST RECEIVED</span>
      <h2>Thanks for reaching out.</h2>
      <p>Your reference is <strong>{receipt.ref}</strong>. The Sales team will follow up by email.</p>
      <Link className="button button-primary" to={link}>Track request <ArrowRight size={16} /></Link>
    </div>
  )
}

function TextField({ label, error, ...props }: { label: string; error?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="lead-field">
      <span>{label}</span>
      <input {...props} aria-invalid={Boolean(error)} />
      {error && <small className="field-error">{error}</small>}
    </label>
  )
}

function FormError({ message }: { message: string }) {
  return <div className="lead-error" role="alert">{message}</div>
}

export function QuoteWizard() {
  const [params] = useSearchParams()
  const [step, setStep] = useState(0)
  const [receipt, setReceipt] = useState<LeadReceipt | null>(null)
  const [submitError, setSubmitError] = useState('')
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LeadSubmission>({
    resolver: zodResolver(leadSchema),
    defaultValues: { ...initialValues, service: params.get('service') || '' },
  })

  const selectedFeatures = watch('features') || []
  const featureOptions = ['User accounts', 'Payments', 'Admin dashboard', 'Messaging', 'Reporting', 'Integrations', 'Mobile support', 'Other']

  function nextStep() {
    if (step === 0 && (!watch('service') || watch('message').trim().length < 10)) {
      setSubmitError('Choose a service and describe what you want to achieve.')
      return
    }
    if (step === 1 && (!watch('budgetRange') || !watch('timeline'))) {
      setSubmitError('Choose a budget range and preferred timeline.')
      return
    }
    setSubmitError('')
    setStep((current) => Math.min(current + 1, 2))
  }

  async function submit(values: LeadSubmission) {
    setSubmitError('')
    try {
      const result = await submitLead({ ...values, type: 'quote' })
      setReceipt(result)
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'We could not submit your request.')
    }
  }

  if (receipt) return <Receipt receipt={receipt} />

  return (
    <div className="lead-form-shell">
      <div className="lead-form-heading">
        <span className="section-kicker">PROJECT INQUIRY</span>
        <h2>Tell us what you’re building.</h2>
        <p>A few details help our team prepare a useful first response.</p>
      </div>
      <div className="wizard-progress" aria-label={`Step ${step + 1} of 3`}>
        {['Project', 'Scope', 'Your details'].map((label, index) => <span className={index <= step ? 'active' : ''} key={label}>{index + 1}. {label}</span>)}
      </div>
      <form className="lead-form" onSubmit={handleSubmit(submit)}>
        {step === 0 && <div className="lead-step">
          <label className="lead-field">
            <span>What can we help with?</span>
            <select {...register('service')} aria-invalid={Boolean(errors.service)}>
              <option value="">Select a service</option>
              <option>Web Development</option><option>Web Apps & SaaS</option><option>Mobile Apps</option>
              <option>Backend & APIs</option><option>Custom Software & Internal Tools</option>
              <option>UI/UX Design</option><option>Maintenance & Support</option><option>Technical Consulting</option>
            </select>
            {errors.service && <small className="field-error">{errors.service.message}</small>}
          </label>
          <label className="lead-field">
            <span>What are you hoping to achieve?</span>
            <textarea rows={5} placeholder="Tell us about the problem, audience, or outcome..." {...register('message')} aria-invalid={Boolean(errors.message)} />
            {errors.message && <small className="field-error">{errors.message.message}</small>}
          </label>
          <button type="button" className="button button-primary" onClick={nextStep}>Continue <ArrowRight size={16} /></button>
        </div>}
        {step === 1 && <div className="lead-step">
          <div className="lead-field">
            <span>Which capabilities are relevant?</span>
            <div className="feature-checks">
              {featureOptions.map((feature) => <label key={feature}><input type="checkbox" checked={selectedFeatures.includes(feature)} onChange={(event) => {
                const next = event.target.checked ? [...selectedFeatures, feature] : selectedFeatures.filter((item) => item !== feature)
                setValue('features', next, { shouldValidate: true })
              }} /> {feature}</label>)}
            </div>
          </div>
          <div className="lead-form-grid">
            <label className="lead-field"><span>Budget range</span><select {...register('budgetRange')}><option value="">Choose a range</option><option>Under PKR 100,000</option><option>PKR 100,000 – 500,000</option><option>PKR 500,000 – 1,500,000</option><option>PKR 1,500,000+</option><option>Not sure yet</option></select></label>
            <label className="lead-field"><span>Preferred timeline</span><select {...register('timeline')}><option value="">Choose a timeline</option><option>As soon as possible</option><option>Within 1 month</option><option>1–3 months</option><option>3–6 months</option><option>Flexible</option></select></label>
          </div>
          <div className="wizard-actions"><button type="button" className="button button-secondary" onClick={() => setStep(0)}>Back</button><button type="button" className="button button-primary" onClick={nextStep}>Continue <ArrowRight size={16} /></button></div>
        </div>}
        {step === 2 && <div className="lead-step">
          <div className="lead-form-grid">
            <TextField label="Name" autoComplete="name" {...register('name')} error={errors.name?.message} />
            <TextField label="Work email" type="email" autoComplete="email" {...register('email')} error={errors.email?.message} />
            <TextField label="Phone (optional)" type="tel" autoComplete="tel" {...register('phone')} error={errors.phone?.message} />
            <TextField label="Company (optional)" autoComplete="organization" {...register('company')} error={errors.company?.message} />
          </div>
          <label className="honeypot-field" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" {...register('website')} /></label>
          <label className="consent-field"><input type="checkbox" {...register('consent')} /> Our Sales team may contact me about this request.</label>
          {errors.consent && <small className="field-error">{errors.consent.message}</small>}
          {submitError && <FormError message={submitError} />}
          <div className="wizard-actions"><button type="button" className="button button-secondary" onClick={() => setStep(1)}>Back</button><button type="submit" className="button button-primary" disabled={isSubmitting}>{isSubmitting ? <LoaderCircle className="spin" size={16} /> : <Send size={16} />} Send inquiry</button></div>
        </div>}
      </form>
      {step !== 2 && submitError && <FormError message={submitError} />}
    </div>
  )
}

export function ContactForm() {
  const [receipt, setReceipt] = useState<LeadReceipt | null>(null)
  const [submitError, setSubmitError] = useState('')
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<LeadSubmission>({
    resolver: zodResolver(leadSchema),
    defaultValues: { ...initialValues, type: 'contact' },
  })

  async function submit(values: LeadSubmission) {
    setSubmitError('')
    try {
      setReceipt(await submitLead({ ...values, type: 'contact' }))
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'We could not send your message.')
    }
  }

  if (receipt) return <Receipt receipt={receipt} />
  return <div className="lead-form-shell contact-form-shell">
    <div className="lead-form-heading"><span className="section-kicker">CONTACT</span><h2>Start a conversation.</h2><p>Tell us what you need and the right department will get back to you.</p></div>
    <form className="lead-form lead-step" onSubmit={handleSubmit(submit)}>
      <div className="lead-form-grid">
        <TextField label="Name" autoComplete="name" {...register('name')} error={errors.name?.message} />
        <TextField label="Email" type="email" autoComplete="email" {...register('email')} error={errors.email?.message} />
        <TextField label="Phone (optional)" type="tel" {...register('phone')} error={errors.phone?.message} />
        <TextField label="Company (optional)" {...register('company')} error={errors.company?.message} />
      </div>
      <label className="lead-field"><span>How can we help?</span><textarea rows={5} {...register('message')} aria-invalid={Boolean(errors.message)} />{errors.message && <small className="field-error">{errors.message.message}</small>}</label>
      <label className="honeypot-field" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" {...register('website')} /></label>
      <label className="consent-field"><input type="checkbox" {...register('consent')} /> Our team may contact me about this message.</label>
      {errors.consent && <small className="field-error">{errors.consent.message}</small>}
      {submitError && <FormError message={submitError} />}
      <button className="button button-primary" type="submit" disabled={isSubmitting}>{isSubmitting ? <LoaderCircle className="spin" size={16} /> : <Send size={16} />} Send message</button>
    </form>
  </div>
}

export function ChatBubble() {
  const [open, setOpen] = useState(false)
  const [receipt, setReceipt] = useState<LeadReceipt | null>(null)
  const [errorMessage, setErrorMessage] = useState('')
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<LeadSubmission>({
    resolver: zodResolver(leadSchema),
    defaultValues: { ...initialValues, type: 'chat' },
  })

  async function submit(values: LeadSubmission) {
    setErrorMessage('')
    try {
      setReceipt(await submitLead({ ...values, type: 'chat' }))
      reset({ ...initialValues, type: 'chat' })
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Message could not be sent.')
    }
  }

  return <div className="chat-helper">
    {open && <section className="chat-panel" aria-label="Message our team">
      <div className="chat-head"><div><strong>Talk to our team</strong><small>Sales will follow up by email</small></div><button type="button" onClick={() => setOpen(false)} aria-label="Close chat"><X size={18} /></button></div>
      {receipt ? <div className="chat-receipt"><Check size={18} /><p>Message received: <strong>{receipt.ref}</strong></p><Link to={`/request-received?token=${encodeURIComponent(receipt.trackingToken)}`} onClick={() => setOpen(false)}>Track request</Link></div> : <form onSubmit={handleSubmit(submit)} className="chat-form">
        <TextField label="Name" {...register('name')} error={errors.name?.message} />
        <TextField label="Email" type="email" {...register('email')} error={errors.email?.message} />
        <label className="lead-field"><span>Message</span><textarea rows={3} {...register('message')} aria-invalid={Boolean(errors.message)} />{errors.message && <small className="field-error">{errors.message.message}</small>}</label>
        <label className="honeypot-field" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" {...register('website')} /></label>
        <label className="consent-field"><input type="checkbox" {...register('consent')} /> You may reply to my message.</label>
        {errorMessage && <FormError message={errorMessage} />}
        <button className="button button-primary" type="submit" disabled={isSubmitting}>{isSubmitting ? <LoaderCircle className="spin" size={15} /> : <Send size={15} />} Send</button>
      </form>}
    </section>}
    <button className="chat-trigger" type="button" onClick={() => setOpen((value) => !value)} aria-label={open ? 'Close chat' : 'Message our team'}>
      {open ? <X size={22} /> : <MessageCircle size={22} />}
    </button>
  </div>
}

export function LeadTrackingPage() {
  const [params] = useSearchParams()
  const token = params.get('token') || ''
  const tracking = useQuery({
    queryKey: ['lead-tracking', token],
    queryFn: () => getLeadTracking(token),
    enabled: token.length >= 40,
    retry: false,
  })

  return <main className="tracking-page">
    <Link className="brand tracking-brand" to="/"><span className="brand-mark"><span>{'{ }'}</span></span><span className="brand-name">ISH</span></Link>
    <div className="tracking-card">
      <span className="section-kicker">SECURE REQUEST TRACKING</span>
      {tracking.isLoading && <><h1>Loading your request...</h1><div className="content-state">Checking your secure link.</div></>}
      {tracking.isError && <><h1>Link unavailable</h1><p>This tracking link is invalid or expired. Contact our team for an update.</p></>}
      {tracking.data && <>
        <h1>Request received</h1>
        <p>Reference <strong>{tracking.data.ref}</strong></p>
        <div className="tracking-status"><span>Current status</span><strong>{tracking.data.status}</strong></div>
        <p>Service: {tracking.data.service || 'General inquiry'}</p>
        <p>Submitted {new Date(tracking.data.submittedAt).toLocaleString()}</p>
        <p>The Sales team will contact you by email with the next step.</p>
      </>}
      <Link className="button button-secondary" to="/">Return to website</Link>
    </div>
  </main>
}

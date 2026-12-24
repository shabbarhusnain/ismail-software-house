import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, CalendarDays, Check, Download, LoaderCircle, Send, Video } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { bookingSchema, contactSchema } from './leadSchema'
import type { BookingSubmission, ContactReceipt, ContactSubmission } from './leadSchema'
import {
  cancelBooking,
  createBooking,
  getBooking,
  getContactTracking,
  getMeetingSlots,
  getMeetingTypes,
  submitContact,
} from '../../services/leadIntake'
import { getPublicConfig } from '../../config/env'
import { getPublishedServices } from '../../services/publicContent'
import './leadCapture.css'

const blankBooking: BookingSubmission = {
  meetingTypeId: '',
  date: '',
  startsAt: '',
  timezone: getPublicConfig().timezone,
  service: '',
  projectBrief: '',
  name: '',
  email: '',
  phone: '',
  company: '',
  website: '',
  consent: false,
}

function localDate(timeZone: string, date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}`
}

function dateAfter(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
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

function ContactReceiptView({ receipt }: { receipt: ContactReceipt }) {
  return (
    <div className="lead-receipt" role="status">
      <span className="receipt-icon"><Check /></span>
      <span className="section-kicker">MESSAGE RECEIVED</span>
      <h2>Thanks for getting in touch.</h2>
      <p>Your reference is <strong>{receipt.ref}</strong>. Our team will follow up by email.</p>
      {receipt.trackingUrl && <a className="button button-primary" href={receipt.trackingUrl}>Track your message <ArrowRight size={16} /></a>}
      {!receipt.emailSent && <p className="receipt-note">Your message is saved, but we couldn’t send the confirmation email.</p>}
    </div>
  )
}

export function BookingPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [submitError, setSubmitError] = useState('')
  const defaultTimezone = getPublicConfig().timezone
  const firstDate = localDate(defaultTimezone)
  const {
    register,
    handleSubmit,
    trigger,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<BookingSubmission>({
    resolver: zodResolver(bookingSchema),
    defaultValues: {
      ...blankBooking,
      date: firstDate,
      service: params.get('service') || '',
    },
  })
  const date = useWatch({ control, name: 'date' })
  const meetingTypeId = useWatch({ control, name: 'meetingTypeId' })
  const selectedStart = useWatch({ control, name: 'startsAt' })
  const types = useQuery({ queryKey: ['booking-meeting-types'], queryFn: getMeetingTypes })
  const services = useQuery({ queryKey: ['booking-services'], queryFn: getPublishedServices })
  const timezone = types.data?.timezone || defaultTimezone
  const slots = useQuery({
    queryKey: ['booking-slots', date, meetingTypeId, timezone],
    queryFn: () => getMeetingSlots({ date, meetingTypeId, timezone }),
    enabled: step === 1 && Boolean(date && meetingTypeId),
    retry: false,
  })
  const today = localDate(timezone)
  const lastDay = dateAfter(today, 60)

  useEffect(() => {
    if (!types.data) return
    setValue('timezone', types.data.timezone)
    setValue('date', localDate(types.data.timezone))
  }, [setValue, types.data])

  async function nextStep() {
    setSubmitError('')
    const fields = step === 0 ? ['service', 'projectBrief'] as const : ['meetingTypeId', 'date', 'startsAt'] as const
    if (await trigger(fields)) setStep((current) => Math.min(current + 1, 2))
  }

  async function submit(values: BookingSubmission) {
    setSubmitError('')
    try {
      const booking = await createBooking(values)
      navigate(`/booking/confirmed?reference=${encodeURIComponent(booking.ref)}&token=${encodeURIComponent(booking.manageToken)}`)
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'We could not confirm this consultation.')
    }
  }

  return (
    <div className="lead-form-shell booking-shell">
      <div className="lead-form-heading">
        <span className="section-kicker">BOOK A CONSULTATION</span>
        <h2>Let’s make the first conversation useful.</h2>
        <p>Share a short project brief, choose a time, and we’ll prepare for your consultation.</p>
      </div>
      <div className="wizard-progress" aria-label={`Step ${step + 1} of 3`}>
        {['Project brief', 'Date & time', 'Your details'].map((label, index) => (
          <span className={index <= step ? 'active' : ''} key={label}>{index + 1}. {label}</span>
        ))}
      </div>
      <form className="lead-form" onSubmit={handleSubmit(submit)}>
        {step === 0 && <div className="lead-step">
          <label className="lead-field">
            <span>Which area best describes your project?</span>
            <input list="published-booking-services" placeholder="Choose or describe a project area" {...register('service')} aria-invalid={Boolean(errors.service)} />
            <datalist id="published-booking-services">
              {services.data?.map((service) => <option key={String(service.$id)} value={String(service.name)} />)}
            </datalist>
            {errors.service && <small className="field-error">{errors.service.message}</small>}
          </label>
          <label className="lead-field">
            <span>Tell us about the project</span>
            <textarea rows={6} placeholder="What are you trying to achieve, who will use it, and what would success look like?" {...register('projectBrief')} aria-invalid={Boolean(errors.projectBrief)} />
            {errors.projectBrief && <small className="field-error">{errors.projectBrief.message}</small>}
          </label>
          <button type="button" className="button button-primary" onClick={nextStep}>Choose a time <ArrowRight size={16} /></button>
        </div>}
        {step === 1 && <div className="lead-step">
          {types.isLoading && <div className="content-state"><LoaderCircle className="spin" size={18} /> Loading consultation types...</div>}
          {types.isError && <FormError message="Consultation types could not be loaded. Please try again later." />}
          {types.data && <>
            <label className="lead-field">
              <span>Consultation type</span>
              <select {...register('meetingTypeId', { onChange: () => setValue('startsAt', '', { shouldValidate: true }) })} aria-invalid={Boolean(errors.meetingTypeId)}>
                <option value="">Choose a consultation</option>
                {types.data.meetingTypes.map((meeting) => <option value={meeting.id} key={meeting.id}>{meeting.name} · {meeting.durationMin} min</option>)}
              </select>
              {errors.meetingTypeId && <small className="field-error">{errors.meetingTypeId.message}</small>}
            </label>
            <label className="lead-field">
              <span>Choose a date</span>
              <input type="date" min={today} max={lastDay} {...register('date', { onChange: () => setValue('startsAt', '', { shouldValidate: true }) })} />
              <small className="timezone-note">Times shown in {timezone}.</small>
            </label>
            <div className="lead-field">
              <span>Available times</span>
              {slots.isLoading && <div className="content-state"><LoaderCircle className="spin" size={18} /> Checking availability...</div>}
              {slots.isError && <FormError message="Availability could not be loaded. Please try again." />}
              {slots.data?.length === 0 && !slots.isLoading && <div className="content-state">No times are available on this date. Choose another date.</div>}
              {slots.data && slots.data.length > 0 && <div className="slot-grid">
                {slots.data.map((slot) => {
                  const selected = selectedStart === slot.startsAt
                  const label = new Intl.DateTimeFormat('en', { timeZone: timezone, hour: 'numeric', minute: '2-digit' }).format(new Date(slot.startsAt))
                  return <button type="button" className={selected ? 'slot-button selected' : 'slot-button'} key={slot.startsAt} aria-pressed={selected} onClick={() => setValue('startsAt', slot.startsAt, { shouldValidate: true })}>{label}</button>
                })}
              </div>}
              {errors.startsAt && <small className="field-error">{errors.startsAt.message}</small>}
            </div>
          </>}
          <div className="wizard-actions">
            <button type="button" className="button button-secondary" onClick={() => setStep(0)}><ArrowLeft size={16} /> Back</button>
            <button type="button" className="button button-primary" onClick={nextStep}>Your details <ArrowRight size={16} /></button>
          </div>
        </div>}
        {step === 2 && <div className="lead-step">
          <p className="booking-selection"><CalendarDays size={17} /> {selectedStart ? new Intl.DateTimeFormat('en', { timeZone: timezone, dateStyle: 'full', timeStyle: 'short' }).format(new Date(selectedStart)) : 'Select a time'} · {timezone}</p>
          <div className="lead-form-grid">
            <TextField label="Name" autoComplete="name" {...register('name')} error={errors.name?.message} />
            <TextField label="Work email" type="email" autoComplete="email" {...register('email')} error={errors.email?.message} />
            <TextField label="Phone (optional)" type="tel" autoComplete="tel" {...register('phone')} error={errors.phone?.message} />
            <TextField label="Company (optional)" autoComplete="organization" {...register('company')} error={errors.company?.message} />
          </div>
          <label className="honeypot-field" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" {...register('website')} /></label>
          <label className="consent-field"><input type="checkbox" {...register('consent')} /> Our team may contact me about this consultation.</label>
          {errors.consent && <small className="field-error">{errors.consent.message}</small>}
          {submitError && <FormError message={submitError} />}
          <div className="wizard-actions">
            <button type="button" className="button button-secondary" onClick={() => setStep(1)}><ArrowLeft size={16} /> Back</button>
            <button type="submit" className="button button-primary" disabled={isSubmitting || !selectedStart}>
              {isSubmitting ? <LoaderCircle className="spin" size={16} /> : <CalendarDays size={16} />} Confirm consultation
            </button>
          </div>
        </div>}
      </form>
      {step !== 2 && submitError && <FormError message={submitError} />}
    </div>
  )
}

export function BookingConfirmedPage() {
  const [params] = useSearchParams()
  const queryClient = useQueryClient()
  const token = params.get('token') || ''
  const reference = params.get('reference') || ''
  const booking = useQuery({
    queryKey: ['booking-management', reference, token],
    queryFn: () => getBooking(reference, token),
    enabled: reference.length > 0 && token.length >= 40,
    retry: false,
  })
  const cancel = useMutation({
    mutationFn: () => cancelBooking(reference, token),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['booking-management', token] }),
  })
  const meetingDate = useMemo(() => booking.data
    ? new Intl.DateTimeFormat('en', { timeZone: booking.data.timezone, dateStyle: 'full', timeStyle: 'short' }).format(new Date(booking.data.startsAt))
    : '', [booking.data])

  function downloadCalendar() {
    if (!booking.data) return
    const blob = new Blob([booking.data.ics], { type: 'text/calendar;charset=utf-8' })
    const href = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = href
    link.download = `${booking.data.ref}.ics`
    link.click()
    URL.revokeObjectURL(href)
  }

  return (
    <div className="booking-confirmed-card">
      <span className="receipt-icon"><Check /></span>
      <span className="section-kicker">CONSULTATION BOOKING</span>
      {booking.isLoading && <><h1>Loading your booking...</h1><div className="content-state">Checking your secure management link.</div></>}
      {booking.isError && <><h1>Booking link unavailable</h1><p>This management link is invalid. Check the email confirmation or contact our team.</p></>}
      {booking.data && <>
        <h1>{booking.data.status === 'cancelled' ? 'Booking cancelled' : 'Your consultation is confirmed'}</h1>
        <p className="booking-reference">Reference <strong>{booking.data.ref}</strong></p>
        {booking.data.status !== 'cancelled' && <>
          <div className="booking-summary">
            <p><strong>{booking.data.meetingType}</strong></p>
            <p>{meetingDate} ({booking.data.timezone})</p>
            <a href={booking.data.meetingUrl} target="_blank" rel="noreferrer"><Video size={16} /> Join your Jitsi meeting</a>
          </div>
          <div className="preparation-list">
            <h2>Before we meet</h2>
            <ul>
              <li>Think about the main outcome you want from the project.</li>
              <li>Bring any examples, links, or existing materials that help explain it.</li>
              <li>Check your microphone and internet; join a few minutes early.</li>
            </ul>
          </div>
          <div className="booking-actions">
            <button className="button button-primary" type="button" onClick={downloadCalendar}><Download size={16} /> Add to calendar</button>
            <button className="button button-secondary" type="button" disabled={cancel.isPending} onClick={() => {
              if (window.confirm('Cancel this consultation?')) cancel.mutate()
            }}>{cancel.isPending ? 'Cancelling...' : 'Cancel booking'}</button>
          </div>
          {cancel.isError && <FormError message={cancel.error instanceof Error ? cancel.error.message : 'This booking could not be cancelled.'} />}
          {cancel.data?.status === 'cancelled' && !cancel.data.notificationSent && <FormError message="The booking is cancelled, but cancellation email delivery failed. Please contact our team to confirm." />}
          <p className="manage-note">Manage booking: <Link to={`/booking/confirmed?reference=${encodeURIComponent(booking.data.ref)}&token=${encodeURIComponent(booking.data.manageToken)}`}>open your secure booking link</Link>. Save this link to review or cancel the consultation later.</p>
        </>}
      </>}
      <Link className="button button-secondary" to="/booking">{booking.data?.status === 'cancelled' ? 'Book another consultation' : 'Book a consultation'}</Link>
    </div>
  )
}

export function ContactForm() {
  const [receipt, setReceipt] = useState<ContactReceipt | null>(null)
  const [submitError, setSubmitError] = useState('')
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<ContactSubmission>({
    resolver: zodResolver(contactSchema),
    defaultValues: { name: '', email: '', phone: '', company: '', message: '', website: '', consent: false },
  })

  async function submit(values: ContactSubmission) {
    setSubmitError('')
    try {
      setReceipt(await submitContact(values))
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'We could not send your message.')
    }
  }

  if (receipt) return <ContactReceiptView receipt={receipt} />
  return <div className="lead-form-shell contact-form-shell">
    <div className="lead-form-heading"><span className="section-kicker">GENERAL QUESTIONS</span><h2>How can we help?</h2><p>Use this form for general questions. To discuss a project, book a consultation.</p></div>
    <form className="lead-form lead-step" onSubmit={handleSubmit(submit)}>
      <div className="lead-form-grid">
        <TextField label="Name" autoComplete="name" {...register('name')} error={errors.name?.message} />
        <TextField label="Email" type="email" autoComplete="email" {...register('email')} error={errors.email?.message} />
        <TextField label="Phone (optional)" type="tel" autoComplete="tel" {...register('phone')} error={errors.phone?.message} />
        <TextField label="Company (optional)" autoComplete="organization" {...register('company')} error={errors.company?.message} />
      </div>
      <label className="lead-field"><span>Your question</span><textarea rows={5} {...register('message')} aria-invalid={Boolean(errors.message)} />{errors.message && <small className="field-error">{errors.message.message}</small>}</label>
      <label className="honeypot-field" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" {...register('website')} /></label>
      <label className="consent-field"><input type="checkbox" {...register('consent')} /> Our team may contact me about this question.</label>
      {errors.consent && <small className="field-error">{errors.consent.message}</small>}
      {submitError && <FormError message={submitError} />}
      <button className="button button-primary" type="submit" disabled={isSubmitting}>{isSubmitting ? <LoaderCircle className="spin" size={16} /> : <Send size={16} />} Send message</button>
    </form>
  </div>
}

export function ContactTrackingPage() {
  const [params] = useSearchParams()
  const token = params.get('token') || ''
  const reference = params.get('reference') || ''
  const tracking = useQuery({
    queryKey: ['contact-tracking', reference, token],
    queryFn: () => getContactTracking(reference, token),
    enabled: reference.length > 0 && token.length >= 40,
    retry: false,
  })

  return <main className="tracking-page">
    <Link className="brand tracking-brand" to="/"><span className="brand-mark"><span>{'{ }'}</span></span><span className="brand-name">ISH</span></Link>
    <div className="tracking-card">
      <span className="section-kicker">SECURE MESSAGE TRACKING</span>
      {tracking.isLoading && <><h1>Loading your message...</h1><div className="content-state">Checking your secure link.</div></>}
      {tracking.isError && <><h1>Link unavailable</h1><p>This tracking link is invalid or expired. Contact our team for an update.</p></>}
      {tracking.data && <>
        <h1>Message received</h1>
        <p>Reference <strong>{tracking.data.ref}</strong></p>
        <div className="tracking-status"><span>Current status</span><strong>{tracking.data.status}</strong></div>
        <p>Submitted {new Date(tracking.data.submittedAt).toLocaleString()}</p>
        <p>Our team will respond to your question by email.</p>
      </>}
      <Link className="button button-secondary" to="/">Return to website</Link>
    </div>
  </main>
}

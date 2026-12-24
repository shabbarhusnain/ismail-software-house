import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  Clock,
  Download,
  LoaderCircle,
  Mail,
  MapPin,
  MessageCircle,
  Search,
  Send,
  Video,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ErrorState, Modal } from '../../components/ui'
import { getPublicConfig } from '../../config/env'
import { siteInfo, whatsappLink } from '../../config/siteInfo'
import {
  ApiClientError,
  bookingIcsUrl,
  cancelBooking,
  createBooking,
  getBooking,
  getContactTracking,
  getMeetingSlots,
  getMeetingTypes,
  submitContact,
} from '../../services/leadIntake'
import { getPublishedServices } from '../../services/publicContent'
import './leadCapture.css'
import { bookingSchema, contactSchema } from './leadSchema'
import type { BookingSubmission, ContactReceipt, ContactSubmission } from './leadSchema'

const BUDGET_RANGES = [
  'Not sure yet',
  'Under PKR 100,000 / USD 350',
  'PKR 100,000 – 250,000 / USD 350 – 900',
  'PKR 250,000 – 600,000 / USD 900 – 2,200',
  'PKR 600,000+ / USD 2,200+',
]

const blankBooking: BookingSubmission = {
  meetingTypeId: '',
  date: '',
  startsAt: '',
  timezone: getPublicConfig().timezone,
  service: '',
  projectBrief: '',
  budgetRange: '',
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

function formatPakistanDateTime(iso: string, timeZone = 'Asia/Karachi') {
  const date = new Date(iso)
  if (!Number.isFinite(date.getTime())) return iso
  const label = timeZone === 'Asia/Karachi' ? 'Pakistan time' : timeZone
  const formatted = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date)
  return `${formatted} (${label})`
}

function TextField({
  label,
  error,
  hint,
  id,
  ...props
}: {
  label: string
  error?: string
  hint?: string
  id: string
} & React.InputHTMLAttributes<HTMLInputElement>) {
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined

  return (
    <div className="lead-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} {...props} aria-invalid={Boolean(error)} aria-describedby={describedBy} />
      {hint && <small id={hintId} className="field-hint">{hint}</small>}
      {error && <small id={errorId} className="field-error" role="alert">{error}</small>}
    </div>
  )
}

function FormError({ message, summaryRef }: { message: string; summaryRef?: React.RefObject<HTMLDivElement | null> }) {
  return (
    <div ref={summaryRef} tabIndex={-1} className="lead-error" role="alert">
      {message}
    </div>
  )
}

function ContactReceiptView({ receipt }: { receipt: ContactReceipt }) {
  const refCode = receipt.reference || receipt.ref
  return (
    <div className="lead-receipt" role="status" aria-live="polite">
      <span className="receipt-icon" aria-hidden="true"><Check size={24} /></span>
      <span className="section-kicker">MESSAGE RECEIVED</span>
      <h1>Thanks for getting in touch.</h1>
      <p>Your reference is <strong>{refCode}</strong>. We will reply by email soon.</p>
      {receipt.trackingUrl && (
        <Link
          className="button button-primary"
          to={`/request-tracking?reference=${encodeURIComponent(refCode)}&token=${encodeURIComponent(receipt.trackingToken || '')}`}
        >
          Track your message <ArrowRight size={16} aria-hidden="true" />
        </Link>
      )}
      <p className="receipt-note">Keep your reference and tracking link if you want to check status later.</p>
    </div>
  )
}

export function BookingPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [submitError, setSubmitError] = useState('')
  const [errorSeq, setErrorSeq] = useState(0)
  const [formStartedAt] = useState(() => Date.now())
  const errorSummaryRef = useRef<HTMLDivElement | null>(null)
  const defaultTimezone = getPublicConfig().timezone
  const firstDate = localDate(defaultTimezone)

  useEffect(() => {
    if (errorSeq > 0) errorSummaryRef.current?.focus()
  }, [errorSeq])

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
  const selectedService = useWatch({ control, name: 'service' })
  const selectedBudget = useWatch({ control, name: 'budgetRange' })

  const types = useQuery({ queryKey: ['booking-meeting-types'], queryFn: getMeetingTypes, staleTime: 5 * 60_000 })
  const services = useQuery({ queryKey: ['booking-services'], queryFn: getPublishedServices, staleTime: 5 * 60_000 })

  const timezone = types.data?.timezone || defaultTimezone
  const maxDaysAhead = types.data?.maxDaysAhead ?? 60

  const slots = useQuery({
    queryKey: ['booking-slots', date, meetingTypeId, timezone],
    queryFn: () => getMeetingSlots({ date, meetingTypeId, timezone }),
    enabled: step === 1 && Boolean(date && meetingTypeId),
    retry: false,
  })

  const today = localDate(timezone)
  const lastDay = dateAfter(today, maxDaysAhead)

  useEffect(() => {
    if (!types.data) return
    setValue('timezone', types.data.timezone)
    if (!meetingTypeId && types.data.meetingTypes.length === 1) {
      setValue('meetingTypeId', types.data.meetingTypes[0].id)
    }
    const minNoticeDays = Math.ceil((types.data.minNoticeHours || 24) / 24)
    const suggested = dateAfter(localDate(types.data.timezone), minNoticeDays)
    if (!date || date < localDate(types.data.timezone)) {
      setValue('date', suggested)
    }
  }, [date, meetingTypeId, setValue, types.data])

  function focusErrorSummary() {
    setErrorSeq((n) => n + 1)
  }

  async function nextStep() {
    setSubmitError('')
    const fields = step === 0
      ? (['service', 'projectBrief'] as const)
      : (['meetingTypeId', 'date', 'startsAt'] as const)
    if (await trigger(fields)) {
      setStep((current) => Math.min(current + 1, 2))
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } else {
      setSubmitError('Please fix the highlighted fields before continuing.')
      focusErrorSummary()
    }
  }

  async function submit(values: BookingSubmission) {
    setSubmitError('')
    try {
      const booking = await createBooking({ ...values, formStartedAt })
      navigate(`/booking/confirmed?reference=${encodeURIComponent(booking.ref)}&token=${encodeURIComponent(booking.manageToken)}`)
    } catch (error) {
      if (error instanceof ApiClientError && error.code === 'SLOT_TAKEN') {
        setValue('startsAt', '')
        void slots.refetch()
        setStep(1)
        setSubmitError('That slot was just taken. Please pick another available time below.')
        focusErrorSummary()
        return
      }
      setSubmitError(error instanceof Error ? error.message : 'We could not confirm this consultation.')
      focusErrorSummary()
    }
  }

  return (
    <div className="lead-form-shell booking-shell">
      <div className="lead-form-heading">
        <span className="section-kicker">BOOK A FREE CONSULTATION</span>
        <h1>Let’s make the first conversation useful.</h1>
        <p>Share a short project brief, choose a time, and we will prepare before we meet. Takes under two minutes.</p>
      </div>

      <ol className="wizard-progress" aria-label={`Step ${step + 1} of 3`}>
        {['Project brief', 'Date & time', 'Your details'].map((label, index) => (
          <li className={index <= step ? 'active' : ''} aria-current={index === step ? 'step' : undefined} key={label}>
            <span>{index + 1}. {label}</span>
          </li>
        ))}
      </ol>

      {submitError && <FormError message={submitError} summaryRef={errorSummaryRef} />}

      <form className="lead-form" onSubmit={handleSubmit(submit, () => {
        setSubmitError('Please check the highlighted fields and try again.')
        focusErrorSummary()
      })} noValidate>
        {step === 0 && (
          <div className="lead-step">
            <div className="lead-field">
              <label htmlFor="booking-service">Which area best describes your project?</label>
              <input
                id="booking-service"
                list="published-booking-services"
                placeholder="e.g. Web Development, Custom Software"
                {...register('service')}
                aria-invalid={Boolean(errors.service)}
                aria-describedby={errors.service ? 'booking-service-error' : undefined}
              />
              <datalist id="published-booking-services">
                {services.data?.map((service) => (
                  <option key={String(service.$id)} value={String(service.name)} />
                ))}
              </datalist>
              {errors.service && <small id="booking-service-error" className="field-error" role="alert">{errors.service.message}</small>}
            </div>

            <div className="lead-field">
              <label htmlFor="booking-brief">Tell us about the project</label>
              <textarea
                id="booking-brief"
                rows={5}
                placeholder="What are you trying to build or improve, who will use it, and what would success look like?"
                {...register('projectBrief')}
                aria-invalid={Boolean(errors.projectBrief)}
                aria-describedby={errors.projectBrief ? 'booking-brief-error' : undefined}
              />
              {errors.projectBrief && <small id="booking-brief-error" className="field-error" role="alert">{errors.projectBrief.message}</small>}
            </div>

            <div className="lead-field">
              <label htmlFor="booking-budget">Estimated budget range (optional)</label>
              <select id="booking-budget" {...register('budgetRange')}>
                <option value="">Select a range (optional)</option>
                {BUDGET_RANGES.map((range) => <option key={range} value={range}>{range}</option>)}
              </select>
            </div>

            <div className="wizard-actions single-right">
              <button type="button" className="button button-primary" onClick={nextStep}>
                Choose a time <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="lead-step">
            {types.isLoading && (
              <div className="content-state" role="status"><LoaderCircle className="spin" size={18} /> Loading consultation types…</div>
            )}
            {types.isError && (
              <ErrorState
                message="Consultation options could not be loaded right now."
                onRetry={() => void types.refetch()}
              />
            )}
            {types.data && (
              <>
                <div className="lead-field">
                  <label htmlFor="booking-type">Consultation type</label>
                  <select
                    id="booking-type"
                    {...register('meetingTypeId', {
                      onChange: () => setValue('startsAt', '', { shouldValidate: true }),
                    })}
                    aria-invalid={Boolean(errors.meetingTypeId)}
                    aria-describedby={errors.meetingTypeId ? 'booking-type-error' : undefined}
                  >
                    <option value="">Choose a consultation</option>
                    {types.data.meetingTypes.map((meeting) => (
                      <option value={meeting.id} key={meeting.id}>
                        {meeting.name} · {meeting.durationMin} min
                      </option>
                    ))}
                  </select>
                  {errors.meetingTypeId && <small id="booking-type-error" className="field-error" role="alert">{errors.meetingTypeId.message}</small>}
                </div>

                <div className="lead-field">
                  <label htmlFor="booking-date">Choose a date</label>
                  <input
                    id="booking-date"
                    type="date"
                    min={today}
                    max={lastDay}
                    {...register('date', {
                      onChange: () => setValue('startsAt', '', { shouldValidate: true }),
                    })}
                    aria-describedby="booking-tz-note"
                  />
                  <small id="booking-tz-note" className="field-hint">
                    All times are shown in {timezone === 'Asia/Karachi' ? 'Pakistan time (Asia/Karachi)' : timezone}. Notice required: {types.data.minNoticeHours} hours.
                  </small>
                </div>

                <div className="lead-field">
                  <span className="field-label">Available times</span>
                  {!meetingTypeId && (
                    <div className="content-state">Select a consultation type above to see available times.</div>
                  )}
                  {meetingTypeId && slots.isLoading && (
                    <div className="content-state" role="status"><LoaderCircle className="spin" size={18} /> Checking availability…</div>
                  )}
                  {meetingTypeId && slots.isError && (
                    <ErrorState message="Availability could not be loaded." onRetry={() => void slots.refetch()} />
                  )}
                  {meetingTypeId && !slots.isLoading && !slots.isError && slots.data?.length === 0 && (
                    <div className="content-state">No open times on this date (weekends, blocked dates, or minimum notice). Please pick another date.</div>
                  )}
                  {meetingTypeId && slots.data && slots.data.length > 0 && (
                    <div className="slot-grid" role="group" aria-label="Available consultation slots">
                      {slots.data.map((slot) => {
                        const selected = selectedStart === slot.startsAt
                        const label = new Intl.DateTimeFormat('en', {
                          timeZone: timezone,
                          hour: 'numeric',
                          minute: '2-digit',
                        }).format(new Date(slot.startsAt))
                        return (
                          <button
                            type="button"
                            className={selected ? 'slot-button selected' : 'slot-button'}
                            key={slot.startsAt}
                            aria-pressed={selected}
                            onClick={() => setValue('startsAt', slot.startsAt, { shouldValidate: true })}
                          >
                            {label}
                          </button>
                        )
                      })}
                    </div>
                  )}
                  {errors.startsAt && <small className="field-error" role="alert">{errors.startsAt.message}</small>}
                </div>
              </>
            )}

            <div className="wizard-actions">
              <button type="button" className="button button-secondary" onClick={() => setStep(0)}>
                <ArrowLeft size={16} aria-hidden="true" /> Back
              </button>
              <button type="button" className="button button-primary" onClick={nextStep}>
                Your details <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="lead-step">
            <div className="booking-review">
              <p className="booking-selection">
                <CalendarDays size={17} aria-hidden="true" />
                <span>{selectedStart ? formatPakistanDateTime(selectedStart, timezone) : 'Select a time'}</span>
              </p>
              <p className="booking-meta-review">
                <strong>Project:</strong> {selectedService || 'Not specified'}
                {selectedBudget ? ` · ${selectedBudget}` : ''}
              </p>
            </div>

            <div className="lead-form-grid">
              <TextField id="booking-name" label="Your name" autoComplete="name" {...register('name')} error={errors.name?.message} />
              <TextField id="booking-email" label="Email address" type="email" autoComplete="email" {...register('email')} error={errors.email?.message} />
              <TextField id="booking-phone" label="Phone (optional)" type="tel" autoComplete="tel" {...register('phone')} error={errors.phone?.message} />
              <TextField id="booking-company" label="Company (optional)" autoComplete="organization" {...register('company')} error={errors.company?.message} />
            </div>

            <label className="honeypot-field" aria-hidden="true">
              Website
              <input tabIndex={-1} autoComplete="off" {...register('website')} />
            </label>

            <label className="consent-field">
              <input type="checkbox" {...register('consent')} aria-invalid={Boolean(errors.consent)} />
              <span>I agree that Ismail Software House may contact me about this consultation request.</span>
            </label>
            {errors.consent && <small className="field-error" role="alert">{errors.consent.message}</small>}

            <div className="wizard-actions">
              <button type="button" className="button button-secondary" onClick={() => setStep(1)}>
                <ArrowLeft size={16} aria-hidden="true" /> Back
              </button>
              <button type="submit" className="button button-primary" disabled={isSubmitting || !selectedStart}>
                {isSubmitting ? <LoaderCircle className="spin" size={16} /> : <CalendarDays size={16} aria-hidden="true" />}
                {isSubmitting ? 'Booking…' : 'Confirm consultation'}
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  )
}

export function BookingConfirmedPage() {
  const [params] = useSearchParams()
  const queryClient = useQueryClient()
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const token = params.get('token') || ''
  const reference = params.get('reference') || ''

  const booking = useQuery({
    queryKey: ['booking-management', reference, token],
    queryFn: () => getBooking(reference, token),
    enabled: reference.length > 0 && token.length >= 40,
    retry: false,
  })

  const cancel = useMutation({
    mutationFn: () => cancelBooking(reference, token, cancelReason),
    onSuccess: () => {
      setCancelOpen(false)
      void queryClient.invalidateQueries({ queryKey: ['booking-management', reference, token] })
    },
  })

  const meetingDate = useMemo(
    () => (booking.data ? formatPakistanDateTime(booking.data.startsAt, booking.data.timezone) : ''),
    [booking.data],
  )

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
      <span className="receipt-icon" aria-hidden="true"><Check size={24} /></span>
      <span className="section-kicker">CONSULTATION BOOKING</span>
      {(!reference || token.length < 40) && (
        <>
          <h1>Manage link incomplete</h1>
          <p>Open the full link from your confirmation email to view or cancel your consultation.</p>
        </>
      )}
      {reference && token.length >= 40 && booking.isLoading && (
        <>
          <h1>Loading your booking…</h1>
          <div className="content-state" role="status">Checking your secure management link.</div>
        </>
      )}
      {booking.isError && (
        <>
          <h1>Booking link unavailable</h1>
          <p>This management link is invalid or expired. Check your confirmation email or contact our team.</p>
        </>
      )}
      {booking.data && (
        <>
          <h1>{booking.data.status === 'cancelled' ? 'Booking cancelled' : 'Your consultation is confirmed'}</h1>
          <p className="booking-reference">Reference <strong>{booking.data.ref}</strong></p>

          {booking.data.status === 'cancelled' ? (
            <p className="booking-cancelled-note">
              This consultation has been cancelled and the time slot has been released.
            </p>
          ) : (
            <>
              <div className="booking-summary">
                <p><strong>{booking.data.meetingType}</strong></p>
                <p>{meetingDate}</p>
                <a href={booking.data.meetingUrl} target="_blank" rel="noopener noreferrer">
                  <Video size={16} aria-hidden="true" /> Join Jitsi video meeting
                </a>
              </div>
              <div className="preparation-list">
                <h2>What happens next</h2>
                <ul>
                  <li>Save this page or your confirmation email to manage your booking later.</li>
                  <li>Add the meeting to your calendar using the button below.</li>
                  <li>Join the video link a few minutes early with any helpful notes or links.</li>
                </ul>
              </div>
              <div className="booking-actions">
                <button className="button button-primary" type="button" onClick={downloadCalendar}>
                  <Download size={16} aria-hidden="true" /> Add to calendar (.ics)
                </button>
                <a className="button button-secondary" href={bookingIcsUrl(booking.data.ref, booking.data.manageToken)}>
                  Direct calendar link
                </a>
                <button
                  className="button button-danger"
                  type="button"
                  disabled={cancel.isPending}
                  onClick={() => setCancelOpen(true)}
                >
                  Cancel booking
                </button>
              </div>
              {cancel.isError && (
                <FormError message={cancel.error instanceof Error ? cancel.error.message : 'This booking could not be cancelled.'} />
              )}
              <p className="manage-note">
                Manage link:{' '}
                <Link to={`/booking/manage?reference=${encodeURIComponent(booking.data.ref)}&token=${encodeURIComponent(booking.data.manageToken)}`}>
                  open your secure manage page
                </Link>
              </p>
            </>
          )}
        </>
      )}

      <Link className="button button-secondary" to="/booking">
        {booking.data?.status === 'cancelled' ? 'Book another consultation' : 'Back to booking'}
      </Link>

      <Modal open={cancelOpen} title="Cancel this consultation?" onClose={() => setCancelOpen(false)}>
        <p className="modal-copy">
          Your time slot will be released immediately so someone else can book it. We will send a cancellation email confirmation.
        </p>
        <div className="lead-field">
          <label htmlFor="cancel-reason">Reason (optional)</label>
          <textarea
            id="cancel-reason"
            rows={3}
            value={cancelReason}
            onChange={(event) => setCancelReason(event.target.value)}
            placeholder="Let us know if you would like to reschedule later."
          />
        </div>
        <div className="modal-actions">
          <button className="button button-secondary" type="button" onClick={() => setCancelOpen(false)}>
            Keep booking
          </button>
          <button
            className="button button-danger"
            type="button"
            disabled={cancel.isPending}
            onClick={() => cancel.mutate()}
          >
            {cancel.isPending ? 'Cancelling…' : 'Yes, cancel consultation'}
          </button>
        </div>
      </Modal>
    </div>
  )
}

export function ContactPageContent() {
  const [receipt, setReceipt] = useState<ContactReceipt | null>(null)
  const [submitError, setSubmitError] = useState('')
  const [errorSeq, setErrorSeq] = useState(0)
  const [formStartedAt] = useState(() => Date.now())
  const errorSummaryRef = useRef<HTMLDivElement | null>(null)
  const whatsapp = whatsappLink('Hello Ismail Software House, I would like to ask a question.')

  useEffect(() => {
    if (errorSeq > 0) errorSummaryRef.current?.focus()
  }, [errorSeq])

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ContactSubmission>({
    resolver: zodResolver(contactSchema),
    defaultValues: { name: '', email: '', phone: '', company: '', message: '', website: '', consent: false },
  })

  function focusErrorSummary() {
    setErrorSeq((n) => n + 1)
  }

  async function submit(values: ContactSubmission) {
    setSubmitError('')
    try {
      setReceipt(await submitContact({ ...values, formStartedAt }))
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'We could not send your message.')
      focusErrorSummary()
    }
  }

  if (receipt) return <ContactReceiptView receipt={receipt} />

  return (
    <div className="contact-layout">
      <aside className="contact-info">
        <span className="section-kicker">CONTACT</span>
        <h1>Talk with us directly.</h1>
        <p>Ask a question about a website, web app, mobile app, or custom tool. To reserve a time slot directly, book a free consultation.</p>
        <ul className="pg-contact">
          <li><MapPin size={17} aria-hidden="true" /> {siteInfo.location}</li>
          <li><Clock size={17} aria-hidden="true" /> {siteInfo.hours}</li>
          {siteInfo.email && (
            <li><Mail size={17} aria-hidden="true" /> <a href={`mailto:${siteInfo.email}`}>{siteInfo.email}</a></li>
          )}
          {whatsapp && (
            <li><MessageCircle size={17} aria-hidden="true" /> <a href={whatsapp} target="_blank" rel="noopener noreferrer">Chat on WhatsApp</a></li>
          )}
        </ul>
        <div className="contact-cta-box">
          <strong>Prefer a live call?</strong>
          <p>Choose a date and time in under two minutes.</p>
          <Link className="button button-secondary" to="/booking">
            Book a consultation <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </aside>

      <div className="lead-form-shell">
        <div className="lead-form-heading">
          <span className="section-kicker">SEND A MESSAGE</span>
          <h2>How can we help?</h2>
        </div>

        {submitError && <FormError message={submitError} summaryRef={errorSummaryRef} />}

        <form className="lead-form lead-step" onSubmit={handleSubmit(submit, () => {
          setSubmitError('Please check the highlighted fields and try again.')
          focusErrorSummary()
        })} noValidate>
          <div className="lead-form-grid">
            <TextField id="contact-name" label="Name" autoComplete="name" {...register('name')} error={errors.name?.message} />
            <TextField id="contact-email" label="Email" type="email" autoComplete="email" {...register('email')} error={errors.email?.message} />
            <TextField id="contact-phone" label="Phone (optional)" type="tel" autoComplete="tel" {...register('phone')} error={errors.phone?.message} />
            <TextField id="contact-company" label="Company (optional)" autoComplete="organization" {...register('company')} error={errors.company?.message} />
          </div>

          <div className="lead-field">
            <label htmlFor="contact-message">Your message</label>
            <textarea
              id="contact-message"
              rows={5}
              placeholder="Share what you need help with and we will respond by email."
              {...register('message')}
              aria-invalid={Boolean(errors.message)}
              aria-describedby={errors.message ? 'contact-message-error' : undefined}
            />
            {errors.message && <small id="contact-message-error" className="field-error" role="alert">{errors.message.message}</small>}
          </div>

          <label className="honeypot-field" aria-hidden="true">
            Website
            <input tabIndex={-1} autoComplete="off" {...register('website')} />
          </label>

          <label className="consent-field">
            <input type="checkbox" {...register('consent')} aria-invalid={Boolean(errors.consent)} />
            <span>I agree that Ismail Software House may reply to this message by email.</span>
          </label>
          {errors.consent && <small className="field-error" role="alert">{errors.consent.message}</small>}

          <button className="button button-primary" type="submit" disabled={isSubmitting}>
            {isSubmitting ? <LoaderCircle className="spin" size={16} /> : <Send size={16} aria-hidden="true" />}
            {isSubmitting ? 'Sending…' : 'Send message'}
          </button>
        </form>
      </div>
    </div>
  )
}

export function ContactTrackingPage() {
  const [params, setParams] = useSearchParams()
  const urlToken = params.get('token') || ''
  const urlReference = params.get('reference') || ''
  const [refInput, setRefInput] = useState(urlReference)
  const [tokenInput, setTokenInput] = useState(urlToken)

  const hasParams = urlReference.trim().length > 0 && urlToken.trim().length >= 40
  const tracking = useQuery({
    queryKey: ['contact-tracking', urlReference, urlToken],
    queryFn: () => getContactTracking(urlReference, urlToken),
    enabled: hasParams,
    retry: false,
  })

  function handleLookup(event: React.FormEvent) {
    event.preventDefault()
    setParams({
      reference: refInput.trim().toUpperCase(),
      token: tokenInput.trim(),
    })
  }

  return (
    <div className="tracking-card">
      <span className="section-kicker">REQUEST STATUS</span>
      <h1>Track your message</h1>
      <p>Enter your public reference and secret tracking token from your confirmation email. Only status and dates are shown here — never personal details.</p>

      <form className="lead-step tracking-form" onSubmit={handleLookup}>
        <TextField
          id="track-ref"
          label="Reference"
          placeholder="ISH-XXXXXX"
          value={refInput}
          onChange={(event) => setRefInput(event.target.value)}
        />
        <TextField
          id="track-token"
          label="Tracking token"
          placeholder="Paste the token from your email link"
          value={tokenInput}
          onChange={(event) => setTokenInput(event.target.value)}
        />
        <button className="button button-primary" type="submit">
          <Search size={16} aria-hidden="true" /> Check status
        </button>
      </form>

      {hasParams && tracking.isLoading && (
        <div className="content-state" role="status">Checking your tracking link…</div>
      )}
      {hasParams && tracking.isError && (
        <FormError message="No request matched that reference and token, or the link has expired." />
      )}
      {tracking.data && (
        <div className="tracking-result" role="status" aria-live="polite">
          <div className="tracking-status">
            <span>Reference <strong>{tracking.data.ref}</strong></span>
            <span className="status-pill">{tracking.data.status}</span>
          </div>
          <p className="tracking-dates">
            Submitted: {formatPakistanDateTime(tracking.data.submittedAt)}<br />
            Last updated: {formatPakistanDateTime(tracking.data.updatedAt)}
          </p>
        </div>
      )}
    </div>
  )
}

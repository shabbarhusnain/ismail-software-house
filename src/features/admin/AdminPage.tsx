import { Copy, Download, RefreshCw, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import { ThemeToggle } from '../../components/SiteLayout'
import { Modal } from '../../components/ui'
import { getPublicConfig } from '../../config/env'
import { apiFetch, extractApiError } from '../../services/publicContent'
import './admin.css'

type AdminTab = 'overview' | 'inquiries' | 'bookings' | 'availability' | 'content' | 'email' | 'audit'
type ContentKind = 'services' | 'plans' | 'case-studies' | 'posts' | 'faqs' | 'testimonials'

type Stats = {
  newInquiries: number
  upcomingBookings: number
  failedEmails: number
  totalServices: number
  publishedWork: number
}
type Row = Record<string, unknown>

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const splitLines = (value: string) => value.split('\n').map((s) => s.trim()).filter(Boolean)
const joinLines = (value: unknown) => (Array.isArray(value) ? value.map(String).join('\n') : '')

function formatDateTime(value: unknown) {
  if (!value) return '—'
  const date = new Date(String(value))
  if (!Number.isFinite(date.getTime())) return String(value)
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Karachi',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date)
}

function slugifyLocal(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

export default function AdminPage() {
  const apiBase = getPublicConfig().apiUrl
  const [token, setToken] = useState(() => sessionStorage.getItem('ish-admin-token') || '')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loginBusy, setLoginBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [tab, setTab] = useState<AdminTab>('overview')

  const [stats, setStats] = useState<Stats | null>(null)
  const [inquiries, setInquiries] = useState<Row[]>([])
  const [inquiryFilter, setInquiryFilter] = useState('all')
  const [selectedInquiry, setSelectedInquiry] = useState<Row | null>(null)
  const [inquiryNotes, setInquiryNotes] = useState('')

  const [bookings, setBookings] = useState<Row[]>([])
  const [bookingFilter, setBookingFilter] = useState<'upcoming' | 'past' | 'all'>('upcoming')
  const [selectedBooking, setSelectedBooking] = useState<Row | null>(null)
  const [cancelTarget, setCancelTarget] = useState<Row | null>(null)
  const [cancelReason, setCancelReason] = useState('')

  const [rules, setRules] = useState<Row[]>([])
  const [blockedDates, setBlockedDates] = useState<Row[]>([])
  const [meetingTypes, setMeetingTypes] = useState<Row[]>([])
  const [settings, setSettings] = useState({ company_name: 'Ismail Software House', min_notice_hours: '24', max_days_ahead: '60' })
  const [newRule, setNewRule] = useState({ weekday: 1, startTime: '09:00', endTime: '17:00', bufferMin: 15 })
  const [newBlocked, setNewBlocked] = useState({ date: '', endDate: '', reason: '' })
  const [newMeetingType, setNewMeetingType] = useState({ name: '', durationMin: 30, bufferMin: 15, description: '' })

  const [contentKind, setContentKind] = useState<ContentKind>('services')
  const [contentRows, setContentRows] = useState<Row[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState<Record<string, unknown>>({})

  const [outboxRows, setOutboxRows] = useState<Row[]>([])
  const [auditRows, setAuditRows] = useState<Row[]>([])
  const [retentionModalOpen, setRetentionModalOpen] = useState(false)

  const flash = (message: string) => {
    setNotice(message)
    window.setTimeout(() => setNotice(''), 4000)
  }

  const adminRequest = useCallback(async (path: string, options: RequestInit = {}) => {
    const response = await apiFetch(`${apiBase}/api/v1/admin${path}`, {
      ...options,
      headers: {
        ...(options.body ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    })
    if (response.status === 401) {
      sessionStorage.removeItem('ish-admin-token')
      setToken('')
      throw new Error('Your session expired. Please sign in again.')
    }
    const body = await response.json().catch(() => null)
    if (!response.ok) {
      throw new Error(extractApiError(body, 'Request failed.'))
    }
    return body
  }, [apiBase, token])

  const loadStats = useCallback(() => {
    if (!token) return
    adminRequest('/stats').then(setStats).catch((err) => setError(err instanceof Error ? err.message : 'Could not load overview'))
  }, [adminRequest, token])

  const loadInquiries = useCallback(() => {
    if (!token) return
    const qs = inquiryFilter === 'all' ? '' : `?status=${encodeURIComponent(inquiryFilter)}`
    adminRequest(`/contact-requests${qs}`)
      .then((rows) => setInquiries(rows))
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load inquiries'))
  }, [adminRequest, inquiryFilter, token])

  const loadBookings = useCallback(() => {
    if (!token) return
    adminRequest(`/bookings?filter=${encodeURIComponent(bookingFilter)}`)
      .then((rows) => setBookings(rows))
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load bookings'))
  }, [adminRequest, bookingFilter, token])

  const loadAvailability = useCallback(() => {
    if (!token) return
    Promise.all([
      adminRequest('/availability-rules'),
      adminRequest('/blocked-dates'),
      adminRequest('/meeting-types'),
      adminRequest('/settings'),
    ])
      .then(([r, b, m, s]) => {
        setRules(r)
        setBlockedDates(b)
        setMeetingTypes(m)
        setSettings({
          company_name: String(s.company_name || 'Ismail Software House'),
          min_notice_hours: String(s.min_notice_hours || '24'),
          max_days_ahead: String(s.max_days_ahead || '60'),
        })
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load availability'))
  }, [adminRequest, token])

  const loadContent = useCallback(() => {
    if (!token) return
    adminRequest(`/${contentKind}`)
      .then((rows) => setContentRows(rows))
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load content'))
  }, [adminRequest, contentKind, token])

  useEffect(() => {
    if (!token) return
    let cancelled = false
    const run = async () => {
      try {
        if (tab === 'overview') {
          const data = await adminRequest('/stats')
          if (!cancelled) setStats(data)
        } else if (tab === 'inquiries') {
          const qs = inquiryFilter === 'all' ? '' : `?status=${encodeURIComponent(inquiryFilter)}`
          const data = await adminRequest(`/contact-requests${qs}`)
          if (!cancelled) setInquiries(data)
        } else if (tab === 'bookings') {
          const data = await adminRequest(`/bookings?filter=${encodeURIComponent(bookingFilter)}`)
          if (!cancelled) setBookings(data)
        } else if (tab === 'availability') {
          const [r, b, m, s] = await Promise.all([
            adminRequest('/availability-rules'),
            adminRequest('/blocked-dates'),
            adminRequest('/meeting-types'),
            adminRequest('/settings'),
          ])
          if (!cancelled) {
            setRules(r)
            setBlockedDates(b)
            setMeetingTypes(m)
            setSettings({
              company_name: String(s.company_name || 'Ismail Software House'),
              min_notice_hours: String(s.min_notice_hours || '24'),
              max_days_ahead: String(s.max_days_ahead || '60'),
            })
          }
        } else if (tab === 'content') {
          const data = await adminRequest(`/${contentKind}`)
          if (!cancelled) setContentRows(data)
        } else if (tab === 'email') {
          const data = await adminRequest('/email-outbox')
          if (!cancelled) setOutboxRows(data)
        } else if (tab === 'audit') {
          const data = await adminRequest('/audit-log')
          if (!cancelled) setAuditRows(data)
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load admin data.')
      }
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [adminRequest, bookingFilter, contentKind, inquiryFilter, tab, token])

  function resetDraftFor(kind: ContentKind) {
    setEditingId(null)
    if (kind === 'services') {
      setDraft({ name: '', slug: '', summary: '', body: '', deliverables: '', techTags: '', timelineRange: '', sortOrder: 0, published: true })
    } else if (kind === 'plans') {
      setDraft({ name: '', description: '', priceFromPKR: '', priceFromUSD: '', features: '', sortOrder: 0, published: true })
    } else if (kind === 'case-studies') {
      setDraft({ title: '', slug: '', kind: 'own_project', clientName: '', summary: '', challenge: '', solution: '', results: '', stack: '', duration: '', published: false })
    } else if (kind === 'posts') {
      setDraft({ title: '', slug: '', excerpt: '', body: '', tags: '', seoTitle: '', seoDescription: '', published: false })
    } else if (kind === 'faqs') {
      setDraft({ question: '', answer: '', scope: 'home', sortOrder: 0, published: true })
    } else {
      setDraft({ quote: '', authorName: '', role: '', company: '', verified: false, consentToPublish: false, published: false })
    }
  }

  const selectTab = (next: AdminTab) => {
    setError('')
    setTab(next)
  }

  const selectContentKind = (next: ContentKind) => {
    setError('')
    setContentKind(next)
    resetDraftFor(next)
  }

  async function login(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    setLoginBusy(true)
    try {
      const response = await apiFetch(`${apiBase}/api/v1/admin/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const body = await response.json().catch(() => null)
      if (!response.ok) throw new Error(extractApiError(body, 'Invalid email or password.'))
      sessionStorage.setItem('ish-admin-token', body.token)
      setToken(body.token)
      setPassword('')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Login failed.')
    } finally {
      setLoginBusy(false)
    }
  }

  async function logout() {
    await adminRequest('/logout', { method: 'POST' }).catch(() => {})
    sessionStorage.removeItem('ish-admin-token')
    setToken('')
    setStats(null)
  }

  async function downloadCsv(kind: 'contact-requests' | 'bookings') {
    try {
      const response = await apiFetch(`${apiBase}/api/v1/admin/export/${kind}.csv`, {
        headers: { authorization: `Bearer ${token}` },
      })
      if (!response.ok) throw new Error('CSV export failed.')
      const blob = await response.blob()
      const href = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = href
      link.download = `${kind}.csv`
      link.click()
      URL.revokeObjectURL(href)
      flash(`Exported ${kind}.csv`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.')
    }
  }

  async function saveInquiry(id: string, status: string, notes: string) {
    try {
      await adminRequest(`/contact-requests/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, notes }),
      })
      flash('Inquiry updated.')
      loadInquiries()
      loadStats()
      if (selectedInquiry && selectedInquiry.id === id) {
        setSelectedInquiry({ ...selectedInquiry, status, notes })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update inquiry.')
    }
  }

  async function updateBookingStatus(id: string, status: string, reason = '') {
    try {
      await adminRequest(`/bookings/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, cancelReason: reason }),
      })
      setCancelTarget(null)
      setCancelReason('')
      flash(`Booking marked ${status}.`)
      loadBookings()
      loadStats()
      if (selectedBooking && selectedBooking.id === id) {
        setSelectedBooking({ ...selectedBooking, status, cancel_reason: reason })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update booking.')
    }
  }

  async function saveContent(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    try {
      let payload: Record<string, unknown> = {}
      if (contentKind === 'services') {
        const name = String(draft.name || '').trim()
        payload = {
          name,
          slug: String(draft.slug || '').trim() || slugifyLocal(name),
          summary: String(draft.summary || '').trim(),
          body: String(draft.body || ''),
          deliverables: splitLines(String(draft.deliverables || '')),
          techTags: splitLines(String(draft.techTags || '')),
          timelineRange: String(draft.timelineRange || '').trim(),
          sortOrder: Number(draft.sortOrder || 0),
          published: Boolean(draft.published),
        }
      } else if (contentKind === 'plans') {
        payload = {
          name: String(draft.name || '').trim(),
          description: String(draft.description || '').trim(),
          priceFromPKR: draft.priceFromPKR === '' || draft.priceFromPKR === null ? null : Number(draft.priceFromPKR),
          priceFromUSD: draft.priceFromUSD === '' || draft.priceFromUSD === null ? null : Number(draft.priceFromUSD),
          features: splitLines(String(draft.features || '')),
          sortOrder: Number(draft.sortOrder || 0),
          published: Boolean(draft.published),
        }
      } else if (contentKind === 'case-studies') {
        const title = String(draft.title || '').trim()
        payload = {
          title,
          slug: String(draft.slug || '').trim() || slugifyLocal(title),
          kind: draft.kind === 'own_project' ? 'own_project' : 'client',
          clientName: String(draft.clientName || '').trim(),
          summary: String(draft.summary || '').trim(),
          challenge: String(draft.challenge || ''),
          solution: String(draft.solution || ''),
          results: splitLines(String(draft.results || '')),
          stack: splitLines(String(draft.stack || '')),
          duration: String(draft.duration || '').trim(),
          published: Boolean(draft.published),
        }
      } else if (contentKind === 'posts') {
        const title = String(draft.title || '').trim()
        payload = {
          title,
          slug: String(draft.slug || '').trim() || slugifyLocal(title),
          excerpt: String(draft.excerpt || '').trim(),
          body: String(draft.body || ''),
          tags: splitLines(String(draft.tags || '')),
          seoTitle: String(draft.seoTitle || '').trim(),
          seoDescription: String(draft.seoDescription || '').trim(),
          published: Boolean(draft.published),
        }
      } else if (contentKind === 'faqs') {
        payload = {
          question: String(draft.question || '').trim(),
          answer: String(draft.answer || '').trim(),
          scope: String(draft.scope || 'home'),
          sortOrder: Number(draft.sortOrder || 0),
          published: Boolean(draft.published),
        }
      } else {
        payload = {
          quote: String(draft.quote || '').trim(),
          authorName: String(draft.authorName || '').trim(),
          role: String(draft.role || '').trim(),
          company: String(draft.company || '').trim(),
          verified: Boolean(draft.verified),
          consentToPublish: Boolean(draft.consentToPublish),
          published: Boolean(draft.published),
        }
      }

      if (editingId) {
        await adminRequest(`/${contentKind}/${encodeURIComponent(editingId)}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        })
        flash('Updated successfully.')
      } else {
        await adminRequest(`/${contentKind}`, {
          method: 'POST',
          body: JSON.stringify(payload),
        })
        flash('Created successfully.')
      }
      resetDraftFor(contentKind)
      loadContent()
      loadStats()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save content.')
    }
  }

  function startEdit(row: Row) {
    setEditingId(String(row.id))
    if (contentKind === 'services') {
      setDraft({
        ...row,
        deliverables: joinLines(row.deliverables),
        techTags: joinLines(row.techTags),
      })
    } else if (contentKind === 'plans') {
      setDraft({
        ...row,
        priceFromPKR: row.priceFromPKR ?? '',
        priceFromUSD: row.priceFromUSD ?? '',
        features: joinLines(row.features),
      })
    } else if (contentKind === 'case-studies') {
      setDraft({
        ...row,
        results: joinLines(row.results),
        stack: joinLines(row.stack),
      })
    } else if (contentKind === 'posts') {
      setDraft({
        ...row,
        tags: joinLines(row.tags),
      })
    } else {
      setDraft({ ...row })
    }
  }

  async function deleteContent(id: string) {
    try {
      await adminRequest(`/${contentKind}/${encodeURIComponent(id)}`, { method: 'DELETE' })
      flash('Deleted.')
      if (editingId === id) resetDraftFor(contentKind)
      loadContent()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete.')
    }
  }

  async function runSeed() {
    try {
      const result = await adminRequest('/seed', { method: 'POST' })
      flash(result.seeded ? 'Default services, plans, FAQs, and hours added.' : 'Database already contains services.')
      loadStats()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Seed failed.')
    }
  }

  async function runRetentionPurge() {
    try {
      const result = await adminRequest('/retention?confirm=true', { method: 'DELETE' })
      setRetentionModalOpen(false)
      flash(`Removed ${result.deletedLeads} old inquiries and ${result.deletedBookings} old bookings.`)
      loadStats()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Retention cleanup failed.')
    }
  }

  if (!token) {
    return (
      <main className="admin-page">
        <Helmet>
          <title>Admin Login | Ismail Software House</title>
          <meta name="robots" content="noindex, nofollow" />
        </Helmet>
        <div className="admin-header">
          <Link to="/" className="button button-secondary">← Back to site</Link>
          <ThemeToggle />
        </div>
        <form className="admin-login" onSubmit={login}>
          <span className="section-kicker">OWNER ACCESS</span>
          <h1>Admin login</h1>
          <label>
            Email
            <input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label>
            Password
            <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          {error && <div className="lead-error" role="alert">{error}</div>}
          <button className="button button-primary" type="submit" disabled={loginBusy}>
            {loginBusy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </main>
    )
  }

  return (
    <main className="admin-page">
      <Helmet>
        <title>Owner Admin | Ismail Software House</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>

      <header className="admin-header">
        <div>
          <span className="section-kicker">OWNER AREA</span>
          <h1>Ismail Software House</h1>
        </div>
        <div className="admin-header-actions">
          <ThemeToggle />
          <Link className="button button-secondary" to="/">View site</Link>
          <button className="button button-secondary" type="button" onClick={() => void logout()}>Sign out</button>
        </div>
      </header>

      <nav className="admin-tabs" aria-label="Admin sections">
        {(
          [
            ['overview', 'Overview'],
            ['inquiries', 'Inquiries'],
            ['bookings', 'Bookings'],
            ['availability', 'Availability'],
            ['content', 'Content'],
            ['email', 'Email log'],
            ['audit', 'Audit log'],
          ] as [AdminTab, string][]
        ).map(([key, label]) => (
          <button key={key} type="button" className={tab === key ? 'active' : ''} onClick={() => selectTab(key)}>
            {label}
          </button>
        ))}
      </nav>

      {error && <div className="lead-error" role="alert">{error}</div>}
      {notice && <div className="admin-banner" role="status">{notice}</div>}

      {/* ---------- OVERVIEW ---------- */}
      {tab === 'overview' && (
        <>
          <section className="admin-stats" aria-label="Live counts">
            <article><span>New inquiries</span><strong>{stats?.newInquiries ?? 0}</strong></article>
            <article><span>Upcoming bookings</span><strong>{stats?.upcomingBookings ?? 0}</strong></article>
            <article><span>Failed emails</span><strong>{stats?.failedEmails ?? 0}</strong></article>
            <article><span>Services</span><strong>{stats?.totalServices ?? 0}</strong></article>
            <article><span>Published work</span><strong>{stats?.publishedWork ?? 0}</strong></article>
          </section>

          {stats && stats.newInquiries === 0 && stats.upcomingBookings === 0 && stats.failedEmails === 0 && (
            <div className="admin-panel">
              <h2>All quiet right now</h2>
              <p style={{ color: 'var(--muted)', margin: 0 }}>
                There are no new inquiries, upcoming bookings, or failed emails yet.
              </p>
            </div>
          )}

          <div className="admin-panel">
            <h2>Quick actions &amp; maintenance</h2>
            <div className="admin-header-actions">
              <button className="button button-secondary" type="button" onClick={() => void downloadCsv('contact-requests')}>
                <Download size={16} /> Export inquiries CSV
              </button>
              <button className="button button-secondary" type="button" onClick={() => void downloadCsv('bookings')}>
                <Download size={16} /> Export bookings CSV
              </button>
              {stats?.totalServices === 0 && (
                <button className="button button-primary" type="button" onClick={() => void runSeed()}>
                  Seed default content
                </button>
              )}
              <button className="button button-danger" type="button" onClick={() => setRetentionModalOpen(true)}>
                <Trash2 size={16} /> Clean records older than 24 months
              </button>
            </div>
          </div>
        </>
      )}

      {/* ---------- INQUIRIES ---------- */}
      {tab === 'inquiries' && (
        <div className="admin-split">
          <div className="admin-panel">
            <div className="admin-toolbar">
              <div className="admin-filter-group">
                {['all', 'new', 'contacted', 'closed'].map((s) => (
                  <button key={s} type="button" className={`admin-filter-btn ${inquiryFilter === s ? 'active' : ''}`} onClick={() => setInquiryFilter(s)}>
                    {s}
                  </button>
                ))}
              </div>
              <button className="admin-mini-btn" type="button" onClick={() => void downloadCsv('contact-requests')}>
                Export CSV
              </button>
            </div>
            {inquiries.length === 0 ? (
              <div className="content-state">No inquiries found.</div>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead><tr><th>Ref</th><th>Name</th><th>Status</th><th>Date</th></tr></thead>
                  <tbody>
                    {inquiries.map((row) => (
                      <tr
                        key={String(row.id)}
                        className={selectedInquiry?.id === row.id ? 'selected' : ''}
                        onClick={() => {
                          setSelectedInquiry(row)
                          setInquiryNotes(String(row.notes || ''))
                        }}
                        style={{ cursor: 'pointer' }}
                      >
                        <td><strong>{String(row.ref)}</strong></td>
                        <td>{String(row.name)}</td>
                        <td><span className={`admin-badge ${String(row.status)}`}>{String(row.status)}</span></td>
                        <td>{formatDateTime(row.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="admin-panel">
            {!selectedInquiry ? (
              <p style={{ color: 'var(--muted)' }}>Select an inquiry to view details, update status, or add private notes.</p>
            ) : (
              <div className="admin-form">
                <h2>{String(selectedInquiry.ref)} — {String(selectedInquiry.name)}</h2>
                <p style={{ margin: 0, color: 'var(--muted)', fontSize: 13 }}>
                  {String(selectedInquiry.email)}
                  {selectedInquiry.phone ? ` · ${String(selectedInquiry.phone)}` : ''}
                  {selectedInquiry.company ? ` · ${String(selectedInquiry.company)}` : ''}
                </p>
                <div className="admin-header-actions">
                  <button
                    className="admin-mini-btn"
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(String(selectedInquiry.email || ''))
                      flash('Email copied.')
                    }}
                  >
                    <Copy size={13} /> Copy reply email
                  </button>
                  <select
                    className="admin-inline-select"
                    aria-label="Inquiry status"
                    value={String(selectedInquiry.status || 'new')}
                    onChange={(e) => void saveInquiry(String(selectedInquiry.id), e.target.value, inquiryNotes)}
                  >
                    <option value="new">new</option>
                    <option value="contacted">contacted</option>
                    <option value="closed">closed</option>
                  </select>
                </div>
                <div className="admin-detail-pre">{String(selectedInquiry.message || '')}</div>
                <label>
                  Private notes
                  <textarea value={inquiryNotes} onChange={(e) => setInquiryNotes(e.target.value)} placeholder="Notes visible only to you" />
                </label>
                <button
                  className="button button-primary"
                  type="button"
                  onClick={() => void saveInquiry(String(selectedInquiry.id), String(selectedInquiry.status || 'new'), inquiryNotes)}
                >
                  Save notes
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------- BOOKINGS ---------- */}
      {tab === 'bookings' && (
        <div className="admin-split">
          <div className="admin-panel">
            <div className="admin-toolbar">
              <div className="admin-filter-group">
                {(['upcoming', 'past', 'all'] as const).map((f) => (
                  <button key={f} type="button" className={`admin-filter-btn ${bookingFilter === f ? 'active' : ''}`} onClick={() => setBookingFilter(f)}>
                    {f}
                  </button>
                ))}
              </div>
              <button className="admin-mini-btn" type="button" onClick={() => void downloadCsv('bookings')}>
                Export CSV
              </button>
            </div>
            {bookings.length === 0 ? (
              <div className="content-state">No {bookingFilter} bookings.</div>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead><tr><th>Ref</th><th>Client</th><th>When (PKT)</th><th>Status</th></tr></thead>
                  <tbody>
                    {bookings.map((row) => (
                      <tr
                        key={String(row.id)}
                        className={selectedBooking?.id === row.id ? 'selected' : ''}
                        onClick={() => setSelectedBooking(row)}
                        style={{ cursor: 'pointer' }}
                      >
                        <td><strong>{String(row.ref)}</strong></td>
                        <td>{String(row.name)}</td>
                        <td>{formatDateTime(row.starts_at)}</td>
                        <td><span className={`admin-badge ${String(row.status)}`}>{String(row.status)}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="admin-panel">
            {!selectedBooking ? (
              <p style={{ color: 'var(--muted)' }}>Select a booking to view the brief, meeting link, or update status.</p>
            ) : (
              <div className="admin-form">
                <h2>{String(selectedBooking.ref)} — {String(selectedBooking.name)}</h2>
                <p style={{ margin: 0, color: 'var(--muted)', fontSize: 13 }}>
                  {String(selectedBooking.email)} · {formatDateTime(selectedBooking.starts_at)}
                </p>
                {Boolean(selectedBooking.meeting_url) && (
                  <a className="button button-secondary" href={String(selectedBooking.meeting_url)} target="_blank" rel="noopener noreferrer">
                    Open Jitsi room
                  </a>
                )}
                <div className="admin-detail-pre">{String(selectedBooking.topic || '')}</div>
                <div className="admin-row-actions">
                  <button className="admin-mini-btn" type="button" onClick={() => void updateBookingStatus(String(selectedBooking.id), 'completed')}>
                    Mark completed
                  </button>
                  <button className="admin-mini-btn" type="button" onClick={() => void updateBookingStatus(String(selectedBooking.id), 'no_show')}>
                    Mark no-show
                  </button>
                  {selectedBooking.status !== 'cancelled' && (
                    <button className="admin-mini-btn danger" type="button" onClick={() => setCancelTarget(selectedBooking)}>
                      Cancel booking
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------- AVAILABILITY ---------- */}
      {tab === 'availability' && (
        <div className="admin-split">
          <div>
            <div className="admin-panel">
              <h2>Weekly hours (Asia/Karachi)</h2>
              <div className="admin-table-wrap" style={{ marginBottom: 14 }}>
                <table className="admin-table">
                  <thead><tr><th>Day</th><th>Hours</th><th>Buffer</th><th /></tr></thead>
                  <tbody>
                    {rules.map((r) => (
                      <tr key={String(r.id)}>
                        <td>{WEEKDAYS[Number(r.weekday)]}</td>
                        <td>{String(r.startTime)} – {String(r.endTime)}</td>
                        <td>{String(r.bufferMin)} min</td>
                        <td>
                          <button
                            className="admin-mini-btn danger"
                            type="button"
                            onClick={() => void adminRequest(`/availability-rules/${encodeURIComponent(String(r.id))}`, { method: 'DELETE' }).then(loadAvailability)}
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <form
                className="admin-form"
                onSubmit={(e) => {
                  e.preventDefault()
                  void adminRequest('/availability-rules', {
                    method: 'POST',
                    body: JSON.stringify({ ...newRule, meetingTypeIds: [], active: true }),
                  }).then(() => { flash('Rule added.'); loadAvailability() }).catch((err) => setError(err.message))
                }}
              >
                <div className="admin-form-grid">
                  <label>Day
                    <select value={newRule.weekday} onChange={(e) => setNewRule({ ...newRule, weekday: Number(e.target.value) })}>
                      {WEEKDAYS.map((day, idx) => <option key={day} value={idx}>{day}</option>)}
                    </select>
                  </label>
                  <label>Buffer (min)
                    <input type="number" min={0} max={120} value={newRule.bufferMin} onChange={(e) => setNewRule({ ...newRule, bufferMin: Number(e.target.value) })} />
                  </label>
                  <label>Start<input type="time" value={newRule.startTime} onChange={(e) => setNewRule({ ...newRule, startTime: e.target.value })} /></label>
                  <label>End<input type="time" value={newRule.endTime} onChange={(e) => setNewRule({ ...newRule, endTime: e.target.value })} /></label>
                </div>
                <button className="button button-primary" type="submit">Add hours</button>
              </form>
            </div>

            <div className="admin-panel">
              <h2>Blocked dates</h2>
              {blockedDates.length > 0 && (
                <div className="admin-table-wrap" style={{ marginBottom: 14 }}>
                  <table className="admin-table">
                    <thead><tr><th>Date</th><th>Reason</th><th /></tr></thead>
                    <tbody>
                      {blockedDates.map((d) => (
                        <tr key={String(d.id)}>
                          <td>{String(d.date)}{d.endDate ? ` → ${String(d.endDate)}` : ''}</td>
                          <td>{String(d.reason || '—')}</td>
                          <td>
                            <button
                              className="admin-mini-btn danger"
                              type="button"
                              onClick={() => void adminRequest(`/blocked-dates/${encodeURIComponent(String(d.id))}`, { method: 'DELETE' }).then(loadAvailability)}
                            >
                              Remove
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <form
                className="admin-form"
                onSubmit={(e) => {
                  e.preventDefault()
                  void adminRequest('/blocked-dates', { method: 'POST', body: JSON.stringify(newBlocked) })
                    .then(() => { setNewBlocked({ date: '', endDate: '', reason: '' }); flash('Blocked date saved.'); loadAvailability() })
                    .catch((err) => setError(err.message))
                }}
              >
                <div className="admin-form-grid">
                  <label>Start date<input type="date" required value={newBlocked.date} onChange={(e) => setNewBlocked({ ...newBlocked, date: e.target.value })} /></label>
                  <label>End date (optional)<input type="date" value={newBlocked.endDate} onChange={(e) => setNewBlocked({ ...newBlocked, endDate: e.target.value })} /></label>
                </div>
                <label>Reason<input value={newBlocked.reason} onChange={(e) => setNewBlocked({ ...newBlocked, reason: e.target.value })} placeholder="Holiday, travel, etc." /></label>
                <button className="button button-secondary" type="submit">Block date</button>
              </form>
            </div>
          </div>

          <div>
            <div className="admin-panel">
              <h2>Booking settings</h2>
              <form
                className="admin-form"
                onSubmit={(e) => {
                  e.preventDefault()
                  void adminRequest('/settings', {
                    method: 'PUT',
                    body: JSON.stringify({
                      company_name: settings.company_name,
                      min_notice_hours: Number(settings.min_notice_hours),
                      max_days_ahead: Number(settings.max_days_ahead),
                    }),
                  }).then(() => flash('Settings saved.')).catch((err) => setError(err.message))
                }}
              >
                <label>Company name<input value={settings.company_name} onChange={(e) => setSettings({ ...settings, company_name: e.target.value })} /></label>
                <div className="admin-form-grid">
                  <label>Minimum notice (hours)<input type="number" min={0} max={720} value={settings.min_notice_hours} onChange={(e) => setSettings({ ...settings, min_notice_hours: e.target.value })} /></label>
                  <label>Max days ahead<input type="number" min={1} max={365} value={settings.max_days_ahead} onChange={(e) => setSettings({ ...settings, max_days_ahead: e.target.value })} /></label>
                </div>
                <button className="button button-primary" type="submit">Save settings</button>
              </form>
            </div>

            <div className="admin-panel">
              <h2>Meeting types</h2>
              <div className="admin-table-wrap" style={{ marginBottom: 14 }}>
                <table className="admin-table">
                  <thead><tr><th>Name</th><th>Duration</th><th>Buffer</th></tr></thead>
                  <tbody>
                    {meetingTypes.map((m) => (
                      <tr key={String(m.id)}>
                        <td>{String(m.name)}</td>
                        <td>{String(m.durationMin)} min</td>
                        <td>{String(m.bufferMin)} min</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <form
                className="admin-form"
                onSubmit={(e) => {
                  e.preventDefault()
                  void adminRequest('/meeting-types', { method: 'POST', body: JSON.stringify({ ...newMeetingType, active: true }) })
                    .then(() => { setNewMeetingType({ name: '', durationMin: 30, bufferMin: 15, description: '' }); flash('Meeting type added.'); loadAvailability() })
                    .catch((err) => setError(err.message))
                }}
              >
                <label>Name<input required value={newMeetingType.name} onChange={(e) => setNewMeetingType({ ...newMeetingType, name: e.target.value })} /></label>
                <div className="admin-form-grid">
                  <label>Duration (min)<input type="number" min={15} max={240} value={newMeetingType.durationMin} onChange={(e) => setNewMeetingType({ ...newMeetingType, durationMin: Number(e.target.value) })} /></label>
                  <label>Buffer (min)<input type="number" min={0} max={120} value={newMeetingType.bufferMin} onChange={(e) => setNewMeetingType({ ...newMeetingType, bufferMin: Number(e.target.value) })} /></label>
                </div>
                <label>Description<input value={newMeetingType.description} onChange={(e) => setNewMeetingType({ ...newMeetingType, description: e.target.value })} /></label>
                <button className="button button-secondary" type="submit">Add meeting type</button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ---------- CONTENT ---------- */}
      {tab === 'content' && (
        <>
          <div className="admin-filter-group" style={{ marginBottom: 16 }}>
            {(
              [
                ['services', 'Services'],
                ['plans', 'Plans'],
                ['case-studies', 'Case studies'],
                ['posts', 'Posts'],
                ['faqs', 'FAQs'],
                ['testimonials', 'Testimonials'],
              ] as [ContentKind, string][]
            ).map(([k, label]) => (
              <button key={k} type="button" className={`admin-filter-btn ${contentKind === k ? 'active' : ''}`} onClick={() => selectContentKind(k)}>
                {label}
              </button>
            ))}
          </div>

          <div className="admin-split">
            <div className="admin-panel">
              <h2>Existing {contentKind}</h2>
              {contentRows.length === 0 ? (
                <div className="content-state">No records yet.</div>
              ) : (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead><tr><th>Title</th><th>Status</th><th>Actions</th></tr></thead>
                    <tbody>
                      {contentRows.map((row) => (
                        <tr key={String(row.id)}>
                          <td>{String(row.name || row.title || row.question || row.authorName || '')}</td>
                          <td>
                            <span className={`admin-badge ${row.published ? 'published' : ''}`}>
                              {row.published ? 'Published' : 'Draft'}
                            </span>
                          </td>
                          <td>
                            <div className="admin-row-actions">
                              <button className="admin-mini-btn" type="button" onClick={() => startEdit(row)}>Edit</button>
                              <button className="admin-mini-btn danger" type="button" onClick={() => void deleteContent(String(row.id))}>Delete</button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="admin-panel">
              <div className="admin-toolbar">
                <h2 style={{ margin: 0 }}>{editingId ? 'Edit item' : 'Create new'}</h2>
                {editingId && (
                  <button className="admin-mini-btn" type="button" onClick={() => resetDraftFor(contentKind)}>Cancel edit</button>
                )}
              </div>

              <form className="admin-form" onSubmit={saveContent}>
                {contentKind === 'services' && (
                  <>
                    <label>Name<input required value={String(draft.name || '')} onChange={(e) => setDraft({ ...draft, name: e.target.value, slug: editingId ? draft.slug : slugifyLocal(e.target.value) })} /></label>
                    <label>Slug<input value={String(draft.slug || '')} onChange={(e) => setDraft({ ...draft, slug: e.target.value })} /></label>
                    <label>Summary<textarea required value={String(draft.summary || '')} onChange={(e) => setDraft({ ...draft, summary: e.target.value })} /></label>
                    <label>Body (plain text, blank line between paragraphs)<textarea value={String(draft.body || '')} onChange={(e) => setDraft({ ...draft, body: e.target.value })} /></label>
                    <label>Deliverables (one per line)<textarea value={String(draft.deliverables || '')} onChange={(e) => setDraft({ ...draft, deliverables: e.target.value })} /></label>
                    <label>Tech tags (one per line)<textarea value={String(draft.techTags || '')} onChange={(e) => setDraft({ ...draft, techTags: e.target.value })} /></label>
                    <label>Timeline range<input value={String(draft.timelineRange || '')} onChange={(e) => setDraft({ ...draft, timelineRange: e.target.value })} /></label>
                    <label className="admin-checkbox"><input type="checkbox" checked={Boolean(draft.published)} onChange={(e) => setDraft({ ...draft, published: e.target.checked })} /> Published</label>
                  </>
                )}

                {contentKind === 'plans' && (
                  <>
                    <label>Name<input required value={String(draft.name || '')} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
                    <label>Description<textarea value={String(draft.description || '')} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></label>
                    <div className="admin-form-grid">
                      <label>Starting PKR (blank = Custom quote)<input type="number" value={String(draft.priceFromPKR ?? '')} onChange={(e) => setDraft({ ...draft, priceFromPKR: e.target.value })} /></label>
                      <label>Starting USD (optional)<input type="number" value={String(draft.priceFromUSD ?? '')} onChange={(e) => setDraft({ ...draft, priceFromUSD: e.target.value })} /></label>
                    </div>
                    <label>Features (one per line)<textarea value={String(draft.features || '')} onChange={(e) => setDraft({ ...draft, features: e.target.value })} /></label>
                    <label className="admin-checkbox"><input type="checkbox" checked={Boolean(draft.published)} onChange={(e) => setDraft({ ...draft, published: e.target.checked })} /> Published</label>
                  </>
                )}

                {contentKind === 'case-studies' && (
                  <>
                    <label>Title<input required value={String(draft.title || '')} onChange={(e) => setDraft({ ...draft, title: e.target.value, slug: editingId ? draft.slug : slugifyLocal(e.target.value) })} /></label>
                    <div className="admin-form-grid">
                      <label>Slug<input value={String(draft.slug || '')} onChange={(e) => setDraft({ ...draft, slug: e.target.value })} /></label>
                      <label>Kind
                        <select value={String(draft.kind || 'own_project')} onChange={(e) => setDraft({ ...draft, kind: e.target.value })}>
                          <option value="own_project">Our own project</option>
                          <option value="client">Client project</option>
                        </select>
                      </label>
                    </div>
                    <label>Client name (leave blank for own project)<input value={String(draft.clientName || '')} onChange={(e) => setDraft({ ...draft, clientName: e.target.value })} /></label>
                    <label>Summary<textarea required value={String(draft.summary || '')} onChange={(e) => setDraft({ ...draft, summary: e.target.value })} /></label>
                    <label>Challenge<textarea value={String(draft.challenge || '')} onChange={(e) => setDraft({ ...draft, challenge: e.target.value })} /></label>
                    <label>Solution<textarea value={String(draft.solution || '')} onChange={(e) => setDraft({ ...draft, solution: e.target.value })} /></label>
                    <label>Results (one per line)<textarea value={String(draft.results || '')} onChange={(e) => setDraft({ ...draft, results: e.target.value })} /></label>
                    <label>Stack (one per line)<textarea value={String(draft.stack || '')} onChange={(e) => setDraft({ ...draft, stack: e.target.value })} /></label>
                    <label>Duration<input value={String(draft.duration || '')} onChange={(e) => setDraft({ ...draft, duration: e.target.value })} /></label>
                    <label className="admin-checkbox"><input type="checkbox" checked={Boolean(draft.published)} onChange={(e) => setDraft({ ...draft, published: e.target.checked })} /> Published</label>
                  </>
                )}

                {contentKind === 'posts' && (
                  <>
                    <label>Title<input required value={String(draft.title || '')} onChange={(e) => setDraft({ ...draft, title: e.target.value, slug: editingId ? draft.slug : slugifyLocal(e.target.value) })} /></label>
                    <label>Slug<input value={String(draft.slug || '')} onChange={(e) => setDraft({ ...draft, slug: e.target.value })} /></label>
                    <label>Excerpt<textarea value={String(draft.excerpt || '')} onChange={(e) => setDraft({ ...draft, excerpt: e.target.value })} /></label>
                    <label>Body (plain text, blank line between paragraphs)<textarea rows={6} value={String(draft.body || '')} onChange={(e) => setDraft({ ...draft, body: e.target.value })} /></label>
                    <label>Tags (one per line)<textarea value={String(draft.tags || '')} onChange={(e) => setDraft({ ...draft, tags: e.target.value })} /></label>
                    <label className="admin-checkbox"><input type="checkbox" checked={Boolean(draft.published)} onChange={(e) => setDraft({ ...draft, published: e.target.checked })} /> Published</label>
                  </>
                )}

                {contentKind === 'faqs' && (
                  <>
                    <label>Question<input required value={String(draft.question || '')} onChange={(e) => setDraft({ ...draft, question: e.target.value })} /></label>
                    <label>Answer<textarea required value={String(draft.answer || '')} onChange={(e) => setDraft({ ...draft, answer: e.target.value })} /></label>
                    <label>Scope
                      <select value={String(draft.scope || 'home')} onChange={(e) => setDraft({ ...draft, scope: e.target.value })}>
                        <option value="home">Home</option>
                        <option value="booking">Booking</option>
                        <option value="general">General</option>
                      </select>
                    </label>
                    <label className="admin-checkbox"><input type="checkbox" checked={Boolean(draft.published)} onChange={(e) => setDraft({ ...draft, published: e.target.checked })} /> Published</label>
                  </>
                )}

                {contentKind === 'testimonials' && (
                  <>
                    <label>Quote<textarea required value={String(draft.quote || '')} onChange={(e) => setDraft({ ...draft, quote: e.target.value })} /></label>
                    <label>Author name<input required value={String(draft.authorName || '')} onChange={(e) => setDraft({ ...draft, authorName: e.target.value })} /></label>
                    <div className="admin-form-grid">
                      <label>Role<input value={String(draft.role || '')} onChange={(e) => setDraft({ ...draft, role: e.target.value })} /></label>
                      <label>Company<input value={String(draft.company || '')} onChange={(e) => setDraft({ ...draft, company: e.target.value })} /></label>
                    </div>
                    <label className="admin-checkbox"><input type="checkbox" checked={Boolean(draft.verified)} onChange={(e) => setDraft({ ...draft, verified: e.target.checked, published: e.target.checked ? Boolean(draft.published) : false })} /> Verified real client quote</label>
                    <label className="admin-checkbox"><input type="checkbox" checked={Boolean(draft.consentToPublish)} onChange={(e) => setDraft({ ...draft, consentToPublish: e.target.checked, published: e.target.checked ? Boolean(draft.published) : false })} /> Consent to publish received</label>
                    <label className="admin-checkbox">
                      <input
                        type="checkbox"
                        disabled={!draft.verified || !draft.consentToPublish}
                        checked={Boolean(draft.published)}
                        onChange={(e) => setDraft({ ...draft, published: e.target.checked })}
                      />
                      Published (requires both checks above)
                    </label>
                  </>
                )}

                <button className="button button-primary" type="submit">{editingId ? 'Save changes' : 'Create'}</button>
              </form>

              <div className="admin-preview">
                <small>Live card preview</small>
                <h4>{String(draft.name || draft.title || draft.question || draft.authorName || 'Preview title')}</h4>
                <p>{String(draft.summary || draft.description || draft.excerpt || draft.answer || draft.quote || 'Fill in the fields above to preview how this appears publicly.')}</p>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ---------- EMAIL LOG ---------- */}
      {tab === 'email' && (
        <div className="admin-panel">
          <div className="admin-toolbar">
            <h2 style={{ margin: 0 }}>Email outbox</h2>
            <button className="admin-mini-btn" type="button" onClick={() => void adminRequest('/email-outbox').then(setOutboxRows)}>
              <RefreshCw size={13} /> Refresh
            </button>
          </div>
          {outboxRows.length === 0 ? (
            <div className="content-state">No emails queued yet.</div>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead><tr><th>Template</th><th>Recipient</th><th>Status</th><th>Attempts</th><th>Last error</th><th>Action</th></tr></thead>
                <tbody>
                  {outboxRows.map((row) => (
                    <tr key={String(row.id)}>
                      <td>{String(row.template)}</td>
                      <td>{String(row.recipient)}</td>
                      <td><span className={`admin-badge ${String(row.status)}`}>{String(row.status)}</span></td>
                      <td>{String(row.attempts)}</td>
                      <td>{String(row.last_error || '—')}</td>
                      <td>
                        {row.status === 'failed' && (
                          <button
                            className="admin-mini-btn"
                            type="button"
                            onClick={() => void adminRequest(`/email-outbox/${encodeURIComponent(String(row.id))}/retry`, { method: 'POST' })
                              .then(() => { flash('Email queued for retry.'); return adminRequest('/email-outbox').then(setOutboxRows) })
                              .catch((err) => setError(err.message))}
                          >
                            Retry
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ---------- AUDIT LOG ---------- */}
      {tab === 'audit' && (
        <div className="admin-panel">
          <h2>Recent admin actions</h2>
          {auditRows.length === 0 ? (
            <div className="content-state">No audit events recorded yet.</div>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Entity</th><th>ID</th></tr></thead>
                <tbody>
                  {auditRows.map((row) => (
                    <tr key={String(row.id)}>
                      <td>{formatDateTime(row.created_at)}</td>
                      <td>{String(row.actor)}</td>
                      <td>{String(row.action)}</td>
                      <td>{String(row.entity)}</td>
                      <td>{String(row.entity_id || '—')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <Modal open={Boolean(cancelTarget)} title="Cancel this booking?" onClose={() => setCancelTarget(null)}>
        <p className="modal-copy">
          Cancelling frees the slot immediately and sends a cancellation email to the visitor.
        </p>
        <div className="admin-form">
          <label>
            Reason (optional)
            <textarea value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
          </label>
          <div className="modal-actions">
            <button className="button button-secondary" type="button" onClick={() => setCancelTarget(null)}>Keep</button>
            <button
              className="button button-danger"
              type="button"
              onClick={() => cancelTarget && void updateBookingStatus(String(cancelTarget.id), 'cancelled', cancelReason)}
            >
              Cancel booking
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={retentionModalOpen} title="Delete records older than 24 months?" onClose={() => setRetentionModalOpen(false)}>
        <p className="modal-copy">
          This permanently removes inquiries and bookings created more than 24 months ago. Export CSV backups first if you need historical records.
        </p>
        <div className="modal-actions">
          <button className="button button-secondary" type="button" onClick={() => setRetentionModalOpen(false)}>Cancel</button>
          <button className="button button-danger" type="button" onClick={() => void runRetentionPurge()}>
            Permanently delete old records
          </button>
        </div>
      </Modal>
    </main>
  )
}

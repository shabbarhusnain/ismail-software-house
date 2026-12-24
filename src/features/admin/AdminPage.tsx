import { useEffect, useState } from 'react'
import { getPublicConfig } from '../../config/env'
import { Helmet } from 'react-helmet-async'

type Stats = { newInquiries: number; upcomingBookings: number; failedEmails: number }
type RecordItem = Record<string, unknown>

function api(path: string, options: RequestInit = {}) {
  const token = sessionStorage.getItem('ish-admin-token') || ''
  return fetch(`${getPublicConfig().apiUrl}/api/v1/admin${path}`, {
    ...options,
    headers: {
      accept: 'application/json',
      ...(options.body ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  })
}

export default function AdminPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [token, setToken] = useState(() => sessionStorage.getItem('ish-admin-token') || '')
  const [error, setError] = useState('')
  const [stats, setStats] = useState<Stats | null>(null)
  const [tab, setTab] = useState<'inquiries' | 'bookings' | 'email'>('inquiries')
  const [rows, setRows] = useState<RecordItem[]>([])

  async function load(path: string) {
    const response = await api(path)
    const body = await response.json()
    if (!response.ok) throw new Error(body.error?.message || 'Could not load admin data.')
    return body
  }

  useEffect(() => {
    if (!token) return
    load('/stats').then(setStats).catch((caught) => setError(caught instanceof Error ? caught.message : 'Could not load stats'))
  }, [token])

  useEffect(() => {
    if (!token) return
    const path = tab === 'inquiries'
      ? '/contact-requests'
      : tab === 'bookings'
        ? '/bookings'
        : '/email-outbox'
    load(path).then(setRows).catch((caught) => setError(caught instanceof Error ? caught.message : 'Could not load records'))
  }, [token, tab])

  async function login(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    try {
      const response = await fetch(`${getPublicConfig().apiUrl}/api/v1/admin/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error?.message || 'Login failed.')
      sessionStorage.setItem('ish-admin-token', body.token)
      setToken(body.token)
      setPassword('')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Login failed.')
    }
  }

  async function logout() {
    await api('/logout', { method: 'POST' }).catch(() => {})
    sessionStorage.removeItem('ish-admin-token')
    setToken('')
    setStats(null)
    setRows([])
  }

  if (!token) {
    return (
      <main className="admin-page">
        <Helmet><title>Admin Login | Ismail Software House</title><meta name="robots" content="noindex" /></Helmet>
        <form className="admin-login" onSubmit={login}>
          <span className="section-kicker">OWNER ACCESS</span>
          <h1>Admin login</h1>
          <label>Email<input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <label>Password<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
          {error && <div className="lead-error" role="alert">{error}</div>}
          <button className="button button-primary" type="submit">Sign in</button>
        </form>
      </main>
    )
  }

  return (
    <main className="admin-page">
      <Helmet><title>Owner Admin | Ismail Software House</title><meta name="robots" content="noindex" /></Helmet>
      <header className="admin-header">
        <div><span className="section-kicker">OWNER COMMAND CENTER</span><h1>Overview</h1></div>
        <button className="button button-secondary" type="button" onClick={logout}>Sign out</button>
      </header>
      {error && <div className="lead-error" role="alert">{error}</div>}
      {stats && (
        <section className="admin-stats" aria-label="Overview statistics">
          <article><span>New inquiries</span><strong>{stats.newInquiries}</strong></article>
          <article><span>Upcoming bookings</span><strong>{stats.upcomingBookings}</strong></article>
          <article><span>Failed emails</span><strong>{stats.failedEmails}</strong></article>
        </section>
      )}
      <nav className="admin-tabs" aria-label="Admin sections">
        <button type="button" className={tab === 'inquiries' ? 'active' : ''} onClick={() => setTab('inquiries')}>Inquiries</button>
        <button type="button" className={tab === 'bookings' ? 'active' : ''} onClick={() => setTab('bookings')}>Bookings</button>
        <button type="button" className={tab === 'email' ? 'active' : ''} onClick={() => setTab('email')}>Email log</button>
      </nav>
      <div className="admin-table-wrap">
        {rows.length === 0 ? (
          <div className="content-state">No {tab === 'email' ? 'email records' : tab} yet.</div>
        ) : (
          <table className="admin-table">
            <thead><tr>{Object.keys(rows[0]).map((key) => <th key={key}>{key}</th>)}</tr></thead>
            <tbody>{rows.map((row, index) => (
              <tr key={String(row.id || index)}>{Object.keys(rows[0]).map((key) => <td key={key}>{String(row[key] ?? '')}</td>)}</tr>
            ))}</tbody>
          </table>
        )}
      </div>
    </main>
  )
}

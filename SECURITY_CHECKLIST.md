# Security Checklist

The full checklist is not complete yet. Phase 8 will tick each item against code or tests.

| Area | Status | Evidence |
|---|---|---|
| HTTPS/HSTS | Partial | Helmet HSTS enabled; cloud TLS pending |
| Helmet CSP/security headers | Pass | [server/sqliteApp.js](/Users/shabar_husnain/Projects/ismail-software-house/server/sqliteApp.js) |
| Cloudflare header policy | Pass | [public/_headers](/Users/shabar_husnain/Projects/ismail-software-house/public/_headers) |
| CORS allowlist | Pass | Exact origin allowlist in server config |
| Zod body/query validation | Pass | Strict contact, slot, booking and login schemas |
| Parameterized SQL | Pass | SQLite prepared statements |
| Secrets outside Vite | Pass | Server-only `.env.backend`; public `.env` contains no secrets |
| Token hashing | Pass | Argon2 admin sessions and peppered SHA-256 tracking/manage tokens |
| Email outbox | Pass | Outbox table, retry metadata and Brevo/console provider |
| Admin authentication | Pass | Argon2 login, bearer session, logout and audit log |
| Request IDs | Pass | `X-Request-Id` generated for every response |
| Structured safe errors | Pass | Public safe error format and no SQL/stack output |
| Dependency audit | Pass | `npm audit` reports zero vulnerabilities |

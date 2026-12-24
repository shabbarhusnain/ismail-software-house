# Security Checklist

The full checklist is not complete yet. Phase 8 will tick each item against code or tests.

| Area | Status | Evidence |
|---|---|---|
| HTTPS/HSTS | Pending | Hosting configuration pending |
| Helmet headers | Partial | Existing Express/SQLite server |
| CORS allowlist | Partial | SQLite server has exact local origins |
| Zod body validation | Partial | Contact and booking routes |
| Parameterized SQL | Pending full audit | Repository migration pending |
| Secrets outside Vite | Partial | Root `.env` and server env separate |
| Token hashing | Partial | SQLite tracking/manage token hashes |
| Email outbox | Not started | Phase 3 |
| Admin authentication | Not started | Phase 7 |
| Request/log redaction | Not started | Phase 1/8 |
| Dependency audit | Partial | npm audit available |

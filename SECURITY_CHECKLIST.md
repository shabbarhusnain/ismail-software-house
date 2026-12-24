# Security Checklist

Every requirement from Section 8 of the Completion Plan, mapped to code or test evidence.

| Item | Status | Evidence |
|---|---|---|
| HTTPS & HSTS (`max-age=31536000; includeSubDomains`) | Pass | `server/createApp.js` (Helmet HSTS), `public/_headers` |
| API CSP (`default-src 'none'; frame-ancestors 'none'`) | Pass | `server/createApp.js`, verified in `server/test/api.test.js` |
| API `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `CORP: same-site`, `X-Powered-By` disabled | Pass | `server/createApp.js`, verified in `server/test/api.test.js` |
| Frontend `_headers` CSP, `Permissions-Policy`, `X-Frame-Options: DENY`, immutable asset cache | Pass | `public/_headers`, verified in `server/test/security.test.js` |
| Exact-match CORS allowlist (no wildcard, no credentials) | Pass | `server/createApp.js`, `server/config.js`, verified in `server/test/api.test.js` |
| Strict Zod validation on all inputs (`.strict()`, length limits) | Pass | `server/validation.js`, verified in `server/test/security.test.js` |
| JSON body size limit (`50kb`) | Pass | `server/createApp.js` |
| Parameterized SQL queries only (SQLite & PostgreSQL) | Pass | `server/db/sqlite.js`, `server/db/postgres.js`, `server/services/bookingService.js`, `server/routes/adminRoutes.js` |
| No `dangerouslySetInnerHTML` / React auto-escaping | Pass | Plain JSX rendering across `src/` |
| Email HTML escaping & header injection stripping | Pass | `server/security.js`, `server/email/templates.js`, verified in `server/test/security.test.js` |
| ICS CRLF framing & text escaping | Pass | `server/security.js`, verified in `server/test/security.test.js` & `api.test.js` |
| CSV formula-injection sanitization | Pass | `server/security.js`, `server/routes/adminRoutes.js`, verified in `server/test/security.test.js` |
| Per-IP & per-email rate limits (global, contact, booking, slots, lookup, login) | Pass | `server/createApp.js`, `server/routes/adminRoutes.js`, verified in `server/test/api.test.js` |
| `trust proxy` configured for Render | Pass | `server/createApp.js` (`TRUST_PROXY` env, default `1`) |
| Honeypot & minimum fill-time (3 s) bot protection | Pass | `server/createApp.js`, verified in `server/test/api.test.js` |
| Optional Cloudflare Turnstile verification | Pass | `server/security.js` (`verifyTurnstile`), `server/createApp.js` |
| Peppered SHA-256 token hashing + `timingSafeEqual` | Pass | `server/security.js`, verified in `server/test/security.test.js` & `api.test.js` |
| Argon2id admin password hashing + 8h DB sessions + audit log | Pass | `server/routes/adminRoutes.js`, `scripts/admin-hash-password.js`, verified in `server/test/api.test.js` |
| Testimonial publish guard (`verified && consentToPublish`) | Pass | `server/routes/adminRoutes.js`, `src/features/admin/AdminPage.tsx`, verified in `server/test/api.test.js` |
| Structured JSON logs with PII redaction | Pass | `server/logger.js` |
| Hashed IP and user agent (never raw stored) | Pass | `server/createApp.js` (`ip_hash`, `user_agent_hash`) |
| No secrets in client `.env` or repo; `.env*` git-ignored | Pass | `.gitignore`, `.env.example`, `.env.backend.example`, `server/test/security.test.js` |
| CI secret scan (gitleaks) & `npm audit` | Pass | `.github/workflows/ci.yml` |
| Dependabot configured for npm & GitHub Actions | Pass | `.github/dependabot.yml` |
| Retention cleanup (24 months) via Admin API & CLI script | Pass | `DELETE /api/v1/admin/retention`, `scripts/retention-purge.js` |
| Non-root Alpine Docker image + `HEALTHCHECK` | Pass | `Dockerfile` |
| Graceful shutdown (`SIGTERM`/`SIGINT`), request timeout (30 s), DB timeout (10 s), email timeout (10 s) | Pass | `server/app.js`, `server/db/postgres.js`, `server/email/provider.js` |
| Uniform error JSON without stack traces or SQL details | Pass | `server/createApp.js` |
| Browser CSP runtime check (no console violations) | Pending live run | Verify after Cloudflare Pages deploy or local Playwright run |

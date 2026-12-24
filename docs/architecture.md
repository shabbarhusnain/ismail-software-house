# Architecture Overview

## Stack
- **Frontend:** React 19, TypeScript, Vite, React Router, TanStack React Query, React Hook Form + Zod, Lucide icons, custom responsive CSS with single design-token source (`src/styles/tokens.css`).
- **Backend:** Node.js + Express (`server/createApp.js`), Helmet, exact-match CORS allowlist, `express-rate-limit`, Zod, Argon2id (`@node-rs/argon2`).
- **Database:** One unified adapter layer (`server/db/`) supporting SQLite (`node:sqlite`, local dev/tests) and PostgreSQL (`pg`, production on Neon with pooled connections & SSL).
- **Email:** Transactional outbox (`email_outbox`) with background worker, exponential backoff (1m, 5m, 30m, 2h), and pluggable providers (`BrevoProvider` HTTPS API for production, `ConsoleProvider` for dev/test).

## Hosting Flow
1. Visitors load static SPA files from **Cloudflare Pages** (global CDN, `_headers` CSP/HSTS, `_redirects` SPA fallback).
2. API requests go to **Render free Docker Web Service** (`/api/v1/*`, `/health`, `/ready`).
3. The API queries **Neon free PostgreSQL** (pooled, `max: 5`, `statement_timeout: 10000ms`, retry on wake-up).
4. Emails are enqueued into `email_outbox` and sent asynchronously over HTTPS via **Brevo**.
5. GitHub Actions `keep-warm.yml` pings `/health` every 10 minutes; `backup.yml` runs weekly `pg_dump`.

## Server Layering
- `server/config.js` — Zod-validated startup configuration.
- `server/db/` — Database adapters, numbered `schema_migrations` runner (with Postgres advisory lock), idempotent seed.
- `server/validation.js` — Strict Zod schemas for all public and admin routes.
- `server/security.js` — Token hashing (`pepperHash`), `timingSafeEqual`, Crockford references, ICS escaping, CSV formula sanitization, HTML escaping, optional Turnstile verification.
- `server/time.js` — Timezone-safe `Asia/Karachi` slot math via `Intl.DateTimeFormat`.
- `server/services/bookingService.js` — Atomic booking creation (SQLite serialized `BEGIN IMMEDIATE`, Postgres advisory xact locks + overlap check), slot engine, cancel, manage.
- `server/email/` — Outbox worker, templates (plain + escaped HTML + `.ics`), Brevo & console providers.
- `server/routes/adminRoutes.js` — Owner admin API with Bearer session auth, audit logging, CSV exports, retention cleanup.
- `server/createApp.js` — Express app factory shared by runtime (`server/app.js`) and tests (`server/test/api.test.js`).

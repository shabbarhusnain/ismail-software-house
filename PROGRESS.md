# Progress

## 2026-12-24

### Done

- Created the `complete-app` branch.
- Ran baseline lint, tests and build successfully.
- Audited the current app against `COMPLETION_PLAN.md`.
- Removed Appwrite runtime code/configuration references.
- Confirmed the SQLite API starts and serves health, services and booking options locally.
- Removed fake homepage portal/dashboard values.

### Current state

- The local SQLite API is usable.
- The baseline build passes.
- PostgreSQL and Docker live verification remain environment-dependent.
- Phases 1-11 are pending implementation.

### Next

- Phase 2: public content endpoint coverage and cache/ETag behavior.

### Phase 0 checks

- lint: pass

## 2026-12-24 — Phase 8

### Done

- Added Helmet CSP/security headers.
- Added Cloudflare `_headers` and `_redirects`.
- Added strict Zod unknown-field rejection to contact, slot, booking and login schemas.
- Added admin login rate limiting.
- Updated security checklist and evidence pointers.

### Checks

- lint: pass
- typecheck: pass
- test: pass
- build: pass
- live PostgreSQL smoke: not run because no valid local PostgreSQL credentials are provisioned
- typecheck: pass
- test: pass (3 tests)
- build: pass

## 2026-12-24 — Phase 6

### Done

- Verified public home, services, work, booking and 404 browser states.
- Confirmed work and content collections use honest empty states.
- Verified booking step 1 and step 2 render and meeting types load.
- Added `/booking/manage` route parity.
- Removed the remaining fake quote label and fake homepage dashboard copy.

### Checks

- lint: pass
- typecheck: pass
- test: pass
- build: pass
- browser smoke: home, services, work, booking and 404 pass

## 2026-12-24 — Phase 1

### Done

- Added validated server startup configuration.
- Added request ID headers and safe structured error responses.
- Added `/api/v1/health` and `/api/v1/ready`.
- Added direct `/api/v1` public, contact and booking routes.
- Kept the SQLite implementation isolated to development.

### Checks

- lint: pass with one existing React Hook Form warning
- typecheck: pass
- test: pass (5 tests)
- build: pass
- live smoke: health, ready and versioned services pass

## 2026-12-24 — Phase 2

### Done

- Added `/api/v1/services/:slug`.
- Added `/api/v1/case-studies/:slug`.
- Added `/api/v1/posts/:slug`.
- Added cache headers and ETags for public content.
- Testimonials return only published, verified records.
- Case studies and posts default to honest empty states when no real records exist.

### Checks

- lint: pass with one existing React Hook Form warning
- typecheck: pass
- test: pass
- build: pass
- live smoke: list/detail routes pass; conditional ETag request returns 304

## 2026-12-24 — Phase 3

### Done

- Contact submissions now create a persistent inquiry and email outbox items.
- Added console and Brevo email provider behavior with retry metadata.
- Honeypot submissions return silent success and do not persist leads.
- Tracking requires reference and token and returns only status/dates.
- Public references use readable Crockford-like IDs.

### Checks

- valid contact: HTTP 201
- honeypot: HTTP 202 and lead count unchanged
- tracking: HTTP 200 and reference matched
- outbox: accepted pending rows processed by the worker

## 2026-12-24 — Phase 4

### Done

- Added min-notice, max-days and blocked-date enforcement.
- Added overlap checks and booked-slot relisting after cancellation.
- Booking and cancellation emails now use the email outbox.
- Added reference+token manage and ICS endpoints.
- Added peppered token hashes.
- Verified 20-way concurrency against one slot.

### Checks

- concurrency: 1 success, 19 conflicts
- create: pass
- manage: pass
- ICS: pass
- cancel: pass
- slot relisted after cancellation: pass

## 2026-12-24 — Phase 7

### Done

- Added Argon2 owner password verification.
- Added 8-hour admin bearer sessions and logout deletion.
- Added overview stats, contact requests, bookings and email outbox admin reads.
- Added login/logout/audit/session server endpoints.
- Added an owner admin login and overview UI with no public index.

### Checks

- login: 200
- missing admin bearer: 401
- authenticated stats: 200
- logout: 200
- lint/typecheck/test/build: pass

## 2026-12-24 — Phase 5

### Done

- Added pre-paint theme selection with system preference and localStorage persistence.
- Made the theme toggle visible on phone and desktop navigation.
- Added local design tokens and removed third-party font CSS.
- Added API timeout/retry and waking-server copy handling.
- Added route scroll/reset, heading focus, skip-to-content and an error boundary.

### Checks

- lint: pass
- typecheck: pass
- test: pass
- build: pass

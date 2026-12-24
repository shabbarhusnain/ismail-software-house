# Ismail Software House: Completion Plan (Architecture, Design, Security, Free Hosting)

> **Audience:** GitHub Copilot (Agent mode) working alone, overnight.
> **Owner:** Shabbar (cannot answer questions while you work).
> **Goal:** Take the current app from "mostly built" to **fully functional, responsive, attractive, secure, fast, consistent, reliable and ready to deploy on free hosting**. The owner only has to click through the hosting steps afterwards.

---

## 0. How to work (read this first, follow it exactly)

### 0.1 Autonomous-run rules
1. **Never stop to ask the owner a question.** When something is unclear, pick the safest option that matches this document, write the choice and the reason in `DECISIONS.md`, and keep going.
2. Work on a branch called `complete-app`. Do not touch `main`. Never force-push.
3. Work **phase by phase** (Section 13). After every phase run the checks (`lint`, `typecheck`, `test`, `build`), fix every failure, then commit with a clear message and append a short entry to `PROGRESS.md` (what is done, what is left, what you decided).
4. If you run out of time or context, leave `PROGRESS.md` accurate so the owner can say "continue from PROGRESS.md" and you can resume.
5. **Audit before you change.** Phase 0 is reading the existing code. Keep what already works. Do not rewrite working code only to change style. Where this document conflicts with working existing code, prefer the working code and record it in `DECISIONS.md`.
6. **Never** read, print, log or commit real secrets. Only create `*.example` files with placeholders. Never hard-code the owner's personal phone, email or home address anywhere in code. Contact details come from environment variables.
7. **No fake content.** No invented clients, logos, testimonials, statistics, prices, progress bars or dashboards. Empty data must show an honest, designed empty state.
8. Do not add features outside this document. Do not add a client portal (explicitly out of scope).
9. When a library choice is not specified here, choose a mainstream, actively maintained, free (MIT/Apache/BSD) package and keep the dependency count low.

### 0.2 Definition of Done (the whole project)
- [ ] All routes in Section 6 work on desktop and phone, in dark and light theme.
- [ ] Every API endpoint in Section 5 exists, validated, rate-limited, tested.
- [ ] Booking, contact, tracking, cancellation and emails work end to end (email through the provider API; use a mock locally).
- [ ] Owner admin area works (Section 7).
- [ ] Security checklist in Section 8 is fully ticked in `SECURITY_CHECKLIST.md` with evidence (file or test name).
- [ ] Performance budgets in Section 9 are met (Lighthouse CI on Home, Services, Booking).
- [ ] `npm run lint`, `typecheck`, `test`, `build` all pass for client and server. Test suite runs against both SQLite and PostgreSQL.
- [ ] `HOSTING.md` exists with exact click-by-click steps (Section 12). `.env.example` files list every variable.
- [ ] `FINAL_REPORT.md` exists: what was built, test results, known limits, and what the owner must do manually.

---

## 1. Product summary

**Ismail Software House** is a small software company based in Bhowana, Chiniot, Pakistan. It builds websites, web apps, mobile apps and custom software for local and online clients.

**The website must:** explain the services clearly, build trust honestly, let a visitor **contact** the company or **book a free consultation** in under two minutes, and give the owner a simple private area to manage everything.

**Primary visitors:** local business owners (shops, schools, clinics) and online clients. Many use phones on mobile data. Design for slow networks and small screens first.

**Languages:** English UI. Keep all strings in one place (`client/src/content/`) so Urdu can be added later. Do not build RTL now.

**Out of scope (do not build):** client portal, payments, chat, user accounts for visitors, multi-admin roles, CMS rich-text editor beyond plain text + paragraphs.

---

## 2. Current stack (keep it)

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite, React Router |
| Data fetching | TanStack React Query |
| Forms | React Hook Form + Zod |
| UI | Lucide icons, custom responsive CSS (no UI framework) |
| Backend | Node.js + Express |
| Database | SQLite (local dev and tests), **PostgreSQL (production)** |
| Email | Nodemailer in dev/test only. **Production uses an HTTPS email API** (see 3.2) |
| Security | Helmet, CORS allowlist, rate limiting, honeypot, Zod, hashed tokens |
| Packaging | Docker, Docker Compose |
| Hosting target | Free tier (Section 3) |

Appwrite is **fully removed**. Do not reintroduce it. Remove any leftover Appwrite files, scripts, env variables and README text.

---

## 3. Free hosting architecture (verified facts and decisions)

### 3.1 Facts that drive the design (checked against provider docs, Dec 2026)
- **Render free web service:** sleeps after 15 minutes without traffic; its **filesystem is wiped** on redeploy, restart or spin-down (so **SQLite files are lost**); outbound **SMTP ports 25, 465 and 587 are blocked** (use an HTTPS email API); Render may restart it at any time; 750 free instance hours per month.
- **Render free Postgres:** expires 30 days after creation, 1 GB, no backups. **Do not use it for production.**
- **Neon free Postgres:** permanent free plan, 1 GB storage per project, 100 compute-hours per month, **scales to zero after 5 minutes idle** (first query after idle is slower), pooled connections available.
- **Cloudflare Pages free:** unlimited requests and bandwidth, 500 builds per month, custom `_headers` and `_redirects`, free SSL and global CDN.
- **Brevo free email:** 300 emails per day, REST API, free forever; free-plan emails carry a "Sent with Brevo" footer.
- **Vercel Hobby** is for non-commercial use. This is a business site, so **do not use Vercel Hobby**.
- Railway is not part of the free path. Keep an existing `railway.json` only if it already works; do not depend on it.

### 3.2 Chosen architecture

```
 Visitor (phone/desktop)
        │  HTTPS
        ▼
 ┌──────────────────────────┐        ┌──────────────────────────────┐
 │ Cloudflare Pages (free)  │  HTTPS │ Render free Web Service       │
 │ React SPA (static files) │ ─────▶ │ Express API (Docker)          │
 │ CDN, _headers, SSL       │  JSON  │ /api/*  + /health + /ready    │
 └──────────────────────────┘        └───────┬──────────────┬───────┘
                                             │ pg (pooled)  │ HTTPS API
                                             ▼              ▼
                                   ┌────────────────┐  ┌───────────────┐
                                   │ Neon Postgres  │  │ Brevo (email) │
                                   │ (free)         │  │ 300/day free  │
                                   └────────────────┘  └───────────────┘
   Keep-warm: GitHub Actions / cron-job.org calls GET /health every ~10 min
   Optional: Cloudflare Turnstile (free) on contact + booking forms
```

Why this split: the static frontend on a CDN is **fast and always awake**; only API calls can hit a cold start, and the UI is designed for that (3.4).

### 3.3 Environment variables

**Server (`server/.env.example`)**

| Variable | Purpose |
|---|---|
| `NODE_ENV` | `development` / `test` / `production` |
| `PORT` | Render injects it |
| `DATABASE_URL` | Production: Neon **pooled** connection string with `sslmode=require`. Dev/test: omit to use SQLite |
| `SQLITE_PATH` | Dev only, e.g. `./data/dev.sqlite` |
| `PUBLIC_SITE_URL` | e.g. `https://ismail-software-house.pages.dev` (used in emails, sitemap, CORS) |
| `CORS_ORIGINS` | Comma-separated exact origins allowed to call the API |
| `EMAIL_PROVIDER` | `brevo` in production, `console` (log only) in dev/test |
| `BREVO_API_KEY` | Secret |
| `EMAIL_FROM_ADDRESS`, `EMAIL_FROM_NAME` | Must be a sender verified at the provider |
| `OWNER_NOTIFY_EMAIL` | Receives "new inquiry / new booking" alerts |
| `TOKEN_PEPPER` | Long random secret mixed into token hashes |
| `ADMIN_EMAIL` | Owner login email |
| `ADMIN_PASSWORD_HASH` | Argon2id hash (provide a script to generate it, never store plain text) |
| `TURNSTILE_SECRET` | Optional. If empty, Turnstile is skipped |
| `TIMEZONE` | Default `Asia/Karachi` |
| `LOG_LEVEL` | `info` |

**Client (`client/.env.example`)**: `VITE_API_URL`, `VITE_SITE_URL`, `VITE_CONTACT_EMAIL`, `VITE_WHATSAPP_NUMBER` (digits only), `VITE_COMPANY_LOCATION` (default `Bhowana, Chiniot, Pakistan`), `VITE_WORKING_HOURS`, `VITE_TURNSTILE_SITE_KEY` (optional). Only public values go in `VITE_*`.

### 3.4 Cold-start and sleep handling (required)
1. `GET /health` returns `200 {"status":"ok"}` instantly and **never touches the database** (used by the keep-warm pinger). `GET /ready` checks the database.
2. A scheduled GitHub Actions workflow (`keep-warm.yml`, every 10 minutes) calls `/health`. Document `cron-job.org` as an alternative in `HOSTING.md`. Note in `HOSTING.md` that one always-awake service fits inside Render's 750 free hours.
3. The client API wrapper uses a 15-second timeout and retries idempotent `GET`s up to 2 times. If a request takes longer than 3 seconds, show a calm message: "Waking up the server, one moment…". Never show a raw error or blank page.
4. The database layer retries once or twice (short backoff) on connection reset or timeout, because Neon may be waking from idle.
5. Server **runs migrations at startup** (idempotent, guarded by a Postgres advisory lock), because Render's free plan cannot be relied on for a separate release step.

---

## 4. Repository layout and engineering standards

Keep the existing layout if it is already `client/` and `server/` (or similar). If everything is mixed, restructure **once, in Phase 0**, into:

```
/client            React app
/server            Express API, migrations, seed, scripts
/shared            Zod schemas + types shared by both (optional but preferred)
/.github/workflows ci.yml, keep-warm.yml, backup.yml
/docs              architecture.md (short), runbook notes
COMPLETION_PLAN.md PROGRESS.md DECISIONS.md SECURITY_CHECKLIST.md HOSTING.md FINAL_REPORT.md
render.yaml  docker-compose.yml  Dockerfile (server)
```

**Standards**
- TypeScript strict on client and server. No `any` without a comment.
- ESLint + Prettier, one config, run in CI.
- Server layering: `routes → controllers → services → repositories`. Controllers do no business logic. Repositories are the only code that touches SQL.
- **One database access layer** supporting SQLite and PostgreSQL (keep the existing adapters or use Kysely). All queries parameterized. Migrations are numbered SQL files, forward-only, tracked in a `schema_migrations` table.
- Config loaded and **validated with Zod at startup**; the server refuses to start in production if a required variable is missing or weak (e.g. `TOKEN_PEPPER` shorter than 32 chars).
- Dates stored in **UTC**; business logic and display use `Asia/Karachi` via a proper timezone library (not manual offsets).
- Conventional commits. Small, readable functions. Comments only where intent is not obvious.

---

## 5. Backend design

### 5.1 Data model (tables)

| Table | Key columns |
|---|---|
| `services` | id, slug (unique), name, summary, body, deliverables (JSON list), tech_tags (JSON), timeline_range, sort_order, published |
| `plans` | id, name, description, price_from_pkr, price_from_usd (nullable = "Custom quote"), features (JSON), sort_order, published |
| `case_studies` | id, slug, kind (`client` or `own_project`), title, client_name (nullable), summary, challenge, solution, results (JSON), stack (JSON), duration, published, published_at |
| `posts` | id, slug, title, excerpt, body, tags (JSON), seo_title, seo_description, published, published_at |
| `faqs` | id, question, answer, scope (`home`, `booking`, `general`), sort_order, published |
| `testimonials` | id, quote, author_name, role, company, verified, consent_to_publish, published |
| `contact_requests` | id, reference (public, e.g. `ISH-7K3Q9X`), name, email, phone, company, message, status (`new`,`contacted`,`closed`), tracking_token_hash, consent_at, ip_hash, user_agent_hash, created_at |
| `bookings` | id, reference, contact fields, service_interest, project_brief, budget_range, meeting_type, start_at (UTC), end_at (UTC), status (`confirmed`,`cancelled`,`completed`,`no_show`), meeting_url, manage_token_hash, consent_at, created_at, cancelled_at, cancel_reason |
| `availability_rules` | id, weekday (0-6), start_time, end_time, active |
| `blocked_dates` | id, date or date range, reason |
| `meeting_types` | id, key, label, duration_minutes, buffer_minutes, active |
| `settings` | key, value (company name, min notice hours, max days ahead, etc.) |
| `email_outbox` | id, to, template, payload (JSON), status (`pending`,`sent`,`failed`), attempts, next_attempt_at, last_error, created_at, sent_at |
| `admin_sessions` | id, token_hash, expires_at, created_at, ip_hash |
| `audit_log` | id, actor, action, entity, entity_id, meta (JSON), created_at |

Add indexes for every lookup column (slug, reference, status, start_at, published). Store **hashes** of IP and user agent (salted with `TOKEN_PEPPER`), never raw values, for abuse analysis.

### 5.2 Public API (`/api/v1`, JSON only)

| Method and path | Purpose |
|---|---|
| `GET /services`, `/services/:slug` | Published services |
| `GET /plans` | Published plans |
| `GET /case-studies`, `/case-studies/:slug` | Published work |
| `GET /posts`, `/posts/:slug` | Published articles (`publishedAt <= now`) |
| `GET /faqs?scope=` | FAQs |
| `GET /testimonials` | Only `verified && consent_to_publish && published` |
| `POST /contact` | Create inquiry, returns `{reference, trackingUrl}` |
| `GET /contact/track?reference=&token=` | Status only, no personal data |
| `GET /booking/options` | Meeting types, min notice, max days ahead |
| `GET /booking/slots?date=&meetingType=` | Free slots for that day |
| `POST /booking` | Create booking (atomic) |
| `GET /booking/manage?reference=&token=` | Booking summary for the manage page |
| `POST /booking/cancel` | Cancel with token |
| `GET /booking/ics?reference=&token=` | Calendar file |
| `GET /health`, `GET /ready` | Liveness / readiness |

Public `GET` content endpoints send `Cache-Control: public, max-age=60, stale-while-revalidate=300` plus `ETag`. All write endpoints send `no-store`.

### 5.3 Admin API (`/api/v1/admin`, Bearer token required)
`POST /login`, `POST /logout`, `GET /me`, `GET /stats`, then CRUD for services, plans, case studies, posts, faqs, testimonials; `GET/PATCH /contact-requests`, `GET/PATCH /bookings` (cancel, complete, no-show), CRUD for availability rules, blocked dates, meeting types, settings; `GET /email-outbox` and `POST /email-outbox/:id/retry`; `GET /export/contact-requests.csv` and `/export/bookings.csv`. Every write adds an `audit_log` row.

### 5.4 Error format (all endpoints)
```json
{ "error": { "code": "VALIDATION_FAILED", "message": "Human readable text", "fields": { "email": "Enter a valid email" }, "requestId": "..." } }
```
Codes: `VALIDATION_FAILED`, `NOT_FOUND`, `RATE_LIMITED`, `SLOT_TAKEN`, `TOKEN_INVALID`, `UNAUTHORIZED`, `FORBIDDEN`, `INTERNAL`. Never return stack traces or SQL errors. Every response carries `X-Request-Id`.

### 5.5 Booking rules (must be exact and tested)
- Slots come from `availability_rules` in `Asia/Karachi`, minus `blocked_dates`, minus existing confirmed bookings (including each meeting type's buffer), minus anything earlier than `min_notice_hours` from now, and nothing beyond `max_days_ahead`.
- **No double booking, ever.** PostgreSQL: an exclusion constraint on the occupied time range for `status='confirmed'`. SQLite: `BEGIN IMMEDIATE` transaction plus overlap check. Return `409 SLOT_TAKEN` and the client shows the next free slots.
- **Concurrency test:** fire 20 simultaneous booking requests for the same slot; exactly **one** succeeds.
- Cancelling frees the slot immediately. Past slots and already-cancelled bookings cannot be cancelled again (idempotent, friendly message).
- The meeting link is a Jitsi URL with an unguessable room name (random, 16+ chars). No embedding, just a link.
- The `.ics` file has valid CRLF line framing, a UID, the correct UTC time, the Jitsi link, and escaped text.
- Every time shown to the visitor states the timezone, e.g. "Tuesday 6 January, 3:00 PM (Pakistan time)".

### 5.6 Tokens and references
- `reference`: 10 characters, Crockford base32, readable (`ISH-7K3Q9X`), unique.
- Secret tokens: 32 random bytes from `crypto.randomBytes`, URL-safe base64. Store only `SHA-256(token + TOKEN_PEPPER)`. Compare with `timingSafeEqual`. Tokens are returned once (in the confirmation page and email) and never logged.
- Track/manage lookups require **reference + token**. Wrong values return the same generic `TOKEN_INVALID` response (no hint which part was wrong).

### 5.7 Email (outbox pattern, required for reliability)
- Never send email inside the request. Insert into `email_outbox`, return success to the visitor, and let a background worker (loop every 15 s inside the server, also triggered right after insert) send it.
- Retry with exponential backoff (1 min, 5 min, 30 min, 2 h, then `failed`). A booking is **never** rolled back because email failed.
- `EmailProvider` interface with two implementations: `BrevoProvider` (HTTPS API, 10 s timeout) and `ConsoleProvider` (dev/test). No SMTP in production code paths.
- Templates (plain + simple responsive HTML, brand colors, no remote images): contact receipt, owner alert (new inquiry), booking confirmation (with `.ics` attached, Jitsi link, manage link), owner alert (new booking), cancellation confirmation, optional 24-hour reminder (scheduled via `next_attempt_at`; works while the service is awake).
- Respect the provider's free limit: if the daily count approaches 300, defer non-critical emails (reminders) first.
- Subjects and bodies are plain, friendly, and never include internal IDs other than the public reference.

### 5.8 Abuse protection on forms
Honeypot field (accepted silently, nothing stored), minimum fill time (a submission faster than 3 seconds is treated as a bot), per-IP and per-email rate limits (Section 8), optional Turnstile verification when `TURNSTILE_SECRET` is set. Bot hits return a normal-looking success so bots learn nothing.

---

## 6. Frontend design

### 6.1 Design principles
Trustworthy, calm, modern. Lots of whitespace, strong typography, one accent color. Looks premium without gimmicks. **Mobile first.** Every interactive element reachable by keyboard and large enough for thumbs (44 px minimum touch target).

### 6.2 Design tokens (one file: `client/src/styles/tokens.css`)
Reconcile with the existing CSS variables rather than replacing them blindly; consolidate into this single source of truth and delete duplicates.

| Token group | Direction |
|---|---|
| Brand | Deep navy `#0B1F3A` / `#14386B`, accent cyan `#22D3EE`, accent blue `#3B82F6` (matches the logo) |
| Dark theme | Navy backgrounds, soft borders, off-white text (`≥ 7:1` contrast for body text) |
| Light theme | Near-white background, navy text, same accents (darkened as needed for AA contrast) |
| Status | success green, warning amber, danger red, each with a background tint |
| Typography | Headings: Plus Jakarta Sans. Body: Inter or system UI. **Self-host fonts** (`@fontsource`), subset to Latin, `font-display: swap`. Fluid type scale with `clamp()` |
| Spacing | 4 px base scale (4, 8, 12, 16, 24, 32, 48, 64, 96) |
| Radius / shadow | 8 / 12 / 16 px radii; two soft shadows only |
| Motion | 150 to 250 ms ease-out for hover and reveal. **Respect `prefers-reduced-motion`** (disable all non-essential motion) |
| Breakpoints | 480, 768, 1024, 1280 |

Theme: default to the visitor's system preference, remember the choice in `localStorage`, and apply it **before first paint** (small inline-free script via `<script src>` or class set by a tiny external file) to avoid a flash. The theme toggle is **visible on phones too** (current CSS hides it under 900 px; fix that).

### 6.3 Shared components (build once, reuse everywhere)
`Button` (primary, secondary, ghost, loading state), `Input`, `Textarea`, `Select`, `Checkbox`, `FormField` (label, hint, error, `aria-describedby`), `Card`, `Badge`, `Chip`, `Section` and `SectionHeading`, `Container`, `Skeleton`, `EmptyState`, `ErrorState` (with retry), `Toast`, `Modal`, `Accordion` (FAQ), `Stepper` (booking), `Calendar` (booking date picker), `SlotPicker`, `Header`, `Footer`, `PageShell`, `ThemeToggle`, `WhatsAppButton`, `ErrorBoundary`, `ScrollToTop`, `SeoHead`.

### 6.4 Pages and required content

| Route | Content and behavior |
|---|---|
| `/` | Hero (clear promise + two buttons: Book a consultation, See services). Services overview. "How we work" in 4 short steps. "Why work with us" (honest strengths only). Plans teaser. Featured work **only if published items exist**, otherwise a short honest line. FAQ accordion. Final call to action. |
| `/services`, `/services/:slug` | Cards with deliverables chips; detail page with what you get, typical timeline, tech used, "Get a quote" button that pre-fills the booking brief. |
| `/plans` | Starting-price cards (PKR, USD optional), features, "Discuss this plan". Note that final price is confirmed in a written proposal. |
| `/process` | Six phases (Discover, Propose, Design, Build, Launch, Support), each with plain-language outcomes. |
| `/work`, `/work/:slug` | Case studies. Label `own_project` items honestly ("Our own project"). Honest empty state if none. |
| `/insights`, `/insights/:slug` | Articles with reading time, tags, share-free clean layout, related call to action. |
| `/about` | Who we are, where we are (city only), values, how to reach us. **No street address anywhere on the site** (it is a home location). |
| `/contact` | Form (name, email, phone optional, company optional, message, consent) plus direct contact options from env (email, WhatsApp), working hours. Success screen shows the reference and tracking link. |
| `/request-tracking` | Reference + token lookup, shows status and dates only. |
| `/booking` | 3 steps: (1) project brief (service, short description, budget range, meeting type); (2) date and time (calendar, slots, timezone note); (3) contact details, consent, review, confirm. Progress saved in memory if the visitor goes back. |
| `/booking/confirmed` | Summary, add-to-calendar (`.ics`), manage link, what happens next. |
| `/booking/manage` | Token page: view details, cancel with confirmation modal. |
| `/privacy`, `/terms` | Keep the existing text; update to match the real data flow (Neon database, Brevo email, Cloudflare hosting). Mark "Last updated". |
| `*` | 404 page with helpful links. |
| `/admin/*` | Section 7. Lazy-loaded, `noindex`. |

### 6.5 UX rules
- **Every data view has four states**: loading (skeleton, never a spinner-only blank), success, empty (designed, helpful), error (with retry). No page may ever be blank.
- Forms: inline validation on blur and on submit, errors next to fields and summarized at the top with focus moved to the summary on submit failure; submit button shows a loading state and is disabled while sending; double-submit impossible; preserved input on error; clear success screen.
- Navigation: sticky header, mobile menu with focus trap and `Esc` to close, active link highlighted, skip-to-content link, scroll to top on route change, focus moved to the page `h1` on route change.
- Booking: unavailable dates visibly disabled; if a chosen slot is taken meanwhile, show a friendly message and refresh slots.
- Microcopy: short sentences, no jargon, no exclamation spam. Buttons use verbs ("Book a consultation").
- Never show technical error text to visitors.

### 6.6 Accessibility (WCAG 2.2 AA)
Semantic landmarks, one `h1` per page, logical heading order, visible focus ring, color contrast AA in both themes, `aria-live` for form results and toasts, labels for every input, alt text for meaningful images, `lang` attribute set, keyboard-operable calendar and accordion. Run `axe` checks in the end-to-end tests.

### 6.7 SEO
Per-page `<title>` and meta description, canonical URL (from `VITE_SITE_URL`), Open Graph and Twitter tags with a generated brand image (`/og.png`, 1200×630), `robots.txt`, **`sitemap.xml` generated at build time** (static routes plus published services, case studies and posts fetched from the API when available, falling back to static routes), JSON-LD `ProfessionalService` (name, url, areaServed, city and country only, no street address, `sameAs` from env), JSON-LD `Article` on posts. `noindex` on admin, booking manage, tracking and confirmation pages. A small static prerender step for the main public routes is welcome if it can be done reliably with a small dependency; otherwise skip it and record that in `DECISIONS.md`.

---

## 7. Owner admin area (`/admin`)

Single owner, no roles. Purpose: run the business without touching the database.

**Authentication**
- Login with `ADMIN_EMAIL` and password verified against `ADMIN_PASSWORD_HASH` (Argon2id). Provide `npm run admin:hash-password` that prints a hash for the owner to paste into the host's environment settings.
- On success, the server creates a random session token (32 bytes), stores only its hash in `admin_sessions` with an 8-hour expiry, and returns the token. The client keeps it in memory and `sessionStorage` and sends `Authorization: Bearer`. Logout deletes the session server-side. (Bearer tokens are used on purpose: the frontend and API live on different free domains, so cookies would be cross-site.)
- Login is limited to 5 attempts per 15 minutes per IP, with growing delay after failures. Generic "Invalid email or password" message. Constant-time comparison.

**Screens**
1. **Overview:** real counts only (new inquiries, upcoming bookings, failed emails). If everything is zero, say so.
2. **Inquiries:** table, filters by status, detail view, change status, private notes, copy reply email.
3. **Bookings:** upcoming and past, detail view, cancel (sends cancellation email), mark completed or no-show.
4. **Availability:** weekly hours editor, blocked dates, meeting types (duration and buffer), minimum notice, max days ahead.
5. **Content:** create/edit/publish/unpublish services, plans, case studies, posts, FAQs, testimonials (a testimonial cannot be published unless `verified` and `consent_to_publish` are both ticked). Plain text with paragraph breaks; slug auto-generated and editable; live preview of the public card.
6. **Email log:** outbox list, status, error text, retry button.
7. **Export:** CSV downloads of inquiries and bookings.

Seed script creates default services, plans, FAQs, meeting types and Monday to Friday availability from the existing seed data, and **no** case studies, posts or testimonials.

---

## 8. Security specification (all items are required)

**Transport and headers**
- HTTPS only. API sends `Strict-Transport-Security` (1 year, includeSubDomains). Cloudflare Pages `_headers` file adds HSTS too.
- API (Helmet): `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cross-Origin-Resource-Policy: same-site`, `X-Powered-By` removed.
- Frontend `_headers`: `Content-Security-Policy` with `default-src 'self'`; `script-src 'self'` (plus the Turnstile script host only if Turnstile is enabled); `style-src 'self'`; `img-src 'self' data:`; `font-src 'self'`; `connect-src 'self' <API origin>`; `frame-src` only Turnstile if enabled; `object-src 'none'`; `base-uri 'none'`; `form-action 'self'`; `frame-ancestors 'none'`. Also `X-Content-Type-Options`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` disabling camera, microphone, geolocation, payment. No inline scripts, no third-party trackers, no analytics that sets cookies. Cache: hashed assets `immutable` for 1 year, `index.html` `no-cache`.
- CORS: exact-match allowlist from `CORS_ORIGINS`; no wildcard; no credentials; methods and headers limited to what is used.

**Input and output**
- Zod validation on **every** request body, query and param; reject unknown keys; hard length limits (message 5,000 chars, brief 5,000, names 100, etc.); body size limit 50 KB (`express.json`).
- Parameterized queries only. Never build SQL by string concatenation.
- Output is plain text rendered by React (auto-escaped). **Never use `dangerouslySetInnerHTML`.** Email HTML templates escape all user values. ICS text is escaped.
- Normalize and validate email addresses; reject header injection characters in any value used in email headers.

**Rate limits (per IP unless stated; store counters in memory, and note this in `DECISIONS.md` because the free plan runs one instance)**
- Global: 300 requests / 15 min.
- `POST /contact`: 5 / hour and 3 / day per email.
- `POST /booking`: 10 / hour; slot listing: 120 / 15 min.
- Tracking and manage lookups: 30 / hour (blocks token guessing).
- Admin login: 5 / 15 min with increasing delay.
- Configure `trust proxy` correctly for Render so the **real client IP** is used; add a test or documented check.

**Secrets and data**
- Secrets only in host environment settings. `.env` files are git-ignored. Add a **secret-scanning step** in CI (e.g. gitleaks) and a `.gitignore` audit.
- Minimal personal data. Logs **redact** email, phone, message, tokens and authorization headers (pino `redact`).
- Hashes (not raw values) for IP and user agent.
- A documented retention rule: inquiries and bookings older than 24 months can be deleted via an admin action (`DELETE` with confirmation) and a CLI script.
- A visitor can ask for deletion by email; document the manual procedure in `HOSTING.md`.

**Server hardening**
- Run as non-root in Docker, minimal base image (`node:*-alpine`), `npm ci --omit=dev`, `HEALTHCHECK`, read-only filesystem where possible.
- Dependency hygiene: `npm audit` in CI (fail on high/critical), Dependabot config for npm and GitHub Actions, lockfiles committed.
- Graceful shutdown on `SIGTERM` (stop accepting, finish in-flight, close the pool).
- Timeouts: server request timeout 30 s, DB statement timeout 10 s, outbound email timeout 10 s.
- Uniform error handler: log with request ID, return the safe error format.
- Admin routes check the token on every request, enforce expiry, and write audit entries.

**Verification:** `SECURITY_CHECKLIST.md` lists each item above with a pass/fail and a pointer to the code or test that proves it. Write tests for: validation rejections, rate-limit responses, honeypot silence, CORS rejection of an unknown origin, token tamper, admin access without a token, no stack trace in errors, and security headers present.

---

## 9. Performance specification

**Budgets**
- Lighthouse (mobile, throttled) on Home, Services and Booking: Performance ≥ 90, Accessibility ≥ 95, Best Practices ≥ 95, SEO ≥ 95.
- Largest Contentful Paint ≤ 2.5 s, Cumulative Layout Shift ≤ 0.1, Interaction to Next Paint ≤ 200 ms.
- Initial JavaScript for the home page ≤ 150 KB gzip. Total CSS ≤ 40 KB gzip.

**How**
- Route-level code splitting (`React.lazy`); the admin area and booking calendar are separate chunks. Prefetch likely next routes on hover or idle.
- Self-hosted, subset, preloaded fonts. No render-blocking third-party requests.
- Images: AVIF/WebP with `width`/`height` set, `loading="lazy"`, responsive `srcset`. Prefer CSS/SVG graphics over photos. No large hero video.
- React Query: sensible `staleTime` (content 5 minutes), request de-duplication, background refetch off for static content.
- Server: `compression`, `ETag`, cache headers (5.2), connection pooling (max 5 for Neon free), indexed queries, no N+1 queries.
- Avoid layout shift with skeletons that match final sizes.
- Add `vite-bundle-visualizer` (or similar) script, and fail CI if the budget is exceeded (Lighthouse CI config in repo).

---

## 10. Reliability and observability
- Structured JSON logs (pino) with request ID, route, status, duration. No personal data.
- `/health` (liveness, no DB) and `/ready` (DB check).
- Optional Sentry free tier behind an env flag (`SENTRY_DSN`); off by default.
- Client `ErrorBoundary` with a friendly fallback and a "Reload" button.
- **Backups:** `backup.yml` GitHub Actions workflow runs weekly `pg_dump` using a repository secret and uploads the file as a private artifact with 30-day retention; document restore steps in `HOSTING.md`. Admin CSV export is the owner's second safety net.
- Data integrity: foreign keys on, unique constraints (slug, reference), `CHECK` constraints for statuses, transactions around booking creation.
- Outbox guarantees emails survive restarts. Startup recovers pending outbox rows.

---

## 11. Testing and CI

**Server**
- Unit tests: Zod schemas, token create/verify, reference generator, slot calculation (including buffers, blocked dates, minimum notice, the Karachi timezone), ICS generation, email template escaping.
- Integration tests (`supertest`): every endpoint, success and failure paths, against **SQLite and PostgreSQL** (use a Postgres service container in CI).
- Concurrency test for booking (5.5). Outbox retry test. Rate-limit tests. Admin auth tests.

**Client**
- Component tests for forms and the booking stepper (Vitest + Testing Library).
- End-to-end (Playwright, chromium, phone and desktop viewports) against a locally started server with `EMAIL_PROVIDER=console`: browse every route, contact form success, booking full flow, ICS download, cancel via manage link, 404, theme toggle on phone, admin login and one content edit. Include `@axe-core/playwright` checks on key pages.

**CI (`ci.yml`)**: install with `npm ci`, lint, typecheck, unit and integration tests (both databases), build client and server, Playwright smoke tests, Lighthouse CI, `npm audit`, secret scan. All must pass on pull requests.

---

## 12. Deployment and hosting (Copilot prepares, the owner clicks)

### 12.1 Files Copilot must create or fix
- `server/Dockerfile` (multi-stage, non-root, healthcheck), `docker-compose.yml` for local Postgres + API + client for testing.
- `render.yaml` Blueprint: one `web` service, `runtime: docker`, `plan: free`, `healthCheckPath: /health`, `autoDeploy: true`, environment variables listed with `sync: false` for secrets.
- `client/public/_headers` and `client/public/_redirects` (SPA fallback `/* /index.html 200`).
- `.github/workflows/ci.yml`, `keep-warm.yml`, `backup.yml`.
- `.env.example` for client and server (placeholders only).
- `HOSTING.md` and `FINAL_REPORT.md`.
- Remove leftovers: Appwrite files, Railway config only if broken, unused scripts.

### 12.2 `HOSTING.md` must contain these steps in plain, numbered form
1. **Neon:** create a free project (choose the region nearest Pakistan that is offered), copy the **pooled** connection string (with `sslmode=require`).
2. **Brevo:** create a free account, verify the sender address (and a domain later if the owner buys one), create an API key, note the free limit (300 emails per day).
3. **Render:** New → Blueprint → select the repository → set the secret variables from the table in 3.3 → deploy → open `/health` and `/ready` and confirm both return OK.
4. **Create the admin password hash** locally with `npm run admin:hash-password` and paste the hash into Render.
5. **Seed** the database (provide a one-click method that works without a shell on the free plan: for example, a protected `POST /api/v1/admin/seed` that is disabled after first use, or automatic idempotent seeding at first start; choose one and document it).
6. **Cloudflare Pages:** connect the repository, set the build command and output directory (`client`, `npm run build`, `dist`), add the `VITE_*` variables, deploy.
7. Set Render's `CORS_ORIGINS` and `PUBLIC_SITE_URL` to the Pages URL, and `VITE_API_URL` to the Render URL; redeploy both.
8. Enable the **keep-warm** workflow (GitHub → Actions → enable) with the Render URL as a repository variable.
9. **Test checklist** for the owner (contact form, booking, email arrives, cancel, admin login, theme toggle on phone).
10. **Optional later:** buy a domain, attach it to Cloudflare Pages and to Render (`api.` subdomain), update the env variables, set up Turnstile.
11. **Troubleshooting table:** CORS error, 403/401, emails not arriving (sender not verified, daily limit), slow first load (cold start), database waking, build failing.
12. **Limits to know:** Render free sleeps and may restart; Neon sleeps after 5 minutes idle; Brevo 300 emails per day and the "Sent with Brevo" footer; Neon 1 GB; Cloudflare 500 builds per month.

### 12.3 Hosting status checks Copilot can run itself
Build the Docker image locally, run `docker compose up`, hit `/health` and `/ready`, run the Playwright suite against it, and record the outcome in `FINAL_REPORT.md`. Do not try to deploy to any real host and do not use any account credentials.

---

## 13. Phases (execute in order; commit after each)

**Phase 0: Audit and cleanup**
Read the whole repo. Write `docs/audit.md` (what exists, what is missing, what is broken, per Section 5, 6 and 7). Remove Appwrite leftovers. Fix layout if needed (Section 4). Make `lint`, `typecheck`, `test`, `build` run green before adding anything.

**Phase 1: Foundation**
Config validation, DB adapter for SQLite and Postgres, migrations runner (with advisory lock), logging, error format, request IDs, health endpoints, security headers, CORS allowlist, rate limiters. Tests for each.

**Phase 2: Public content API**
Tables, repositories, endpoints and seed for services, plans, case studies, posts, FAQs, testimonials. Caching headers. Tests.

**Phase 3: Contact and tracking**
Contact endpoint, token model, outbox table and worker, Brevo and console providers, templates (contact receipt, owner alert), tracking endpoint. Tests including outbox retry.

**Phase 4: Booking**
Availability engine, slots endpoint, atomic booking with both DB strategies, ICS, manage and cancel, booking emails. Concurrency and timezone tests.

**Phase 5: Frontend foundation**
Tokens, theme (phone-visible toggle, no flash), layout, shared components, API client with timeout, retry and "waking server" message, error boundary, SEO head, route skeleton with lazy loading.

**Phase 6: Public pages**
Build every route in 6.4 with all four UI states, real API data, accessibility and responsive behavior. Contact form, booking 3-step flow, confirmation, manage, tracking.

**Phase 7: Admin**
Auth, sessions, all screens in Section 7, audit log, CSV export, seed script.

**Phase 8: Hardening**
Complete `SECURITY_CHECKLIST.md`, CSP in `_headers` verified with a real browser load (no CSP violations in the console), dependency audit, secret scan, tests for every security item.

**Phase 9: Performance and polish**
Lighthouse CI, bundle budgets, image and font optimization, skeleton polish, microcopy review, empty-state review, dark and light visual review on phone and desktop, sitemap, robots, structured data, OG image.

**Phase 10: Tests and CI**
Playwright end-to-end, axe checks, both-database CI matrix, Dependabot, workflows (`ci.yml`, `keep-warm.yml`, `backup.yml`).

**Phase 11: Hosting readiness**
Dockerfile, compose, `render.yaml`, `_headers`, `_redirects`, env examples, `HOSTING.md`, local docker run test, `FINAL_REPORT.md`.

---

## 14. Final deliverables checklist (Copilot ticks these in `FINAL_REPORT.md`)
- [ ] Branch `complete-app` with a clean, reviewed commit history
- [ ] All checks green locally (and CI config ready)
- [ ] `PROGRESS.md`, `DECISIONS.md`, `SECURITY_CHECKLIST.md`, `HOSTING.md`, `FINAL_REPORT.md`
- [ ] Both `.env.example` files complete and free of real values
- [ ] Screenshots of Home, Services, Booking (step 2), Admin overview in dark and light, phone and desktop (saved under `docs/screenshots/`)
- [ ] A short "Manual steps for the owner" list at the top of `FINAL_REPORT.md` (accounts to create, values to paste)
- [ ] Honest list of anything not finished or not verifiable offline (for example real email delivery, real cold-start timing)

**Reminder:** no fake data, no secrets in the repo, no questions to the owner. Decide, document, deliver.

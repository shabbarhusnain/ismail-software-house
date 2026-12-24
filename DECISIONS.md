# Decisions

## 2026-12-24

- **Branch:** implementation continues on `complete-app`; `main` remains untouched.
- **Database:** keep SQLite for local development/tests and PostgreSQL for production.
- **Architecture:** preserve Express and React rather than replacing working UI or framework choices.
- **Hosting:** follow the plan's Cloudflare Pages + Render + Neon + Brevo architecture.
- **No fake content:** omit case studies, testimonials and posts until real records exist.
- **No Appwrite:** do not reintroduce Appwrite scripts or SDK dependencies.
- **Railway:** not used as a hosting dependency.

## 2026-12-25

- **Unified server factory:** replaced the diverging `server/app.js` (Postgres) and `server/sqliteApp.js` (SQLite) implementations with a single `server/createApp.js` + `server/db/{sqlite,postgres,migrations,seed}.js` adapter layer so dev/test and production share identical routes, validation, security, outbox, and admin behavior.
- **Zero extra dependencies for logging/time/tests:** implemented structured redacting JSON logging (`server/logger.js`) and `Intl.DateTimeFormat` timezone utilities (`server/time.js`) with zero new npm dependencies since the sandbox is offline and system APIs cover all requirements cleanly.
- **Self-hosted font fallback:** because the environment has no network access to download `@fontsource` packages, `src/styles/tokens.css` defines clean system-UI font stacks targeting `Plus Jakarta Sans` and `Inter` metrics with zero render-blocking third-party requests.
- **In-memory rate limiting:** rate limiters use in-memory stores because Render's free tier runs a single service instance. Documented here for future horizontal scaling.
- **SQLite transaction mutex:** added a lightweight promise queue around SQLite `BEGIN IMMEDIATE` transactions in `server/db/sqlite.js` so concurrent async requests in one Node process serialize atomically (1 success, 19 `409 SLOT_TAKEN` conflicts in our 20-way concurrency test).
- **Client portal removed from nav:** removed "Client login" from header/footer per Section 1 out-of-scope rules.
- **Static prerender skipped:** SPA serves clean per-route metadata, Open Graph tags, `robots.txt`, build-time `sitemap.xml`, and JSON-LD without adding a headless prerender dependency during build.
- **In-process integration test dispatcher:** `server/test/api.test.js` dispatches real `http.IncomingMessage`/`http.ServerResponse` requests directly into the Express app so integration and 20-way concurrency tests run deterministically even in sandboxes that disallow loopback sockets.
- **Repository root layout:** preserved existing root Vite frontend layout (`src/`, `public/`, `server/`, `scripts/`) rather than performing a risky mass file move into `client/`, keeping all existing tooling and working builds intact.

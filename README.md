# Ismail Software House Platform

React, TypeScript, Vite, Express, and PostgreSQL application.

## Local setup

Requirements:

- Node.js 22+
- PostgreSQL 16+

```bash
npm install
cp .env.example .env
cp .env.backend.example .env.backend
```

Set `DATABASE_URL` and backend variables in `.env.backend`, then:

```bash
set -a
source .env.backend
set +a
npm run migrate
npm run seed
npm run dev
```

The web app runs on `http://localhost:5173` and the API on `http://localhost:3001`.

## Docker

```bash
docker compose up --build
```

This starts PostgreSQL and the backend. Build the frontend first for the container image:

```bash
npm run build
docker compose up --build
```

## Environment

Frontend variables use `VITE_` and are public:

- `VITE_API_URL` — Express API origin
- `VITE_APP_NAME`
- `VITE_SITE_URL`
- `VITE_DEFAULT_TIMEZONE`
- `VITE_WHATSAPP_NUMBER`
- `VITE_GA_MEASUREMENT_ID`
- `VITE_CONTACT_EMAIL`
- `VITE_COMPANY_LOCATION`
- `VITE_WORKING_HOURS`

Backend variables never use `VITE_`:

- `DATABASE_URL` — PostgreSQL connection string
- `PGSSL` — `disable` for local PostgreSQL
- `PORT` — API port
- `TRUST_PROXY` — proxy hop count
- `CORS_ORIGIN` — comma-separated allowed browser origins
- `SITE_URL` — public frontend origin
- `DEFAULT_TIMEZONE` — IANA timezone
- `SEED_ON_START` — set `true` to seed on startup
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` — SMTP secret credentials
- `MAIL_FROM_SALES` — verified sender
- `ADMIN_NOTIFY_EMAIL` — internal notification recipient

Never commit `.env` or `.env.backend`.

## Security

- PostgreSQL is the only data store.
- Public API collections are allowlisted.
- Contact and booking submissions use Zod validation, honeypot rejection, origin checks, rate limiting, and server-side IP/email throttling.
- Booking creation uses a PostgreSQL transaction and advisory locks to prevent overlapping meetings.
- Tracking and management tokens are stored as SHA-256 hashes, not plaintext.
- Helmet, JSON size limits, CORS restrictions, and parameterized SQL are enabled.
- API keys and SMTP passwords remain only in server environment variables.

## Scripts

- `npm run dev` — Vite and Express development servers
- `npm run migrate` — create/update PostgreSQL tables and indexes
- `npm run seed` — insert default public content, meeting type, and availability
- `npm run build` — frontend production build
- `npm run lint` — lint
- `npm test` — run tests
- `npm start` — run the production backend

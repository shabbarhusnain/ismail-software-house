# Phase 0 Audit

## Existing and working

- React 19, TypeScript, Vite, React Router and TanStack Query are installed.
- Public routes and the consultation/contact UI exist.
- A local SQLite API currently provides health, public content, contact, tracking, booking options, slots, booking creation, manage and cancel endpoints.
- The root build passes and the fake portal/dashboard mockup is removed.
- Appwrite runtime code and configuration were removed.

## Missing or incomplete

- The public API is currently split between `server/app.js` for PostgreSQL and `server/sqliteApp.js` for SQLite. These are not one adapter and must be consolidated in Phase 1.
- The PostgreSQL adapter is not the active local dev server.
- The API does not yet follow `/api/v1`, the documented structured error format, or `GET /ready`.
- The public endpoints do not have `/api/v1` route names, ETags or cache headers.
- Contact and booking do not yet use an email outbox or the Brevo HTTPS provider.
- Contact tracking currently uses one token in the SQLite implementation.
- Booking and contact schemas are spread across frontend and server rather than shared.
- Admin authentication, CRUD, audit log, CSV export and availability management are missing.
- Theme choice does not exist in `localStorage` and the mobile CSS hides the theme button.
- Fonts are not tokenized/self-hosted and there is no design-token source file.
- No Playwright, axe, Lighthouse CI or GitHub Actions workflows exist.
- No `SECURITY_CHECKLIST.md`, `HOSTING.md`, `FINAL_REPORT.md`, `PROGRESS.md` or `DECISIONS.md` exists yet.
- No real case studies, testimonials or posts are seeded. Empty states are the correct behavior.
- No Docker runtime is installed in this environment. Docker artifacts exist but live container verification is pending.
- No real SMTP or HTTPS email delivery is configured.

## Safe Phase 0 decisions

- Keep the existing React layout and custom CSS rather than replacing it wholesale.
- Use SQLite for the first complete local implementation and PostgreSQL as the production adapter.
- Use the Cloudflare Pages + Render + Neon + Brevo architecture from the completion plan.
- Do not invent personal data, clients, testimonials or prices.
- Preserve real public routes and remove any remaining Appwrite references.

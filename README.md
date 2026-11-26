# Ismail Software House Platform

A React and TypeScript foundation for the public website, client portal, and admin command center.

## Requirements

- Node.js 20 or newer
- npm
- An Appwrite Cloud project for authenticated features

## Local setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env`.
3. Fill the public `VITE_` values for your Appwrite project.
4. Start the frontend:
   ```bash
   npm run dev
   ```

The marketing site runs without Appwrite credentials. Backend secrets must be stored only in Appwrite Function variables.

## Appwrite setup

Create the Appwrite project and database, then configure the public endpoint and IDs in `.env`. Never place an API key or SMTP password in the frontend environment.

Create the `admins` and `staff` teams, add the first operator account to `admins`, and create the single storage bucket `files` (ID: `files`) using the setup script or Appwrite Console. Add the deployed website domain to Appwrite allowed platforms. The same bucket contains public and private uploads; document-level and bucket permissions must enforce public/private access.

Frontend variables are public and must use `VITE_` prefixes where Vite is used. The API key must never use a `VITE_` prefix and must exist only in server-side setup or Appwrite Function variables.

Server setup requires an API key exported in the shell or loaded from a server-only `.env` workflow. It is never placed in `.env.example` as a `VITE_` variable.

```bash
export APPWRITE_ENDPOINT=https://cloud.appwrite.io/v1
export APPWRITE_PROJECT_ID=...
export APPWRITE_API_KEY=...
export APPWRITE_DATABASE_ID=...
export APPWRITE_TEAM_ADMINS=...
export APPWRITE_TEAM_STAFF=...
npm run appwrite:setup
npm run appwrite:seed
```

Alternatively, copy `appwrite/.env.example` to `appwrite/.env` and fill it; the setup and seed scripts load this file automatically. This file is ignored by Git. Keep `APPWRITE_API_KEY` there or in the shell environment only. Never add it to the frontend `.env` or prefix it with `VITE_`.

Minimum setup API-key scopes:

- `databases.read`
- `databases.write`
- `documentsdb.read`
- `documentsdb.write`
- `documentsdb.collections.read`
- `documentsdb.collections.write`
- `documentsdb.documents.read`
- `documentsdb.documents.write`
- `documentsdb.indexes.read`
- `documentsdb.indexes.write`
- `buckets.read`
- `buckets.write`

Do not grant API scopes beyond these for setup unless later platform functions require them explicitly.

### Phase 2 function deployment

Create two Appwrite Functions with Node.js 22 runtime and entrypoints `src/main.js`:

- Function ID must match `VITE_APPWRITE_FN_LEAD_INTAKE`; execute permission: `any`.
- Function ID must match `VITE_APPWRITE_FN_TRACK_ACCESS`; execute permission: `any`.

Deploy `appwrite/functions/lead-intake` and `appwrite/functions/track-access` as separate function roots, installing each function's `package.json` dependencies. Configure variables in each Appwrite Function's server-side Variables screen. For lead-intake, copy the names from its `.env.example` (use a function-scoped API key); SMTP credentials must only be entered there. Track-access needs the four Appwrite variables from its `.env.example`. The lead-intake function API key needs database/document read and write scopes for rate checks and lead creation; track-access needs database/document read scopes. Never put these server keys in frontend `VITE_` variables.

The quote and contact forms validate in the browser and again inside the Function. Lead records are admin-team-only. A tracking token is random, expires after 30 days, and the public tracking Function only returns the reference, status, service, and timestamps.

## Scripts

- `npm run dev` - local development server
- `npm run build` - production build
- `npm run lint` - lint source files
- `npm run preview` - preview a production build

## Architecture

- Public marketing routes: `src/App.tsx`
- Environment validation: `src/config/env.ts`
- Appwrite access belongs in `src/services/`
- Portal and admin routes are kept outside the public marketing bundle

## Operator handover

Fill company identity, legal details, contact details, working hours, and payment instructions before launch. Add real services and at least two real case studies or clearly labeled product showcases. Test lead capture, booking, account access, project delivery, proposals, and invoice verification end to end.

## Security

Never commit `.env`. Keep Appwrite API keys and SMTP passwords in Appwrite Function variables. Before launch, complete a `SECURITY_CHECKLIST.md` and the tenant-isolation tests described in the platform blueprint.

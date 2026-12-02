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

### Public gateway and consultation booking

The public website uses one Appwrite Function, `public-gateway`, with `Execute access: Any`. It routes the JSON `action` to contact intake, contact tracking, consultation options/availability/creation, and token-protected booking management. An `internal-gateway` is intentionally not part of this deployment.

The booking flow is project brief → consultation type/date/time → contact details → confirmation. Public visitors book consultations rather than starting projects or requesting instant estimates. Contact is reserved for general questions. Project brief, contact details, and booking records are stored in the internal collections with team-only permissions. The gateway revalidates input, honors the honeypot, rate-limits contact/booking submissions, calculates slots from weekly rules and exceptions, checks existing bookings, and generates a random Jitsi room and ICS calendar data.

Seeded availability defaults to one 30-minute discovery consultation, Monday-Friday, 09:00-17:00 Asia/Karachi, with a 15-minute buffer. Run `npm run appwrite:setup` to add the booking, rate-limit, and slot-lock schema, then `npm run appwrite:seed` to add the defaults. Adjust meeting types and availability through Appwrite before launch. Meeting durations and buffers must be 15-minute increments. The gateway repeats its slot check at booking time and atomically claims every 15-minute interval with internal `booking_locks` documents, preventing simultaneous overlapping bookings (including different meeting lengths).

#### Deployment sheet

| Setting | Value |
| --- | --- |
| Function ID | `public-gateway` |
| Runtime | Node.js 22 (`node-22`) |
| Entrypoint | `src/main.js` |
| Root directory | `appwrite/functions/public-gateway` |
| Install/build command | `npm install` (no separate build command) |
| Execute access | `Any` |
| Function API-key scopes | `documentsdb.documents.read`, `documentsdb.documents.write` |

The runtime API key needs only the two document scopes above: the gateway reads availability, bookings, and leads and creates/updates those documents. Do not grant database, collection, storage, user, or team scopes. Keep this key in the Function's server-side variables only. The CLI account used for deployment must separately be authorized to manage Functions in the selected project.

CLI deployment from the repository root:

```bash
npm install -g appwrite-cli
appwrite -v
appwrite login
# Set projectId in appwrite.config.json to your Appwrite Project ID.
appwrite push functions
```

The free plan allows two Functions. Remove only the obsolete standalone lead-intake/tracking Functions in Appwrite Console before pushing this replacement if they already occupy the quota; keep any unrelated Function. Do not deploy an internal gateway as part of this phase.

The committed `appwrite.config.json` contains the exact CLI configuration entry:

```json
{
  "$id": "public-gateway",
  "name": "public-gateway",
  "execute": ["any"],
  "events": [],
  "schedule": "",
  "timeout": 30,
  "enabled": true,
  "logging": true,
  "runtime": "node-22",
  "scopes": ["documentsdb.documents.read", "documentsdb.documents.write"],
  "entrypoint": "src/main.js",
  "commands": "npm install",
  "path": "appwrite/functions/public-gateway"
}
```

Set `projectId` in the root config to the existing Appwrite project before running `appwrite push functions`. Do not add Function variable values or keys to the config. In Appwrite Console, create/update Function variables using these names:

| Variable | Secret? | Purpose |
| --- | --- | --- |
| `APPWRITE_ENDPOINT` | No | Appwrite API endpoint, including `/v1` |
| `APPWRITE_PROJECT_ID` | No | Project containing the database |
| `APPWRITE_DATABASE_ID` | No | Platform database ID |
| `APPWRITE_API_KEY` | **Yes** | Function-only API key with the two document scopes listed above |
| `APPWRITE_TEAM_ADMINS` | No | Admin team ID for private record permissions |
| `APPWRITE_TEAM_STAFF` | No | Staff team ID for booking permissions |
| `DEFAULT_TIMEZONE` | No | Company timezone used to calculate/display availability (for example `Asia/Karachi`); the gateway returns this timezone to the UI |
| `SMTP_HOST` | No | SMTP server hostname |
| `SMTP_PORT` | No | SMTP port (typically 587 or 465) |
| `SMTP_USER` | **Yes** | SMTP login username/credential |
| `SMTP_PASSWORD` | **Yes** | SMTP login password |
| `MAIL_FROM_SALES` | No | Verified sender address/name used for confirmations |
| `ADMIN_NOTIFY_EMAIL` | No | Team inbox for new contact/booking notifications |
| `SITE_URL` | No | Public website origin, used to create secure management links |

Frontend `.env` must set `VITE_APPWRITE_FN_PUBLIC=public-gateway`; this value is a Function ID, never a key. Only the public gateway ID is required in frontend config. Never prefix Appwrite or SMTP secrets with `VITE_`.

Contact tracking tokens expire after 30 days and reveal only a reference/status/timestamps. Booking management tokens allow their holder to read or cancel that booking. ICS data is generated by the gateway and downloaded from the confirmation page.

## Scripts

- `npm run dev` - local development server
- `npm run build` - production build
- `npm run lint` - lint source files
- `npm test` - run gateway validation, scheduling, calendar, and honeypot tests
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

# ClinicPilot

ClinicPilot is a full-stack, AI-assisted enquiry management demo for dental clinics. It combines a public website for the fictional **Mintleaf Dental Clinic** with a staff dashboard to manage enquiries, email conversations and follow-ups.

## How it helps

- Keeps patient enquiries and replies together in one dashboard.
- Classifies enquiries by intent and urgency, and prepares reply drafts.
- Can automatically answer routine questions using the clinic’s saved services, prices, opening hours and FAQs.
- Requires staff approval for urgent, sensitive, medical or complex replies.
- Tracks lead status, follow-up drafts, bookings and response metrics.

Demo only: use synthetic data, not real personal or medical information. Booking status does not reserve an appointment.

## How it works

**Enquiry form → API → queued AI analysis → automatic routine reply or staff approval → email → patient reply in the dashboard.**

Matched patient replies cancel pending follow-ups. Gmail matching requires the original reply headers and the email address recorded on the lead. Unmatched clinic replies go to **Inbox** for review. Sync starts with new Inbox mail; older or archived mail is not imported.

## Run locally

You need **Node.js 22.12+**, npm and Docker Compose.

From the repository root, install dependencies and start PostgreSQL and Redis:

```sh
npm --prefix api ci
npm --prefix web ci
docker compose up -d
cp api/.env.example api/.env
```

Keep an existing `api/.env`. Set a random `JWT_SECRET` of at least 32 characters. For local demo mode, use `AI_MOCK=true`, `EMAIL_MODE=log` and `GMAIL_INBOX_ENABLED=false`.

Initialize the database:

```sh
cd api
npx prisma generate
npx prisma migrate deploy
npx prisma db seed
cd ..
```

The seed creates the clinic, knowledge and owner account, but no sample leads.

Start the two apps in separate terminals:

```sh
# API — port 4000
PORT=4000 npm --prefix api run start:dev
```

```sh
# Public website and staff dashboard — port 3000
npm --prefix web run dev -- -p 3000
```

PostgreSQL uses port **5433** and Redis **6379**. See [web/.env.example](web/.env.example) for web overrides.

## Use the demo

1. Open [localhost:3000](http://localhost:3000) and submit an enquiry with synthetic details.
2. Click **Login** and sign in with **owner@mintleaf.test** / **Demo1234!**.
3. Open **Leads**, select an enquiry and review its summary and reply draft. Edit and approve the draft as needed.
4. Update the lead to **Contacted**, **Booked** or **Lost**. Check **Metrics** for totals and **Inbox** for Gmail sync status and unmatched replies.

With `EMAIL_MODE=log`, approved emails are printed in the API console. No email is delivered. Follow-up drafts require staff approval.

### Optional Gmail and automatic replies

To send email and receive patient replies, set these values in your local `api/.env`, then restart the API:

```env
EMAIL_MODE=gmail
GMAIL_USER=your-clinic@gmail.com
GMAIL_APP_PASSWORD=your-google-app-password
GMAIL_INBOX_ENABLED=true
GMAIL_CLINIC_ID=mintleaf-demo
GMAIL_POLL_INTERVAL_MS=30000
AUTO_REPLY_ENABLED=true
```

Use a Google app password. Test replies from a separate patient address matching the lead. Sync checks every 30 seconds while the API, PostgreSQL and Redis are running.

Set `AUTO_REPLY_ENABLED=false` to require approval for all replies. For real AI, set `AI_MOCK=false`, `OPENAI_API_KEY` and `AI_MODEL`; see [api/.env.example](api/.env.example). Never commit credentials.

## Deploy on Netlify

The root [netlify.toml](netlify.toml) configures the web app: base directory `web`, build command `npm run build`, publish directory `.next`, Node.js 22, and the Next.js adapter. Do not upload a static export.

1. Host the NestJS API, PostgreSQL and Redis separately. The API needs a persistent Node.js process for BullMQ workers and Gmail polling. Apply migrations, seed the demo clinic, and check the API's `/health` endpoint.
2. Deploy manually with the official Netlify CLI. The existing project is `clinicpilot-mintleaf-demo`; its URL is https://clinicpilot-mintleaf-demo.netlify.app. It is private and requires Netlify access. GitHub is not connected.
3. Set `API_URL` to the hosted API's HTTPS origin, without a trailing slash. Make it available to both builds and serverless functions. `localhost:4000` will not reach your computer from Netlify.
4. Set `NEXT_PUBLIC_SITE_URL` to your final Netlify HTTPS URL, and set `WEB_ORIGIN` on the API to the same origin. Redeploy after changing these values.
5. Verify a synthetic enquiry, staff login/logout, and the lead in the dashboard. Email and incoming replies also need the API's Gmail configuration.

Only web configuration belongs in Netlify. Keep database credentials, `JWT_SECRET`, Gmail credentials and AI keys in the API host's environment. For an initial demo, use `AI_MOCK=true`, `EMAIL_MODE=log` and `GMAIL_INBOX_ENABLED=false` on the API.

After signing in with `npx netlify-cli login`, update the existing site from the repository root with:

```sh
npx netlify-cli deploy --remote --prod --site 94a680fe-33e7-4eff-83d6-32db7ed2a9bb
```

Remote deployment uploads a source snapshot to Netlify's own repository for building; it does not grant GitHub access. Local environment files must remain ignored. Publishing the web app does not deploy the separate API, database or Redis.

## Technology and checks

**Frontend:** Next.js, React, TypeScript and Tailwind CSS. **Backend:** NestJS, Prisma, PostgreSQL, Redis, BullMQ and OpenAI. Email uses Gmail SMTP/IMAP, with optional Resend sending.

```sh
npm --prefix web run lint
npm --prefix web run build
npm --prefix api run build
npm --prefix api test -- --runInBand
npm --prefix api run test:inbox
```

For browser tests, install Chromium in `web/` with `npx playwright install chromium`, run both apps with `AI_MOCK=true`, `EMAIL_MODE=log`, `GMAIL_INBOX_ENABLED=false` and `AUTO_REPLY_ENABLED=true`, then run `npm --prefix web run test:e2e`.

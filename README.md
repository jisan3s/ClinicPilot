# ClinicPilot

ClinicPilot is a dental enquiry management demo with a public clinic website, a staff dashboard, and AI-assisted replies, with optional automatic answers for routine questions and staff approval for sensitive or complex enquiries.

The fictional **Mintleaf Dental Clinic** website and the dashboard run together in one Next.js app on **port 3000**. A NestJS API on **port 4000** handles authentication, leads, queued analysis, email and follow-ups.

> Demo website with fictional clinic and synthetic data. Do not enter real personal or medical information.

## Features

- A responsive public home page with an enquiry form, accessible navigation, page metadata and an emergency notice.
- Clinic knowledge in the API seed supports routine answers about services, prices, opening hours and FAQs.
- One shared enquiry form used directly on `/` and on the standalone `/embed` page.
- Staff login with an HTTP-only session cookie. Signed-in staff visiting `/login` are redirected to `/leads`.
- Leads grouped by status, with AI intent, urgency, score, summary and draft reply. Possible emergencies and leads needing review are highlighted.
- Optional automatic routine replies from saved clinic facts; staff review, editing and approval for non-routine email; recorded patient replies stop pending follow-ups.
- Clinic-scoped data, owner/staff roles, request validation, public-form rate limiting and a honeypot field.
- Metrics for enquiries, bookings, response time, AI cost and outstanding work.
- Mock AI and email logging for a local demo without paid API calls or real email delivery.

## Stack and structure

| Area | Technology | Location |
| --- | --- | --- |
| Public site and staff dashboard | Next.js 16.5, React 19, TypeScript, Tailwind CSS | `web/` |
| API and authentication | NestJS, JWT, Prisma | `api/` |
| Database | PostgreSQL 16 | Docker Compose |
| Background jobs | Redis 7 and BullMQ | Docker Compose and `api/` |
| AI and email integrations | OpenAI, Gmail SMTP and optional Resend | `api/` |
| Testing | Jest and Playwright | `api/src/`, `web/e2e/` |

Public routes use `web/app/(site)/` and `web/components/site/`, with scoped CSS. Dashboard routes retain their own layout and navigation. Cache Components remain enabled; the home page has a prerendered shell with session-aware Login / View Dashboard buttons, while authenticated pages render per request.

## Run locally

Prerequisites: Node.js 22.12 or newer, npm, and Docker with Compose.

From the repository root:

```sh
npm --prefix api ci
npm --prefix web ci
docker compose up -d
cp api/.env.example api/.env
```

In `api/.env`, replace `JWT_SECRET` with a random value of at least 32 characters. For example, generate one with `openssl rand -hex 32`. Set `AI_MOCK=true` and `EMAIL_MODE=log` for the local demo. The example database URL points to PostgreSQL on port **5433**; Redis runs on **6379**.

Initialize the demo database:

```sh
cd api
npx prisma generate
npx prisma migrate deploy
npx prisma db seed
```

The seed creates the fictional clinic, its knowledge items and the demo owner account. Run it only against a demo database: it replaces that clinic’s knowledge items.

Start these in separate terminals from the repository root:

```sh
# API — http://localhost:4000
PORT=4000 AI_MOCK=true EMAIL_MODE=log npm --prefix api run start:dev
```

```sh
# Public website and dashboard — http://localhost:3000
npm --prefix web run dev -- -p 3000
```

Demo staff login: **owner@mintleaf.test** / **Demo1234!**

## Routes

| URL | Purpose |
| --- | --- |
| `/` | Mintleaf Dental home page |
| `/embed` | Standalone enquiry form; optional `?clinic=mintleaf-demo` |
| `/login` | Staff sign-in; valid sessions redirect to `/leads` |
| `/leads` | Staff enquiry list and status filters |
| `/leads/[id]` | Lead details, drafts, conversation, activity and follow-ups |
| `/metrics` | Clinic metrics |
| `/inbox` | Gmail sync status and clinic-related messages needing manual matching |

Dashboard routes require staff login. Public pages and the enquiry form are available without login.

## Configuration

Local environment files must stay out of Git. Committed `.env.example` files contain placeholders only.

| Variable | Location | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | `api/.env` | PostgreSQL connection; local example uses port 5433 |
| `REDIS_HOST`, `REDIS_PORT` | `api/.env` | Queue connection; defaults to localhost:6379 |
| `PORT` | `api/.env` | API port, normally 4000 |
| `JWT_SECRET` | `api/.env` | Random signing secret, at least 32 characters |
| `WEB_ORIGIN` | `api/.env` | Web origin, normally `http://localhost:3000` |
| `AI_MOCK` | `api/.env` | `true` uses deterministic mock analysis |
| `OPENAI_API_KEY`, `AI_MODEL` | `api/.env` | Real AI credentials and model when mock mode is disabled |
| `AI_INPUT_USD_PER_MTOK`, `AI_OUTPUT_USD_PER_MTOK` | `api/.env` | Optional model-specific cost estimates |
| `AUTO_REPLY_ENABLED` | `api/.env` | `true` enables automatic answers for recognized routine questions; default is off |
| `EMAIL_MODE` | `api/.env` | `log` for the demo; `gmail` for Gmail SMTP; `resend` for Resend |
| `GMAIL_INBOX_ENABLED` | `api/.env` | `true` enables incoming Gmail reply polling; default is off |
| `GMAIL_CLINIC_ID` | `api/.env` | Clinic assigned to this mailbox, e.g. `mintleaf-demo` |
| `GMAIL_POLL_INTERVAL_MS` | `api/.env` | Poll interval, 30000–300000 ms (default 30000) |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | `api/.env` | Gmail address and Google app password for Gmail mode |
| `EMAIL_TEST_RECIPIENT` | `api/.env` | Optional Resend account email; prevents unsupported demo recipients when using the resend.dev test sender |
| `RESEND_API_KEY`, `EMAIL_FROM` | `api/.env` | Credentials and sender for Resend mode |
| `API_URL` | `web/.env.local` | Server-side API URL; defaults to `http://localhost:4000` |
| `NEXT_PUBLIC_SITE_URL` | `web/.env.local` | Public origin for canonical, Open Graph and sitemap URLs; defaults to `http://localhost:3000` |

Copy `web/.env.example` to `web/.env.local` if you need overrides. Rebuild the web app after changing its public origin. For real integrations, configure your own provider credentials and sender; never reuse the demo login for real patient data.

## Send through Gmail

Enable Google 2-Step Verification, then create a dedicated **ClinicPilot** app password at https://myaccount.google.com/apppasswords. Google explains account eligibility at https://support.google.com/accounts/answer/185833. Use an app password, not your regular Google password.

Set these values directly in the ignored `api/.env` file:

```env
EMAIL_MODE=gmail
GMAIL_USER=your-address@gmail.com
GMAIL_APP_PASSWORD=your-google-app-password
```

Restart the API without the demo command’s `EMAIL_MODE=log` override:

```sh
PORT=4000 AI_MOCK=true npm --prefix api run start:dev
```

Gmail mode sends approved replies through `smtp.gmail.com:465` with TLS, using `GMAIL_USER` as the sender. It does not use Resend, `EMAIL_FROM` or the Resend test-recipient restriction. Recipients remain the addresses entered in each enquiry; no recipient is substituted. Gmail sending limits still apply. Missing credentials or sending failures preserve the draft. Enable the optional incoming Gmail integration below to import patient replies.

## Receive patient replies in the dashboard

The Gmail app password used for SMTP can also connect to `imap.gmail.com:993` over TLS. In `api/.env`, set:

```env
GMAIL_INBOX_ENABLED=true
GMAIL_CLINIC_ID=mintleaf-demo
GMAIL_POLL_INTERVAL_MS=30000
```

Apply migrations with `npx prisma migrate deploy` in `api/`, regenerate the Prisma client with `npx prisma generate`, and restart the API. Open **Inbox** in the staff navigation to see sync status. Polling runs through BullMQ while the API, PostgreSQL and Redis are running. The default interval is 30 seconds; dashboard auto-refresh can add a short display delay.

The first successful sync establishes a checkpoint at the newest INBOX message. It does not import historical mail. Restarts resume from the saved UID checkpoint, including messages read in Gmail. Archived messages outside INBOX are not scanned. No Gmail mail is deleted or marked read. Only clinic-related candidates have their bodies fetched; unrelated personal messages are not stored in ClinicPilot.

**Start a new tracked conversation after this update:** outgoing messages now save a Message-ID. Patient replies are matched by `In-Reply-To`/`References` and the exact patient sender address, never by subject alone. Existing emails sent before message tracking was added cannot be reliably matched and may appear in the manual review queue. Using a second email address, reply to a newly sent clinic email to test the full flow; the clinic account’s own messages are intentionally ignored.

A matched, authenticated reply appears in its lead conversation, cancels pending follow-ups and supersedes unsent drafts based on older context. Recognized routine questions can be answered automatically when automation is enabled. Medical, urgent, sensitive, complex or unclear replies, attachments, and sensitive quoted history require staff review. Replies in already-sensitive or closed threads are also held. Automatic answers are limited to three per thread per hour to avoid runaway exchanges.

Gmail sender authentication must pass before automatic matching. Clinic-related messages with unknown references, sender mismatches or uncertain authentication appear under **Inbox → Needs manual review**. Review them in Gmail and, if appropriate, use the existing manual reply log for the correct lead. Dismissing an item only removes it from the review list; it does not delete the email. Attachments remain in Gmail and are not stored or sent to AI. Out-of-office messages, mailing-list mail, delivery failures and the clinic’s own messages do not generate replies.

Set `GMAIL_INBOX_ENABLED=false` to stop polling. Disabling `AUTO_REPLY_ENABLED` keeps incoming sync active but requires staff approval for responses. SMTP delivery and mailbox sync use the same account; keep the app password only in your ignored local environment file.

## How a lead flows

1. A visitor submits synthetic details on `/` or `/embed`.
2. The shared form posts through `/api/proxy/leads` to the API.
3. The API stores the lead for the clinic and queues analysis in BullMQ.
4. AI generates classifications, a summary and a draft reply, with deterministic emergency checks.
5. With `AUTO_REPLY_ENABLED=true`, recognized low-urgency administrative questions get a reply assembled from saved clinic facts. Other enquiries remain drafts for staff to review, edit and approve.
6. The first staff-approved reply schedules follow-up drafts. Routine automatic answers do not start appointment follow-ups. Recording a patient reply or marking a lead booked/lost cancels pending follow-ups.

In log mode, outgoing email content is printed to the API console. Incoming Gmail replies are imported when inbox sync is enabled; staff can also record replies manually. Marking a lead booked changes its status; it does not reserve an appointment slot.

## Automatic routine replies

Set `AUTO_REPLY_ENABLED=true` in `api/.env` and restart the API to enable this for **new enquiries and matched incoming email replies**. Set it to `false` to return all replies to staff approval. Previously created drafts are not sent automatically.

Recognized questions about opening hours, saved service descriptions and prices, parking, payments, walk-ins, and simple greetings can be answered automatically when urgency is low. Automatic reply text is built from clinic knowledge rather than sending unrestricted AI-generated text. Unknown questions, multiple requests, medical symptoms, urgent/high-priority messages, complaints, sensitive details and appointment confirmations require staff review. Lead scores describe booking likelihood, not confidence, and never determine automatic-send eligibility.

The dashboard shows review reasons and labels automatic messages in the conversation. Spam gets no reply, phone-only enquiries require manual contact, and sending failures remain visible for review. Automatic replies do not trigger a follow-up sequence. Human approval still applies to follow-up drafts. Manually logged incoming replies do not trigger automatic answers; matched Gmail replies do.

## Checks and tests

```sh
npm --prefix web run lint
npm --prefix web run build
npm --prefix api run build
npm --prefix api test -- --runInBand
npm --prefix api run test:inbox
```

For browser tests, run the API with `EMAIL_MODE=log AI_MOCK=true AUTO_REPLY_ENABLED=true` against the seeded demo database, and start the web app. This exercises automatic replies without sending real email:

```sh
cd web
npx playwright install chromium
npm run test:e2e
```

Playwright checks the public home page at phone, tablet and desktop widths, enquiry submissions, the standalone embed form, session-aware buttons, dashboard access, session redirects, draft approval and emergency alerts. It creates synthetic leads in the demo database. The public form accepts five submissions per minute per IP; allow that window to reset before repeatedly rerunning submission tests.

`test:inbox` uses an isolated temporary fixture clinic, forces log-only delivery and cleans up its fixture records. It checks actual database threading, routine sending, sensitive approval, duplicates, sender quarantine and follow-up cancellation without reading Gmail or sending email.

AI evaluations are available with `npm --prefix api run eval`. Configure the desired AI mode before running them; real-provider evaluation can incur API charges. CI builds and tests the API, lints and builds the web app, and runs browser tests with PostgreSQL and Redis.

## Demo walkthrough and screenshots

Open the public home page and submit a synthetic enquiry. Use **Staff login**, open the new lead, and review its draft. With mock AI and email logging enabled, approving the draft demonstrates the workflow without contacting anyone.

For screenshots, capture `/` at phone, tablet and desktop widths, plus the staff lead list and draft review screen. Keep the fictional-data notice visible when sharing public-site screenshots. Generated reports, browser session files and local environment files should not be committed.

## Current limitations and next steps

This is a demonstration project. Useful next improvements are lead search and pagination, a dedicated draft-approval inbox, visible retry controls for failed AI jobs, and a clinic knowledge editor that keeps website copy and AI context in one source. Appointment scheduling and attachment processing are not implemented. Incoming Gmail support currently maps one configured mailbox to one clinic.

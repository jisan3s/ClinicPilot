# ClinicPilot

ClinicPilot is a dental enquiry management demo with a public clinic website, a staff dashboard, and AI-assisted draft replies that staff review before sending.

The fictional **Mintleaf Dental Clinic** website and the dashboard run together in one Next.js app on **port 3000**. A NestJS API on **port 4000** handles authentication, leads, queued analysis, email and follow-ups.

> Demo website with fictional clinic and synthetic data. Do not enter real personal or medical information.

## Features

- Public Home, Services, About and Contact pages with responsive layouts, accessible navigation, page metadata and emergency notices.
- Clinic services, prices, opening hours and FAQs matching the API seed data, with browser tests to catch differences.
- One shared enquiry form used directly on `/contact` and on the standalone `/embed` page.
- Staff login with an HTTP-only session cookie. Signed-in staff visiting `/login` are redirected to `/leads`.
- Leads grouped by status, with AI intent, urgency, score, summary and draft reply. Possible emergencies and leads needing review are highlighted.
- Human review, editing and approval before outgoing email; recorded patient replies stop pending follow-ups.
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
| AI and email integrations | OpenAI and Resend | `api/` |
| Testing | Jest and Playwright | `api/src/`, `web/e2e/` |

Public routes use `web/app/(site)/` and `web/components/site/`, with scoped CSS. Dashboard routes retain their own layout and navigation. Cache Components remain enabled; public pages are static and authenticated pages render per request.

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
| `/services` | Services, prices and FAQs |
| `/about` | Fictional clinic story and team |
| `/contact` | Contact details, opening hours and enquiry form |
| `/embed` | Standalone enquiry form; optional `?clinic=mintleaf-demo` |
| `/login` | Staff sign-in; valid sessions redirect to `/leads` |
| `/leads` | Staff enquiry list and status filters |
| `/leads/[id]` | Lead details, drafts, conversation, activity and follow-ups |
| `/metrics` | Clinic metrics |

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
| `EMAIL_MODE` | `api/.env` | `log` for the demo; `resend` for real sending |
| `RESEND_API_KEY`, `EMAIL_FROM` | `api/.env` | Credentials and sender for Resend mode |
| `API_URL` | `web/.env.local` | Server-side API URL; defaults to `http://localhost:4000` |
| `NEXT_PUBLIC_SITE_URL` | `web/.env.local` | Public origin for canonical, Open Graph and sitemap URLs; defaults to `http://localhost:3000` |

Copy `web/.env.example` to `web/.env.local` if you need overrides. Rebuild the web app after changing its public origin. For real integrations, configure your own provider credentials and sender; never reuse the demo login for real patient data.

## How a lead flows

1. A visitor submits synthetic details on `/contact` or `/embed`.
2. The shared form posts through `/api/proxy/leads` to the API.
3. The API stores the lead for the clinic and queues analysis in BullMQ.
4. AI generates classifications, a summary and a draft reply, with deterministic emergency checks.
5. Staff review, edit and approve the draft in the dashboard before sending.
6. The first sent reply schedules follow-up drafts. Recording a patient reply or marking a lead booked/lost cancels pending follow-ups.

In log mode, outgoing email content is printed to the API console. Incoming patient replies are currently recorded manually. Marking a lead booked changes its status; it does not reserve an appointment slot.

## Checks and tests

```sh
npm --prefix web run lint
npm --prefix web run build
npm --prefix api run build
npm --prefix api test -- --runInBand
```

With both servers running against the seeded demo database:

```sh
cd web
npx playwright install chromium
npm run test:e2e
```

Playwright checks the public pages at phone, tablet and desktop widths, seed-matched content, contact submissions, dashboard access, session redirects, draft approval and emergency alerts. It creates synthetic leads in the demo database. The public form accepts five submissions per minute per IP; allow that window to reset before repeatedly rerunning submission tests.

AI evaluations are available with `npm --prefix api run eval`. Configure the desired AI mode before running them; real-provider evaluation can incur API charges. CI builds and tests the API, lints and builds the web app, and runs browser tests with PostgreSQL and Redis.

## Demo walkthrough and screenshots

Open the public home page, review `/services`, and submit a synthetic enquiry on `/contact`. Use **Staff login**, open the new lead, and review its draft. With mock AI and email logging enabled, approving the draft demonstrates the workflow without contacting anyone.

For screenshots, capture `/`, `/services`, `/about` and `/contact` at phone, tablet and desktop widths, plus the staff lead list and draft review screen. Keep the fictional-data notice visible when sharing public-site screenshots. Generated reports, browser session files and local environment files should not be committed.

## Current limitations and next steps

This is a demonstration project. Useful next improvements are lead search and pagination, a dedicated draft-approval inbox, visible retry controls for failed AI jobs, and a clinic knowledge editor that keeps website copy and AI context in one source. Appointment scheduling and automatic inbound email processing are not implemented.

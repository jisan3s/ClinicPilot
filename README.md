# ClinicPilot

ClinicPilot is a demo dental enquiry dashboard with a NestJS API, PostgreSQL and Redis.

## Demo clinic website

`clinic-site/` is a fictional Mintleaf Dental Clinic website with Home, Services, About and Contact pages. Prices, hours and FAQs match `api/prisma/seed.ts`; the browser tests check for drift. All people, stories and contact details are fictional. Use synthetic enquiries only.

Install each app with `npm ci` in `api/`, `web/` and `clinic-site/`. Run `docker compose up -d` for PostgreSQL (5433) and Redis (6379). Copy `api/.env.example` to `api/.env`, set a local `JWT_SECRET`, and set `AI_MOCK=true` and `EMAIL_MODE=log` for a demo without external AI or email calls. In `api/`, run `npx prisma generate`, `npx prisma migrate deploy`, then `npx prisma db seed` against your demo database.

Run these in three terminals from the repository root:

```sh
cd api && PORT=4000 npm run start:dev
cd web && npm run dev -- -p 3000
cd clinic-site && npm run dev
```

Open http://localhost:3001. The dashboard is http://localhost:3000 (seeded demo login: `owner@mintleaf.test` / `Demo1234!`).

Optional local environment files (never commit them):

- `web/.env.local`: `API_URL=http://localhost:4000`, `CLINIC_SITE_ORIGIN=http://localhost:3001` (a single HTTP(S) origin, no path).
- `clinic-site/.env.local`: `NEXT_PUBLIC_CLINICPILOT_URL=http://localhost:3000` (base URL, no `/embed`), `NEXT_PUBLIC_SITE_URL=http://localhost:3001` (canonical/OG/sitemap origin).

These URLs are the defaults; examples live in each app’s `.env.example`. Restart/rebuild after changing them. For hosting, use matching HTTPS origins. Configure any reverse proxy to preserve the `/embed` CSP and avoid adding `X-Frame-Options` to that route. Other dashboard routes deny framing.

An enquiry goes from the clinic Contact iframe to `web`’s `/embed` form, which POSTs to `/api/proxy/leads`, then the API’s `/leads` endpoint for `mintleaf-demo`. The API stores it and queues analysis; staff see the lead and review the draft in the dashboard. The form sends its height only to `CLINIC_SITE_ORIGIN`; the clinic checks the sender’s origin and iframe window before resizing.

In `clinic-site/`, run `npm run lint`, `npm run build` and `npm run test:e2e` (install Chromium once with `npx playwright install chromium`). With the API and dashboard running and the demo database seeded, run `CLINICPILOT_INTEGRATION=true npm run test:e2e -- --project=desktop` to submit a synthetic enquiry, confirm it in the dashboard, and check framing headers and resizing. The regular suite covers phone, tablet and desktop widths and starts the clinic server automatically.

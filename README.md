# ClinicPilot

ClinicPilot runs one Next.js app on port 3000, serving the public Mintleaf Dental Clinic website (`/`, `/services`, `/about`, `/contact`) and the staff dashboard (`/login`, `/leads`, `/leads/[id]`, `/metrics`), plus a NestJS API on port 4000. `/embed` remains a standalone enquiry form.

## Demo clinic website

The clinic, dentists, testimonials and contact details are fictional. Use synthetic enquiries only. Service descriptions, prices, opening hours and FAQs match `api/prisma/seed.ts`; browser tests check for drift. Public pages share their own layout and scoped styles, separate from dashboard navigation and authentication. `/contact` and `/embed` reuse `web/components/lead-form.tsx` directly.

Install dependencies with `npm ci` in `api/` and `web/`. Run `docker compose up -d` for PostgreSQL (5433) and Redis (6379). Copy `api/.env.example` to `api/.env`, set a local `JWT_SECRET`, and use `AI_MOCK=true` and `EMAIL_MODE=log` for a demo without external AI or email calls. In `api/`, run `npx prisma generate`, `npx prisma migrate deploy`, then `npx prisma db seed` against your demo database.

Run these in separate terminals from the repository root:

```sh
PORT=4000 AI_MOCK=true EMAIL_MODE=log npm --prefix api run start:dev
npm --prefix web run dev -- -p 3000
```

Open http://localhost:3000 for the clinic, or http://localhost:3000/login for staff (seeded demo login: `owner@mintleaf.test` / `Demo1234!`). Optional `web/.env.local` settings: `API_URL=http://localhost:4000` and `NEXT_PUBLIC_SITE_URL=http://localhost:3000` (canonical, Open Graph and sitemap origin). These are the defaults. Never commit local environment files; placeholder settings are in `web/.env.example`.

## How a lead flows

A patient fills the form on `/contact` → the web proxy forwards it to the API → the API saves the lead and queues analysis → AI creates a draft → staff review and approve it in the dashboard. Mock AI and email logging let you demonstrate this without paid calls or sending real email. Dashboard routes still require staff login; the proxy allowlist is unchanged.

## Checks and screenshots

Run `npm run lint` and `npm run build` in `web/`, and `npm run build` and `npm test` in `api/`. With the API and web servers running against the seeded demo database, run `npm run test:e2e` in `web/` (install Chromium once with `npx playwright install chromium`). The anonymous project covers public pages at phone, tablet and desktop widths and submits one unique synthetic enquiry through `/contact`; existing owner tests cover draft approval and emergency alerts.

For demo screenshots, capture `/`, `/services`, `/about` and `/contact` at phone, tablet and desktop widths. Keep the fictional-data notice visible when sharing screenshots. Browser reports and screenshots are generated artifacts and should not be committed.

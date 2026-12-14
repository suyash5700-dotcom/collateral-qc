# CollateralQC

AI quality check for real-estate marketing collaterals (brochures, print ads, hoardings, artworks).
Users upload their files with optional architectural drawings and fact sheets, spend credits, and get a
page-by-page report covering:

- **Language & basic errors**: spelling, grammar, inconsistent names, figures, units and phone numbers
- **Facts verified online**: RERA number, landmark distances, metro lines, awards (with source links)
- **Drawings cross-check**: carpet areas, room labels, unit mix and counts against the drawings
- **RERA & ASCI compliance**: RERA number and QR code, carpet-area disclosure, disclaimers, risky claims

## Stack

| Part | Choice |
|---|---|
| Web app | Next.js 16 (App Router, TypeScript, Tailwind v4), deploy on Vercel |
| Auth, database, file storage | Supabase (Google + email magic-link sign-in, Postgres with row-level security, private storage bucket) |
| Background jobs | Inngest (each QC step is a retried, durable step) |
| AI | Claude Opus 5.5 via the Anthropic API: PDFs and images through the Files API, web search and web fetch for fact checks, structured JSON output |
| Payments | Razorpay Checkout (UPI, cards, net banking) + webhook |
| Mobile | Installable PWA (manifest + icons). A React Native app can reuse the same API later. |

## How a check runs

`src/inngest/run-check.ts`

1. **upload-files**: files are copied from Supabase Storage to the Anthropic Files API (expire after 24h, deleted when done).
2. **extract**: Claude reads everything and builds an inventory: project, RERA numbers, every claim, every unit type and area.
3. **Four checks in parallel**: language, facts (with web search), drawings (only if drawings or references were uploaded), compliance.
   All stages share the same system prompt, tools and file prefix, so the files are cached once and re-read at about 5% of the input price.
4. **write-report**: findings are merged, sorted by severity and scored; Claude writes an executive summary.
5. If any step fails after retries, the check is marked failed and **the credits are refunded automatically**.

Prompts live in `src/lib/qc/prompts.ts`; that's the file to tune for depth and tone.

## Credits

- New users get 2 free credits (`handle_new_user` trigger in the migration).
- 1 credit = up to 24 pages of collateral + drawings; pages are counted on the server (`src/lib/pricing.ts`).
- Every balance change is written to `credit_ledger`. `spend_credits` and `grant_credits` are atomic Postgres functions only the server can call. Purchases and refunds are idempotent.

## Setup

### 1. Supabase
1. Create a project at supabase.com (region: Mumbai `ap-south-1`).
2. SQL editor: run `supabase/migrations/0001_init.sql`.
3. Authentication > Providers: enable Email (magic link) and Google (needs a Google Cloud OAuth client).
4. Authentication > URL configuration: set Site URL to your domain and add `https://YOUR-DOMAIN/auth/callback` (and `http://localhost:3000/auth/callback`) to redirect URLs.

### 2. Anthropic API
Create an API key at console.anthropic.com and add billing credit. This is separate from a claude.ai subscription.

### 3. Inngest
Sign up at inngest.com, create an app, and copy the event key and signing key. After deploying, sync the app at
`https://YOUR-DOMAIN/api/inngest` (or install the Inngest Vercel integration, which does this automatically).

### 4. Razorpay
1. Create an account and complete KYC (business details are required for live mode). Test mode works without it.
2. Copy the key ID and secret.
3. Webhooks: add `https://YOUR-DOMAIN/api/razorpay/webhook` with events `payment.captured` and `order.paid`, and set a secret.

### 5. Environment
Copy `.env.example` to `.env.local` and fill it in. Add the same variables to Vercel.

### 6. Run locally
```bash
npm install
npm run dev                      # http://localhost:3000
npx inngest-cli@latest dev       # in a second terminal: runs background jobs locally
```

### 7. Deploy
Import the repo in Vercel and add the environment variables. A deep check step can run for several minutes, so use a plan
that allows long function durations (`maxDuration = 800` is set on `/api/inngest`; on the Hobby plan, lower it to 300).

## Cost per check (estimate)

A 20-page brochure with drawings on Claude Opus 5.5 is roughly **$0.80–1.50** (about ₹70–130) in API cost, mostly the four checks
reading the cached files plus their reasoning output, and about $0.01 per web search. The real cost is saved on every check in
`checks.usage.cost_usd`, so you can tune pricing from real data.

## Project layout

```
src/
  app/                   pages and API routes
    api/checks           create a check (counts pages, spends credits, queues the job) + status poll
    api/inngest          Inngest endpoint
    api/razorpay/*       order, browser verify, webhook
    checks/new           upload form
    checks/[id]          live progress + report (print to PDF)
    credits              buy packs, ledger history
  inngest/run-check.ts   the QC pipeline
  lib/qc/                Claude client, prompts, output schemas
  lib/pricing.ts         credit packs and credits-per-page
  proxy.ts               session refresh + route protection
supabase/migrations/     database schema, RLS, credit functions, storage bucket
```

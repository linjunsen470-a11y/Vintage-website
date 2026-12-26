# realismthriftglobal.com

Factory-direct vintage hoodie and trouser bale storefront built on Next.js App Router, Tailwind CSS v4, shadcn-style editorial tokens, Drizzle ORM + Cloudflare D1, Cloudflare R2 private media with `aws4fetch` presigned uploads, Resend transactional email, Cloudflare Access, and a decoupled `PaymentProvider` abstraction (active Mock checkout + production-ready Oceanpayment integration scaffold).

## Architecture Overview

### Storefront & Portals
- `/` — Archival editorial landing page, factory trust bar, featured bale grid, flat-laid US/EU grading breakdown, unboxing video evidence wall, and trial-to-200 kg+ bulk credit pathway
- `/bales` — Filterable catalog of 12 curated hoodie, trouser, and starter split bales (15–20 kg trial, 25 kg style, 45 kg standard) with live Sea-Truck vs Air DDP per-piece toggle
- `/bales/[slug]` — Bale specification dossier with live Air DDP (8–12d) vs Sea-Truck DDP (20–35d) landed `$/pc` calculator, flat-laid US/EU sizing distribution, mandatory WhatsApp checkout, and 200 kg+ bulk upgrade strip
- `/bulk` — 200 kg+ bulk wholesale tiers, 100% trial bale credit ledger, and direct bulk inquiry form
- `/guide` — Measured US/EU flat-lay sizing tables (pit-to-pit & waist), grading rules, and Air vs Sea-Truck DDP customs guide
- `/approve/[token]` — Exclusive anti-chargeback pre-shipment inspection video sign-off portal recording UTC timestamp, buyer IP, and User-Agent into D1 (`demo-lot-260408` available for preview)
- `/admin` — Minimalist operations console protected by Cloudflare Zero Trust Access for stock/price edits, order inspection status, direct-to-R2 presigned video uploads, and bulk inquiries

### Cloudflare Serverless Backend
- **Database (D1 + Drizzle)**: `src/db/schema.ts` defines `products`, `orders`, `video_approvals`, and `bulk_inquiries` with migrations in `drizzle/0000_initial.sql` and seed data in `drizzle/seed.sql`. Gracefully falls back to an in-memory catalog store when D1 is unprovisioned in local dev/preview.
- **Private Media (R2 + `aws4fetch`)**: Admin video uploads request a 10-minute presigned PUT URL from `POST /api/admin/upload-url` and upload directly from browser to R2 (zero Worker binary proxying). Inspection videos remain private and stream only through `GET /api/media/inspection/[token]`.
- **Transactional Email (Resend)**: `src/lib/email.ts` sends order confirmation, inspection video ready, approval audit receipt, and bulk inquiry alerts (safe no-op when `RESEND_API_KEY` is unset).
- **Payments (`PaymentProvider`)**: `src/lib/payments/` isolates `MockPaymentProvider` (active by default) and `OceanpaymentProvider` (SHA-256 request signing, hosted redirect/embed payload builder, and verified async webhook handler).

## Local Setup

Use Node.js 24+ (or 22 LTS locally) and pnpm 12.31.0. Run from the repository root:

```sh
pnpm install --frozen-lockfile
cp .env.example .env.local
pnpm dev
```

No external cloud credentials are required to run locally or build the Worker bundle.

## Production Provisioning (Cloudflare)

1. **Create D1 database** and paste its UUID into `wrangler.jsonc`:
   ```sh
   pnpm exec wrangler d1 create realism-thrift-db
   pnpm exec wrangler d1 execute realism-thrift-db --remote --file=drizzle/0000_initial.sql
   pnpm exec wrangler d1 execute realism-thrift-db --remote --file=drizzle/seed.sql
   ```
2. **Create private R2 bucket** and configure CORS to allow `PUT` from `https://realismthriftglobal.com`:
   ```sh
   pnpm exec wrangler r2 bucket create realism-thrift-media
   ```
3. **Configure Workers secrets** (keep credentials out of Git):
   - `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `ADMIN_NOTIFY_EMAIL`
   - `CLOUDFLARE_ACCOUNT_ID`, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`
   - `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD` (protect `/admin` and `/api/admin/*` in Cloudflare Zero Trust)
   - `PAYMENT_PROVIDER=oceanpayment`, `OCEANPAYMENT_ACCOUNT`, `OCEANPAYMENT_TERMINAL`, `OCEANPAYMENT_SECURE_CODE` (when ready for live Oceanpayment checkout)

## Verification

```sh
pnpm lint
pnpm typecheck
pnpm build:worker
pnpm exec wrangler deploy --dry-run
```

Use `pnpm preview` to rebuild and test locally under `workerd`.

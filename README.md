# realismthriftglobal.com

Factory-direct vintage hoodie and trouser bale storefront built on Next.js App Router, Tailwind CSS v4, shadcn-style editorial tokens, Drizzle ORM + Cloudflare D1, Cloudflare R2 private media with `aws4fetch` presigned uploads, Resend transactional email, Cloudflare Access, and a decoupled `PaymentProvider` abstraction (opt-in mock checkout and an Oceanpayment scaffold).

## Architecture Overview

### Storefront & Portals
- `/` — Retail shop with a shoppable hero, selected bales, categories and a link to our wholesale sister site
- `/bales` — Search, saved bales on this device, category and weight filters, delivery quotes and price sorting
- `/bales/[slug]` — Gallery, region and shipping selection, quantity, payment badges, sizes and grading, with direct handoff to `/checkout`
- `/checkout` — Dedicated Shopify-style two-column checkout workbench (mobile collapsible order summary, explicit US/UK/EU country selector mapped to DDP freight zones, mandatory WhatsApp, Oceanpayment hosted terminal scaffold with sandbox/production URL consistency guard, and order confirmation view)
- `/bulk` — RealismThrift wholesale link and optional 200 kg+ inquiry form with manually verified trial credit
- `/guide` — Measured US/EU flat-lay sizing tables (pit-to-pit & waist), grading rules, and Air vs Sea-Truck DDP customs guide
- `/approve/[token]` — Exclusive anti-chargeback pre-shipment inspection video sign-off portal recording UTC timestamp, buyer IP, and User-Agent into D1 (`demo-lot-260408` available for preview)
- `/admin` — Minimalist operations console protected by Cloudflare Zero Trust Access for stock/price edits, order inspection status, direct-to-R2 presigned video uploads, and bulk inquiries

### Cloudflare Serverless Backend
- **Database (D1 + Drizzle)**: `src/db/schema.ts` defines `products`, `orders`, `video_approvals`, and `bulk_inquiries` with migrations in `drizzle/0000_initial.sql`, idempotent catalog seed in `drizzle/seed.sql` (`INSERT OR IGNORE`), and local-only demo fixtures in `drizzle/seed.dev.sql`. When D1 is bound, database errors fail loudly without falling back to memory; in-memory storage is restricted to explicit local development when `DB` is unbound.
- **Private Media (R2 + `aws4fetch`)**: Admin video uploads request a 10-minute presigned PUT URL from `POST /api/admin/upload-url` and upload directly from browser to R2 (zero Worker binary proxying). Orders only enter `video_ready` after payment and R2 `head()` object verification; buyer sign-off locks evidence and preserves prior audit records if a video is replaced. Inspection videos remain private and stream only through `GET /api/media/inspection/[token]`.
- **Transactional Email (Resend)**: `src/lib/email.ts` sends order confirmation, inspection video ready, approval audit receipt, and bulk inquiry alerts after database commits succeed (safe no-op when `RESEND_API_KEY` is unset).
- **Payments (`PaymentProvider`)**: `src/lib/payments/` isolates `MockPaymentProvider` (explicit local/test opt-in only; signed webhooks require `ALLOW_MOCK_PAYMENTS=true` + `MOCK_WEBHOOK_SECRET`) and `OceanpaymentProvider` (SHA-256 request signing, hosted redirect/embed payload builder using a non-secret return URL, ISO-2 `billing_country`, sandbox/production URL consistency guard, and verified async webhook handler). Production fails closed if payment credentials are incomplete or mismatched.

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
   `drizzle/seed.sql` uses `INSERT OR IGNORE` for catalog SKUs only and never overwrites live pricing, stock, or active flags. Optional local demo data lives separately in `drizzle/seed.dev.sql` (local only).
2. **Create private R2 bucket** and configure CORS to allow `PUT` from `https://realismthriftglobal.com`:
   ```sh
   pnpm exec wrangler r2 bucket create realism-thrift-media
   ```
3. **Configure Workers secrets** (keep credentials out of Git):
   - `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `ADMIN_NOTIFY_EMAIL`
   - `CLOUDFLARE_ACCOUNT_ID`, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`
   - `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD` (protect `/admin` and `/api/admin/*` in Cloudflare Zero Trust)
   - `PAYMENT_PROVIDER=oceanpayment`, `OCEANPAYMENT_ENV=sandbox|production`, `OCEANPAYMENT_ACCOUNT`, `OCEANPAYMENT_TERMINAL`, `OCEANPAYMENT_SECURE_CODE`, `OCEANPAYMENT_METHODS` (leave `OCEANPAYMENT_API_URL` unset to auto-select the matching sandbox/production endpoint)

### Railway Commerce Core (Scheme B — `commerce/`)
- **Vendure 3.9 + PostgreSQL (`commerce/`)**: Self-hosted headless commerce core prepared for Railway deployment (`commerce/Dockerfile`, `commerce/railway.toml`, `docs/railway-vendure-deployment.md`) using `DefaultJobQueuePlugin` (PostgreSQL SQL job queue, no Redis required initially). All customizations live strictly inside `commerce/src/plugins/` to respect Vendure's GPLv3 plugin exception:
  - `zip-freight-tax`: 29 markets (US, UK, 27 EU states), editable forwarder per-bale weight-band rates, ZIP/postcode normalization (leading-zero US ZIPs, ZIP+4, AK/HI/PR, UK Highlands/Islands/NI, EU island surcharges), **UK/EU VAT-inclusive pricing (`GBP`/`EUR`)**, and **US pre-tax pricing (`USD`)** with ZIP-based state sales tax estimates.
  - `bale-inspection`: Per-order-line R2 presigned video uploads, SHA-256 hashed approval tokens, version invalidation on video replacement, statutory-rights-preserving consent text, and a custom `OrderProcess` blocking shipment until all bale lines are approved.
  - `oceanpayment`: Multi-currency terminal resolution (`USD`/`GBP`/`EUR`), sandbox/production URL consistency guard, token-free `backUrl`, and signed `POST /webhooks/oceanpayment` handler.
  - `resend-email`: Event-driven order confirmation, warehouse filming cue, and dispatch notifications.
- **Storefront Bridge (`src/lib/market-pricing.ts`, `src/lib/vendure/client.ts`, `POST /api/quote`)**: Phase 1 keeps checkout, orders, and payments on one authoritative USD calculation (Cloudflare D1) so displayed summaries, payment sessions, and receipts never diverge, while exposing `POST /api/quote` (optional `COMMERCE_BACKEND=vendure` + `VENDURE_SHOP_API_URL` for Railway quote delegation, failing closed if unreachable in production) and isolating the Phase 2 multi-currency VAT/ZIP estimator to read-only preview. Full checkout/order/inspection cutover to Vendure occurs in Phase 2–4.

## Verification

Storefront (Cloudflare Workers + D1):
```sh
pnpm lint
pnpm typecheck
pnpm build:worker
pnpm exec wrangler deploy --dry-run --outdir .wrangler/check
node tests/order-flow.mjs .wrangler/check/worker.js
```

Commerce core (Railway Vendure + PostgreSQL):
```sh
pnpm --dir commerce run typecheck
pnpm --dir commerce run build
pnpm --dir commerce test
```

Use `pnpm preview` to rebuild and test locally under `workerd`.

## Vintage checkout demo on Cloudflare and Railway

The isolated demo is a separate React entry point in `src/preview` using the storefront catalog, market estimator and public images. It replaces the read-only Next preview on the preview hostname only. Production checkout is unchanged.

1. Run `node deploy/build-demo.mjs` with Node 24 and the root dependencies installed. The build checks the Vendure sample seed against the storefront. Publish `.wrangler/demo/worker.mjs` as a module to `realism-thrift-preview` only. Retain existing ASSETS (public/images), PREVIEW_DB and self binding. Never attach live credentials. Set QUOTE_ORIGIN to the HTTPS Railway service origin once available.
2. On a dedicated Railway staging project use an empty Postgres database. Set the service root to /commerce, config to /commerce/railway.toml, VINTAGE_PREVIEW=true and DATABASE_URL to the private Postgres reference. Use the Docker image command or explicitly run `sh preview.sh`. This migrates and seeds test data on startup and runs Vendure jobs and a catalog and restricted test service in one process. Expose only this service, never a public database or admin API. Verify /health and /quote?country=US&zip=90210&speed=standard&item=RTG-HD-18A:1 before binding the origin.
3. With Playwright installed and CHROMIUM set to a local Chromium binary, run `node tests/preview-flow.cjs`. Check that the quote request succeeds and the fallback warning is absent. Offline mode uses the labeled local estimate. Test rates, stock ceilings and FX are fixtures. Outside the gated test lane, orders, inspection and dispatch are tab-scoped simulations. No card input, customer records, real videos, email or tracking events. The silent inspection example sequences the existing hoodie bale, grading flatlay and inspection still.

### Preview access

The customer routes are `/account/register`, `/account/login`, `/account`, `/cart` and `/checkout`. The inline inbox is a tab-local illustration of email verification. It grants no backend privileges. Checkout sends only SKU counts, delivery speed, country and postcode for a quote. Use fictitious details.

The native staging console lives at https://vintage-admin.realismthriftglobal.com/admin/ behind an owner-only Cloudflare Access email policy. The Railway gateway verifies the signed Access assertion against ACCESS_ISSUER, ACCESS_AUD and ACCESS_OWNER before forwarding to the loopback Vendure server. Use https://vintage-admin.realismthriftglobal.com/logout to end the Access session. The staging console contains seeded catalog data. Browser-only orders and customer accounts never enter Vendure. Asset uploads are disabled.

### Previous read-only Next preview (rollback)

Build with `NEXT_PUBLIC_READ_ONLY_PREVIEW=true NEXT_PUBLIC_SITE_URL=https://preview.realismthriftglobal.com pnpm build:worker`.
Use the bundled dry-run worker.js alongside deploy/preview.mjs as the main module, with static assets served first.
Bind only PREVIEW_DB (isolated D1 initialized with 0000_initial.sql and seed.sql), ASSETS and the preview Worker self-reference.
Read-only GET/HEAD routes include `/`, `/bales`, `/bales/[slug]`, `/checkout`, `/bulk`, `/guide`, `/api/products`, and `/approve/demo-lot-260408`. No live credentials, R2, admin, payments or write routes. Leave both opt-in flags off outside local tests.

## Retail design and image sources

The retail storefront and [RealismThrift Wholesale](https://realismthrift.com/) share a company. The owner authorized reuse of the company's public imagery and copy for this store. [Terms §6](https://realismthrift.com/terms-of-service) identifies Dongguan Huihe Realismthrift Trading Co., Ltd. as the rights holder. The short company history is adapted from [About us](https://realismthrift.com/about-us). Wholesale minimums and promotions do not apply to the retail catalog.

| Local file under public/realism | Original | Use |
| --- | --- | --- |
| mark.webp | [RealismThrift mark](https://realismthrift.com/_next/static/media/logo-168.3lhnk49o6u3fa.webp) | Header, original WebP |
| inspection.webp | [Clothing inspection](https://realismthrift.com/images/about/working-qc-clothes.webp) | Company story |
| campus.webp | [Facility](https://realismthrift.com/images/hero-main.webp) | Company story |
| denim.webp | [Garment stacks](https://realismthrift.com/images/clothes/assorted-jeans-sweatpants-lee-fila-stack.webp) | Trousers category, illustrative only |

Photos are locally optimized WebP files. Product photography and SKU data come from the existing shop. External design references reviewed through Bright Data were [Rokit](https://www.rokit.co.uk/) for utility navigation, [Thrifted](https://www.thrifted.com/) for shopping-first calls to action, [Urban Industry](https://www.urbanindustry.co.uk/) for category navigation and [Beyond Retro](https://www.beyondretro.com/) for retail storytelling. No third-party photography, branding or copy was imported.

### Preview pack management

In staging Vendure, edit the USD variant price, Pack collection, Bale weight (15–45 kg, up to two decimals), Min/Max estimated pieces, Grading tier and Public wear & defect notes. The last field is buyer-visible. Keep internal costs and supplier notes out of it. Empty collection values fall back to the original category. The preview derives average piece price from USD pack price divided by the midpoint of the count range, before freight and tax. Refresh the listing after edits. Invalid ranges are omitted and a quote with changed specs cannot advance to simulated payment. Stock limits use on-hand less allocated in the staging stock location.

Deploy commerce first with the existing preview.sh migration, then update only the preview Worker. Check /api/preview-catalog for the 12 RTG variants. The independent /bales/examples sizing guide contains illustrative ranges without prices, images, SKUs or cart actions. Run tests/preview-specs.cjs and tests/preview-flow.cjs with Node and Playwright against the preview only.

### Controlled staging checkout

Open https://preview.realismthriftglobal.com/test with the owner's Cloudflare Access identity. Create a synthetic username and throwaway password or sign into an existing test account. The tab stores the Vendure session. Clear it before leaving a shared device and sign out of Access. Registration uses @example.invalid. No real contact details, payment instruments, email or dispatch.

Use preview.sh only on the isolated Railway service. Protect the preview host's /test path and descendants with a dedicated Access application limited to the owner. Set TEST_ACCESS_AUD to that application's audience. Reuse ACCESS_OWNER and ACCESS_ISSUER. Keep ACCESS_AUD exclusive to admin. The Worker forwards the Access assertion for same-origin JSON POST /test/api and Railway verifies it independently. The old /api/test route is retired.

The bag follows the synthetic customer across markets. Changing currency replaces the unplaced cart. Prices come from the selected Vendure channel. UK and EU include VAT. Freight, FX and tax rules are staging fixtures. PaymentSettled is simulated. Cancellation releases allocations and retains the original payment amount. History shows the latest 50 records.

Run node deploy/build-demo.mjs and node --test tests/preview-access.mjs. For an explicit staging write test only, generate a random 32-byte credential privately, set its SHA-256 digest as TEST_SHOP_SHA256 and set TEST_SHOP_UNTIL to a short UTC deadline on the isolated service. Pass the credential as TEST_SHOP_KEY to Node with CHROMIUM set and run node tests/preview-order.cjs. Playwright drives the locally built UI. Node calls the staging origin directly and checks the public quote. Each synthetic payment is cancelled and checked against a management read. Disable the digest immediately after testing. Verify the actual Access sign-in separately.

### Private inspection on isolated staging

1. Make a simulated purchase at https://preview.realismthriftglobal.com/test. Copy the order code from history.
2. With the separate admin Access identity, open https://vintage-admin.realismthriftglobal.com/admin/inspection and look up the order. Publish one synthetic JPEG and one synthetic MP4 covering all lines. Each file is limited to 1 MiB. Only use test fixtures. The preview process stores up to ten immutable pairs per order in the staging Postgres table preview_evidence. No public object, email, carrier or production integration is involved.
3. Refresh the buyer’s orders and review the files within 48 hours. Request reinspection or approve the displayed version. Publishing again invalidates any prior approval. Return to the desk and look up the order again to simulate shipment. Vendure performs the stock sale and records a manual fulfillment. The regular staging admin cannot directly advance these inspection or fulfillment states.
4. For a disposable local regression, build commerce and the demo. Run the preview on port 43220 with local Postgres at 127.0.0.1:5439 (postgres user and database), test-only Access signing fixtures and a short-lived shop key. Set LOCAL_ADMIN_ASSERTION, LOCAL_SHOP_KEY and CHROMIUM for node tests/preview-inspection.cjs. It backdates only its own third version and consumes one of each of two sample SKUs. Never point this test at a shared database.

### Staging market settings

Open https://vintage-admin.realismthriftglobal.com/admin/markets with the owner’s admin Access identity. Each of 29 destinations has its own availability, per-bale freight bands (standard, express and remote surcharge in US cents), freight FX and buffer, and included VAT where applicable. USD has no conversion or sales tax collection in this simulation. Currency and tax basis follow the three existing channels. SKU prices are integer minor units shared across the entire selected currency channel. Editing a EUR price also affects other EU countries. FX changes freight only. Reload after a conflicting save.

The isolated preview initializes missing preview_market rows once from the existing test fixtures. Vendure retains product prices and placed order amounts. Quote and simulated checkout use the same settings. A stale cart must be requoted. The public checkout produces only a tab-local receipt. Use /test for synthetic Vendure orders. No live payments or notifications.

Before launch confirm destinations and settlement currencies, price lists, FX source and refresh policy, carrier contracts, weight bands, remote areas and surcharges, transit times, tax registrations and nexus, product and freight tax treatment, import thresholds, customs duties, importer responsibility and any written DDP commitment. All values here are staging fixtures.

Run tests/preview-order.cjs with LOCAL_SHOP_KEY against the disposable local setup above. Run tests/preview-markets.cjs with LOCAL_ADMIN_ASSERTION and SHOP_ASSERTION (same local owner, separate test audience) and CHROMIUM. The latter edits DE and shared EUR prices, checks stale checkout and placed-order amounts, then restores settings and cancels its simulated order. Never use shared credentials or a shared database for this test.

See the [merchant guide](docs/preview-merchant.md) for native product, customer and order searches, discount codes and simulated refunds. With both LOCAL_ADMIN_ASSERTION and LOCAL_SHOP_KEY, tests/preview-order.cjs also creates disposable local promotions in each channel.

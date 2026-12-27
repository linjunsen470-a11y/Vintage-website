# Deploying Vendure Commerce Core on Railway (Scheme B — Phase 1)

This guide explains how to deploy the `commerce/` Vendure + PostgreSQL backend on **Railway** while keeping the Next.js 16 storefront on **Cloudflare Workers** and private inspection videos on **Cloudflare R2**.

> **Note:** No cloud instances are provisioned by this PR. Follow these steps when you are ready to spin up Railway.

## Architecture on Railway

- **Service 1 — PostgreSQL (Railway Plugin)**: Primary transactional database (`DATABASE_URL`) and Vendure SQL job queue (no Redis required initially).
- **Service 2 — `commerce-api`**: Public HTTPS Vendure Shop API (`/shop-api`), Admin API (`/admin-api`), Admin UI (`/admin`), and Oceanpayment webhook endpoint (`/webhooks/oceanpayment`).
- **Service 3 — `commerce-worker`**: Private background worker (`node dist/index-worker.js`) handling search indexing, Resend notifications, and async jobs.

## Step-by-Step Railway Provisioning

1. **Create a new Railway Project** and attach your GitHub repo (`linjunsen470-a11y/Vintage-website`).
2. **Add PostgreSQL**: Click **+ New → Database → PostgreSQL**. Railway automatically exposes `DATABASE_URL` inside the project.
3. **Create `commerce-api` Service**:
   - **Root Directory**: `commerce`
   - **Builder**: Dockerfile (`commerce/Dockerfile` + `commerce/railway.toml` detected automatically)
   - **Start Command**: `node dist/index.js`
   - **Healthcheck Path**: `/health`
   - **Custom Domain**: `api.realismthriftglobal.com` (proxied via Cloudflare; protect `/admin` and `/admin-api` with Cloudflare Access).
4. **Create `commerce-worker` Service**:
   - **Root Directory**: `commerce`
   - **Start Command**: `node dist/index-worker.js`
   - **Healthcheck**: Disable / clear `/health` on `commerce-worker` (only `commerce-api` exposes an HTTP server; the worker process has no HTTP listener).
   - Do **not** attach a public domain.
5. **Configure Shared Variables** (copy from `commerce/.env.example`):
   - Link `DATABASE_URL` from the Railway PostgreSQL service (`${{Postgres.DATABASE_URL}}`) and set `DATABASE_SSL=true` (`DATABASE_SSL_REJECT_UNAUTHORIZED=true` by default).
   - Set strong, non-placeholder `COOKIE_SECRET` (32+ chars), `SUPERADMIN_USERNAME`, and `SUPERADMIN_PASSWORD` (production startup refuses to boot if missing or placeholder).
   - Set Cloudflare R2 credentials (`CLOUDFLARE_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PRIVATE_INSPECTION_BUCKET`).
   - Set Resend (`RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `WAREHOUSE_NOTIFY_EMAIL`).
   - Keep `OCEANPAYMENT_ENABLED=false` and `OCEANPAYMENT_REFUNDS_ENABLED=false` until merchant onboarding and sandbox webhook reconciliation succeed; leave `OCEANPAYMENT_API_URL` unset so `OCEANPAYMENT_ENV` selects the matching endpoint automatically.
   - Set `US_SALES_TAX_NEXUS_STATES` only for US states where you have registered sales tax nexus (empty = `$0` US sales tax collected).
6. **Run Initial Migration & Seed** (in order, one-time against the empty Railway PostgreSQL database; never enable `DB_SYNCHRONIZE` in production):
   ```sh
   node dist/migrate.js
   node dist/seed/seed-bales.js
   ```
   - `node dist/migrate.js` applies the versioned TypeORM migrations bundled in `dist/migrations/` (`InitialVendureSchema` + future migrations).
   - `node dist/seed/seed-bales.js` is idempotent and initializes:
     - **US Channel (default, `USD`, `pricesIncludeTax: false`)** — Pre-tax prices; sales tax collected only in configured nexus states.
     - **UK Channel (`realismthrift-uk`, `GBP`, `pricesIncludeTax: true`)** — 20% UK VAT included in displayed prices.
     - **EU Channel (`realismthrift-eu`, `EUR`, `pricesIncludeTax: true`)** — Local VAT included across all 27 EU member states.
     - All **12 vintage hoodie & trouser bales** assigned across all 3 channels with separated base prices and local GBP/EUR VAT-inclusive variant prices.
     - **Standard Delivery** & **Express Delivery** shipping methods assigned to all 3 channels.
     - Environment-safe payment methods (`dummy-payment` in local dev only; never enabled in production; `oceanpayment-hosted` disabled by default until `OCEANPAYMENT_ENABLED=true`).
7. **Connect the Cloudflare Workers Storefront (Phase 1 Scope)**:
   - Setting `COMMERCE_BACKEND=vendure` requires a valid HTTPS `VENDURE_SHOP_API_URL=https://api.realismthriftglobal.com/shop-api` (missing/invalid URL fails closed with HTTP `503`, and upstream outages fail closed with HTTP `502`).
   - Phase 1 delegates `POST /api/quote` to Railway Vendure; submittable checkout (`POST /api/checkout`), orders, and pre-shipment approval (`/approve/[token]`) remain on the existing Cloudflare D1 USD pipeline until Phase 2–4 cutover so displayed totals and charged amounts stay 100% consistent.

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
   - Do **not** attach a public domain.
5. **Configure Shared Variables** (copy from `commerce/.env.example`):
   - Link `DATABASE_URL` from the Railway PostgreSQL service (`${{Postgres.DATABASE_URL}}`) and set `DATABASE_SSL=true`.
   - Set `COOKIE_SECRET`, `SUPERADMIN_USERNAME`, `SUPERADMIN_PASSWORD`.
   - Set Cloudflare R2 credentials (`CLOUDFLARE_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PRIVATE_INSPECTION_BUCKET`).
   - Set Resend (`RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `WAREHOUSE_NOTIFY_EMAIL`).
   - Set Oceanpayment (`OCEANPAYMENT_ENV=sandbox` initially; leave `OCEANPAYMENT_API_URL` unset so sandbox/production URLs stay guarded).
   - Set `US_SALES_TAX_NEXUS_STATES` only for US states where you have registered sales tax nexus.
6. **Run Initial Schema & Seed** (one-time via Railway CLI or shell):
   ```sh
   DB_SYNCHRONIZE=true pnpm run seed
   ```
   This initializes:
   - **US Channel (`USD`, `pricesIncludeTax: false`)** — Pre-tax prices; sales tax estimated by ZIP/state.
   - **UK Channel (`GBP`, `pricesIncludeTax: true`)** — 20% UK VAT included in displayed prices.
   - **EU Channel (`EUR`, `pricesIncludeTax: true`)** — Local VAT included across all 27 EU member states.
   - All **12 vintage hoodie & trouser bales** with separated base prices (freight excluded to prevent double-charging).
7. **Connect the Cloudflare Workers Storefront**:
   - Set `VENDURE_SHOP_API_URL=https://api.realismthriftglobal.com/shop-api` on your Cloudflare Workers storefront when ready to switch from local D1 to Vendure.

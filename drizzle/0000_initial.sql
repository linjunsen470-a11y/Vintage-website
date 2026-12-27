-- Realism Thrift Global — Initial Cloudflare D1 (SQLite) Schema
-- Apply locally:  wrangler d1 execute realism-thrift-db --local --file=./drizzle/0000_initial.sql
-- Apply remotely: wrangler d1 execute realism-thrift-db --remote --file=./drizzle/0000_initial.sql

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  sku_code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  category TEXT NOT NULL,
  tier TEXT NOT NULL,
  weight_kg REAL NOT NULL,
  piece_count_min INTEGER NOT NULL,
  piece_count_max INTEGER NOT NULL,
  grade TEXT NOT NULL,
  ex_factory_usd REAL NOT NULL,
  air_ddp_usd REAL NOT NULL,
  sea_ddp_usd REAL NOT NULL,
  stock_count INTEGER NOT NULL DEFAULT 0,
  era_range TEXT NOT NULL,
  fabric_spec TEXT NOT NULL,
  hero_image TEXT NOT NULL,
  metadata_json TEXT NOT NULL,
  featured INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_products_category_tier
  ON products (category, tier);

CREATE INDEX IF NOT EXISTS idx_products_active_featured
  ON products (active, featured);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY NOT NULL,
  order_number TEXT NOT NULL UNIQUE,
  product_id TEXT NOT NULL,
  product_slug TEXT NOT NULL,
  product_title TEXT NOT NULL,
  sku_code TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  weight_kg REAL NOT NULL,
  shipping_method TEXT NOT NULL,
  destination_region TEXT NOT NULL,
  total_usd REAL NOT NULL,
  buyer_name TEXT NOT NULL,
  buyer_email TEXT NOT NULL,
  buyer_whatsapp TEXT NOT NULL,
  company_name TEXT,
  shipping_address TEXT NOT NULL,
  notes TEXT,
  payment_provider TEXT NOT NULL,
  payment_reference TEXT,
  status TEXT NOT NULL DEFAULT 'pending_payment',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_orders_status_created
  ON orders (status, created_at);

CREATE INDEX IF NOT EXISTS idx_orders_buyer_email
  ON orders (buyer_email);

CREATE TABLE IF NOT EXISTS video_approvals (
  id TEXT PRIMARY KEY NOT NULL,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  r2_object_key TEXT,
  video_poster_url TEXT NOT NULL,
  video_notes TEXT,
  lot_scale_weight_kg REAL,
  piece_count_verified INTEGER,
  approved_at TEXT,
  approved_ip TEXT,
  approved_user_agent TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_video_approvals_order_id
  ON video_approvals (order_id);

CREATE TABLE IF NOT EXISTS bulk_inquiries (
  id TEXT PRIMARY KEY NOT NULL,
  contact_name TEXT NOT NULL,
  email TEXT NOT NULL,
  whatsapp TEXT NOT NULL,
  business_name TEXT NOT NULL,
  destination_country TEXT NOT NULL,
  target_weight_kg REAL NOT NULL,
  category_focus TEXT NOT NULL,
  shipping_preference TEXT NOT NULL,
  prior_trial_order_number TEXT,
  estimated_credit_usd REAL NOT NULL DEFAULT 0,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_bulk_inquiries_status_created
  ON bulk_inquiries (status, created_at);

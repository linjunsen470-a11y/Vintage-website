import {
  index,
  integer,
  real,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

export const products = sqliteTable(
  "products",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    skuCode: text("sku_code").notNull().unique(),
    title: text("title").notNull(),
    subtitle: text("subtitle").notNull(),
    category: text("category").notNull(), // "hoodies" | "trousers" | "mixed"
    tier: text("tier").notNull(), // "trial" | "style" | "standard"
    weightKg: real("weight_kg").notNull(),
    pieceCountMin: integer("piece_count_min").notNull(),
    pieceCountMax: integer("piece_count_max").notNull(),
    grade: text("grade").notNull(),
    exFactoryUsd: real("ex_factory_usd").notNull(),
    airDdpUsd: real("air_ddp_usd").notNull(),
    seaDdpUsd: real("sea_ddp_usd").notNull(),
    stockCount: integer("stock_count").notNull().default(0),
    eraRange: text("era_range").notNull(),
    fabricSpec: text("fabric_spec").notNull(),
    heroImage: text("hero_image").notNull(),
    metadataJson: text("metadata_json").notNull(),
    featured: integer("featured", { mode: "boolean" }).notNull().default(false),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("idx_products_category_tier").on(table.category, table.tier),
    index("idx_products_active_featured").on(table.active, table.featured),
  ]
);

export const orders = sqliteTable(
  "orders",
  {
    id: text("id").primaryKey(),
    orderNumber: text("order_number").notNull().unique(),
    productId: text("product_id").notNull(),
    productSlug: text("product_slug").notNull(),
    productTitle: text("product_title").notNull(),
    skuCode: text("sku_code").notNull(),
    quantity: integer("quantity").notNull(),
    weightKg: real("weight_kg").notNull(),
    shippingMethod: text("shipping_method").notNull(), // "air_ddp" | "sea_truck_ddp"
    destinationRegion: text("destination_region").notNull(), // "US" | "EU" | "UK"
    totalUsd: real("total_usd").notNull(),
    buyerName: text("buyer_name").notNull(),
    buyerEmail: text("buyer_email").notNull(),
    buyerWhatsapp: text("buyer_whatsapp").notNull(),
    companyName: text("company_name"),
    shippingAddress: text("shipping_address").notNull(),
    notes: text("notes"),
    paymentProvider: text("payment_provider").notNull(), // "mock" | "oceanpayment"
    paymentReference: text("payment_reference"),
    status: text("status").notNull().default("pending_payment"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("idx_orders_status_created").on(table.status, table.createdAt),
    index("idx_orders_buyer_email").on(table.buyerEmail),
  ]
);

export const videoApprovals = sqliteTable(
  "video_approvals",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    r2ObjectKey: text("r2_object_key"),
    videoPosterUrl: text("video_poster_url").notNull(),
    videoNotes: text("video_notes"),
    lotScaleWeightKg: real("lot_scale_weight_kg"),
    pieceCountVerified: integer("piece_count_verified"),
    approvedAt: text("approved_at"),
    approvedIp: text("approved_ip"),
    approvedUserAgent: text("approved_user_agent"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("idx_video_approvals_order_id").on(table.orderId)]
);

export const bulkInquiries = sqliteTable(
  "bulk_inquiries",
  {
    id: text("id").primaryKey(),
    contactName: text("contact_name").notNull(),
    email: text("email").notNull(),
    whatsapp: text("whatsapp").notNull(),
    businessName: text("business_name").notNull(),
    destinationCountry: text("destination_country").notNull(),
    targetWeightKg: real("target_weight_kg").notNull(),
    categoryFocus: text("category_focus").notNull(), // "hoodies" | "trousers" | "mixed"
    shippingPreference: text("shipping_preference").notNull(), // "air_ddp" | "sea_truck_ddp" | "both"
    priorTrialOrderNumber: text("prior_trial_order_number"),
    estimatedCreditUsd: real("estimated_credit_usd").notNull().default(0),
    notes: text("notes"),
    status: text("status").notNull().default("new"), // "new" | "contacted" | "quoted" | "won" | "archived"
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("idx_bulk_inquiries_status_created").on(table.status, table.createdAt),
  ]
);

export type ProductRow = typeof products.$inferSelect;
export type NewProductRow = typeof products.$inferInsert;
export type OrderRow = typeof orders.$inferSelect;
export type NewOrderRow = typeof orders.$inferInsert;
export type VideoApprovalRow = typeof videoApprovals.$inferSelect;
export type NewVideoApprovalRow = typeof videoApprovals.$inferInsert;
export type BulkInquiryRow = typeof bulkInquiries.$inferSelect;
export type NewBulkInquiryRow = typeof bulkInquiries.$inferInsert;

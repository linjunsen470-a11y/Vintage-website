import { getCloudflareContext } from "@opennextjs/cloudflare";
import { desc, eq } from "drizzle-orm";
import {
  drizzle,
  type AnyD1Database,
  type DrizzleD1Database,
} from "drizzle-orm/d1";
import type {
  ApprovalPortalPayload,
  OrderStatus,
} from "@/lib/api-types";
import {
  INITIAL_BALE_CATALOG,
  type BaleCategory,
  type BaleProduct,
  type BaleTier,
  type DestinationRegion,
  type GradeBreakdown,
  type ShippingMethod,
  type SizeDistributionBucket,
} from "@/lib/catalog";
import type { R2BucketBinding } from "@/lib/r2";
import * as schema from "./schema";

interface AppCloudflareBindings {
  DB?: AnyD1Database;
  MEDIA?: R2BucketBinding;
  NEXT_PUBLIC_SITE_URL?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  ADMIN_NOTIFY_EMAIL?: string;
  CLOUDFLARE_ACCOUNT_ID?: string;
  R2_BUCKET_NAME?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  PAYMENT_PROVIDER?: string;
  OCEANPAYMENT_ACCOUNT?: string;
  OCEANPAYMENT_TERMINAL?: string;
  OCEANPAYMENT_SECURE_CODE?: string;
  OCEANPAYMENT_API_URL?: string;
  CF_ACCESS_TEAM_DOMAIN?: string;
  CF_ACCESS_AUD?: string;
}

export type StorageMode = "d1" | "fallback";

export type BulkInquiryStatus =
  | "new"
  | "contacted"
  | "quoted"
  | "won"
  | "archived";

export interface RuntimeEnv {
  DB?: AnyD1Database;
  MEDIA?: R2BucketBinding;
  NEXT_PUBLIC_SITE_URL: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL: string;
  ADMIN_NOTIFY_EMAIL: string;
  CLOUDFLARE_ACCOUNT_ID?: string;
  R2_BUCKET_NAME: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  PAYMENT_PROVIDER: "mock" | "oceanpayment";
  OCEANPAYMENT_ACCOUNT?: string;
  OCEANPAYMENT_TERMINAL?: string;
  OCEANPAYMENT_SECURE_CODE?: string;
  OCEANPAYMENT_API_URL: string;
  CF_ACCESS_TEAM_DOMAIN?: string;
  CF_ACCESS_AUD?: string;
}

export interface ProductMetadata {
  galleryImages: string[];
  unboxingClipId: string;
  unboxingDuration: string;
  unboxingSummary: string;
  sizeDistribution: SizeDistributionBucket[];
  gradeBreakdown: GradeBreakdown;
  highlights: string[];
  inspectionNotes: string;
}

export interface OrderWithApproval {
  id: string;
  orderNumber: string;
  productId: string;
  productSlug: string;
  productTitle: string;
  skuCode: string;
  quantity: number;
  weightKg: number;
  shippingMethod: ShippingMethod;
  destinationRegion: DestinationRegion;
  totalUsd: number;
  buyerName: string;
  buyerEmail: string;
  buyerWhatsapp: string;
  companyName: string | null;
  shippingAddress: string;
  notes: string | null;
  paymentProvider: "mock" | "oceanpayment";
  paymentReference: string | null;
  status: OrderStatus;
  createdAt: string;
  updatedAt: string;
  approval: {
    id: string;
    token: string;
    r2ObjectKey: string | null;
    videoPosterUrl: string;
    videoNotes: string | null;
    lotScaleWeightKg: number | null;
    pieceCountVerified: number | null;
    approvedAt: string | null;
    approvedIp: string | null;
    approvedUserAgent: string | null;
    createdAt: string;
  } | null;
}

export interface BulkInquiryRecord {
  id: string;
  contactName: string;
  email: string;
  whatsapp: string;
  businessName: string;
  destinationCountry: string;
  targetWeightKg: number;
  categoryFocus: "hoodies" | "trousers" | "mixed";
  shippingPreference: ShippingMethod | "both";
  priorTrialOrderNumber: string | null;
  estimatedCreditUsd: number;
  notes: string | null;
  status: BulkInquiryStatus;
  createdAt: string;
}

export interface IntegrationStatus {
  storageMode: StorageMode;
  d1Bound: boolean;
  r2Bound: boolean;
  r2PresignConfigured: boolean;
  resendConfigured: boolean;
  paymentProvider: "mock" | "oceanpayment";
  oceanpaymentConfigured: boolean;
  cfAccessConfigured: boolean;
}

function readStringVar(
  cfEnv: AppCloudflareBindings | undefined,
  key: Exclude<keyof AppCloudflareBindings, "DB" | "MEDIA">
): string | undefined {
  const fromCf = cfEnv?.[key];
  if (typeof fromCf === "string" && fromCf.trim().length > 0) {
    return fromCf.trim();
  }
  const fromProcess = process.env[key];
  if (typeof fromProcess === "string" && fromProcess.trim().length > 0) {
    return fromProcess.trim();
  }
  return undefined;
}

export async function getCfEnv(): Promise<RuntimeEnv> {
  let cfEnv: AppCloudflareBindings | undefined;
  try {
    const context = await getCloudflareContext({ async: true });
    cfEnv = context?.env as AppCloudflareBindings | undefined;
  } catch {
    cfEnv = undefined;
  }

  const providerRaw = readStringVar(cfEnv, "PAYMENT_PROVIDER");
  const paymentProvider: "mock" | "oceanpayment" =
    providerRaw === "oceanpayment" ? "oceanpayment" : "mock";

  return {
    DB: cfEnv?.DB,
    MEDIA: cfEnv?.MEDIA,
    NEXT_PUBLIC_SITE_URL:
      readStringVar(cfEnv, "NEXT_PUBLIC_SITE_URL") ??
      "https://realismthriftglobal.com",
    RESEND_API_KEY: readStringVar(cfEnv, "RESEND_API_KEY"),
    RESEND_FROM_EMAIL:
      readStringVar(cfEnv, "RESEND_FROM_EMAIL") ??
      "Realism Thrift Global <dispatch@realismthriftglobal.com>",
    ADMIN_NOTIFY_EMAIL:
      readStringVar(cfEnv, "ADMIN_NOTIFY_EMAIL") ??
      "ops@realismthriftglobal.com",
    CLOUDFLARE_ACCOUNT_ID: readStringVar(cfEnv, "CLOUDFLARE_ACCOUNT_ID"),
    R2_BUCKET_NAME:
      readStringVar(cfEnv, "R2_BUCKET_NAME") ?? "realism-thrift-media",
    R2_ACCESS_KEY_ID: readStringVar(cfEnv, "R2_ACCESS_KEY_ID"),
    R2_SECRET_ACCESS_KEY: readStringVar(cfEnv, "R2_SECRET_ACCESS_KEY"),
    PAYMENT_PROVIDER: paymentProvider,
    OCEANPAYMENT_ACCOUNT: readStringVar(cfEnv, "OCEANPAYMENT_ACCOUNT"),
    OCEANPAYMENT_TERMINAL: readStringVar(cfEnv, "OCEANPAYMENT_TERMINAL"),
    OCEANPAYMENT_SECURE_CODE: readStringVar(cfEnv, "OCEANPAYMENT_SECURE_CODE"),
    OCEANPAYMENT_API_URL:
      readStringVar(cfEnv, "OCEANPAYMENT_API_URL") ??
      "https://secure.oceanpayment.com/gateway/service/pay",
    CF_ACCESS_TEAM_DOMAIN: readStringVar(cfEnv, "CF_ACCESS_TEAM_DOMAIN"),
    CF_ACCESS_AUD: readStringVar(cfEnv, "CF_ACCESS_AUD"),
  };
}

export async function getDb(): Promise<{
  db: DrizzleD1Database<typeof schema> | null;
  mode: StorageMode;
  env: RuntimeEnv;
}> {
  const env = await getCfEnv();
  if (env.DB) {
    return {
      db: drizzle(env.DB, { schema }),
      mode: "d1",
      env,
    };
  }
  return {
    db: null,
    mode: "fallback",
    env,
  };
}

export async function getIntegrationStatus(): Promise<IntegrationStatus> {
  const env = await getCfEnv();
  let d1Healthy = false;
  if (env.DB) {
    try {
      const db = drizzle(env.DB, { schema });
      await db.select({ id: schema.products.id }).from(schema.products).limit(1);
      d1Healthy = true;
    } catch {
      d1Healthy = false;
    }
  }

  return {
    storageMode: d1Healthy ? "d1" : "fallback",
    d1Bound: Boolean(env.DB),
    r2Bound: Boolean(env.MEDIA),
    r2PresignConfigured: Boolean(
      env.CLOUDFLARE_ACCOUNT_ID &&
        env.R2_ACCESS_KEY_ID &&
        env.R2_SECRET_ACCESS_KEY
    ),
    resendConfigured: Boolean(env.RESEND_API_KEY),
    paymentProvider: env.PAYMENT_PROVIDER,
    oceanpaymentConfigured: Boolean(
      env.OCEANPAYMENT_ACCOUNT &&
        env.OCEANPAYMENT_TERMINAL &&
        env.OCEANPAYMENT_SECURE_CODE
    ),
    cfAccessConfigured: Boolean(env.CF_ACCESS_TEAM_DOMAIN),
  };
}

interface FallbackStore {
  products: Map<string, BaleProduct & { active: boolean; updatedAt: string }>;
  orders: Map<string, OrderWithApproval>;
  approvalTokenToOrderId: Map<string, string>;
  inquiries: Map<string, BulkInquiryRecord>;
}

const FALLBACK_STORE_SYMBOL = Symbol.for("realism_thrift_fallback_store_v1");

function createInitialFallbackStore(): FallbackStore {
  const now = "2026-12-26T00:00:00.000Z";
  const productsMap = new Map<
    string,
    BaleProduct & { active: boolean; updatedAt: string }
  >();
  for (const item of INITIAL_BALE_CATALOG) {
    productsMap.set(item.slug, {
      ...item,
      galleryImages: [...item.galleryImages],
      sizeDistribution: item.sizeDistribution.map((s) => ({ ...s })),
      gradeBreakdown: { ...item.gradeBreakdown },
      highlights: [...item.highlights],
      active: true,
      updatedAt: now,
    });
  }

  const demoOrder: OrderWithApproval = {
    id: "ord-demo-260408",
    orderNumber: "RTG-2026-0408",
    productId: "bale-hd-18a",
    productSlug: "heavyweight-90s-hoodies-trial-18kg",
    productTitle: "90s Heavyweight Pullover Hoodies",
    skuCode: "RTG-HD-18A",
    quantity: 1,
    weightKg: 18,
    shippingMethod: "air_ddp",
    destinationRegion: "US",
    totalUsd: 398,
    buyerName: "Maya Lin-Reyes",
    buyerEmail: "buyer@mercerarchive.example",
    buyerWhatsapp: "+1 917 555 0148",
    companyName: "Mercer Archive Vintage LLC",
    shippingAddress: "214 Wythe Ave, Unit 3B, Brooklyn, NY 11249, USA",
    notes: "Prefer earth tones, moss green, and washed charcoal L/XL bias.",
    paymentProvider: "mock",
    paymentReference: "MOCK-TXN-260408",
    status: "video_ready",
    createdAt: "2026-12-24T14:20:00.000Z",
    updatedAt: "2026-12-25T09:15:00.000Z",
    approval: {
      id: "appr-demo-260408",
      token: "demo-lot-260408",
      r2ObjectKey: null,
      videoPosterUrl: "/images/inspection-video-still.jpg",
      videoNotes:
        "Bench #4 floor scale confirmed 18.2 kg gross. 30 heavyweight pullover hoodies counted: 28 clean Grade A, 2 subtle cuff sun-fade. Flat pit-to-pit verified across 5 random pulls (23.5 in to 26.5 in).",
      lotScaleWeightKg: 18.2,
      pieceCountVerified: 30,
      approvedAt: null,
      approvedIp: null,
      approvedUserAgent: null,
      createdAt: "2026-12-25T09:15:00.000Z",
    },
  };

  const ordersMap = new Map<string, OrderWithApproval>([
    [demoOrder.id, demoOrder],
  ]);
  const tokenMap = new Map<string, string>([
    ["demo-lot-260408", demoOrder.id],
  ]);

  const demoInquiry: BulkInquiryRecord = {
    id: "inq-demo-260401",
    contactName: "Jonas Richter",
    email: "jonas@kreuzbergvintage.example",
    whatsapp: "+49 176 5550 1842",
    businessName: "Kreuzberg Textile Archive GmbH",
    destinationCountry: "Germany (EU)",
    targetWeightKg: 350,
    categoryFocus: "mixed",
    shippingPreference: "sea_truck_ddp",
    priorTrialOrderNumber: "RTG-2026-0408",
    estimatedCreditUsd: 350,
    notes:
      "Looking for 200 kg 90s boxy hoodies + 150 kg wide-leg indigo denim & duck canvas trousers for spring drop.",
    status: "new",
    createdAt: "2026-12-25T16:40:00.000Z",
  };

  const inquiriesMap = new Map<string, BulkInquiryRecord>([
    [demoInquiry.id, demoInquiry],
  ]);

  return {
    products: productsMap,
    orders: ordersMap,
    approvalTokenToOrderId: tokenMap,
    inquiries: inquiriesMap,
  };
}

function getFallbackStore(): FallbackStore {
  const g = globalThis as Record<symbol, FallbackStore | undefined>;
  if (!g[FALLBACK_STORE_SYMBOL]) {
    g[FALLBACK_STORE_SYMBOL] = createInitialFallbackStore();
  }
  return g[FALLBACK_STORE_SYMBOL];
}

function isValidGrade(
  grade: string
): grade is BaleProduct["grade"] {
  return (
    grade === "Grade A" ||
    grade === "Cream / Grade A" ||
    grade === "Grade A/B"
  );
}

function mapProductRowToBaleProduct(row: schema.ProductRow): BaleProduct {
  let meta: Partial<ProductMetadata> = {};
  try {
    meta = JSON.parse(row.metadataJson) as Partial<ProductMetadata>;
  } catch {
    meta = {};
  }

  const catalogFallback = INITIAL_BALE_CATALOG.find(
    (p) => p.slug === row.slug || p.id === row.id
  );

  return {
    id: row.id,
    slug: row.slug,
    skuCode: row.skuCode,
    title: row.title,
    subtitle: row.subtitle,
    category: (row.category as BaleCategory) ?? "hoodies",
    tier: (row.tier as BaleTier) ?? "trial",
    weightKg: row.weightKg,
    pieceCountMin: row.pieceCountMin,
    pieceCountMax: row.pieceCountMax,
    grade: isValidGrade(row.grade) ? row.grade : "Grade A",
    exFactoryUsd: row.exFactoryUsd,
    airDdpUsd: row.airDdpUsd,
    seaDdpUsd: row.seaDdpUsd,
    stockCount: row.stockCount,
    eraRange: row.eraRange,
    fabricSpec: row.fabricSpec,
    heroImage: row.heroImage,
    galleryImages:
      meta.galleryImages ?? catalogFallback?.galleryImages ?? [row.heroImage],
    unboxingClipId:
      meta.unboxingClipId ?? catalogFallback?.unboxingClipId ?? "clip-lot-408",
    unboxingDuration:
      meta.unboxingDuration ?? catalogFallback?.unboxingDuration ?? "02:15",
    unboxingSummary:
      meta.unboxingSummary ??
      catalogFallback?.unboxingSummary ??
      "Full pre-shipment bench pull recorded on camera.",
    sizeDistribution:
      meta.sizeDistribution ?? catalogFallback?.sizeDistribution ?? [],
    gradeBreakdown: meta.gradeBreakdown ??
      catalogFallback?.gradeBreakdown ?? {
        gradeACleanPct: 85,
        vintageFadePatinaPct: 12,
        minorWearRepairablePct: 3,
      },
    highlights: meta.highlights ?? catalogFallback?.highlights ?? [],
    inspectionNotes:
      meta.inspectionNotes ??
      catalogFallback?.inspectionNotes ??
      "Every garment flat-measured and checked prior to compression.",
    featured: Boolean(row.featured),
  };
}

function mapOrderRowsToComposite(
  orderRow: schema.OrderRow,
  approvalRow: schema.VideoApprovalRow | null
): OrderWithApproval {
  return {
    id: orderRow.id,
    orderNumber: orderRow.orderNumber,
    productId: orderRow.productId,
    productSlug: orderRow.productSlug,
    productTitle: orderRow.productTitle,
    skuCode: orderRow.skuCode,
    quantity: orderRow.quantity,
    weightKg: orderRow.weightKg,
    shippingMethod:
      orderRow.shippingMethod === "sea_truck_ddp" ? "sea_truck_ddp" : "air_ddp",
    destinationRegion:
      orderRow.destinationRegion === "EU" || orderRow.destinationRegion === "UK"
        ? orderRow.destinationRegion
        : "US",
    totalUsd: orderRow.totalUsd,
    buyerName: orderRow.buyerName,
    buyerEmail: orderRow.buyerEmail,
    buyerWhatsapp: orderRow.buyerWhatsapp,
    companyName: orderRow.companyName,
    shippingAddress: orderRow.shippingAddress,
    notes: orderRow.notes,
    paymentProvider:
      orderRow.paymentProvider === "oceanpayment" ? "oceanpayment" : "mock",
    paymentReference: orderRow.paymentReference,
    status: orderRow.status as OrderStatus,
    createdAt: orderRow.createdAt,
    updatedAt: orderRow.updatedAt,
    approval: approvalRow
      ? {
          id: approvalRow.id,
          token: approvalRow.token,
          r2ObjectKey: approvalRow.r2ObjectKey,
          videoPosterUrl: approvalRow.videoPosterUrl,
          videoNotes: approvalRow.videoNotes,
          lotScaleWeightKg: approvalRow.lotScaleWeightKg,
          pieceCountVerified: approvalRow.pieceCountVerified,
          approvedAt: approvalRow.approvedAt,
          approvedIp: approvalRow.approvedIp,
          approvedUserAgent: approvalRow.approvedUserAgent,
          createdAt: approvalRow.createdAt,
        }
      : null,
  };
}

function buildApprovalPayload(order: OrderWithApproval): ApprovalPortalPayload | null {
  if (!order.approval) return null;
  return {
    token: order.approval.token,
    orderNumber: order.orderNumber,
    orderStatus: order.status,
    productTitle: order.productTitle,
    skuCode: order.skuCode,
    weightKg: order.weightKg,
    quantity: order.quantity,
    shippingMethod: order.shippingMethod,
    destinationRegion: order.destinationRegion,
    totalUsd: order.totalUsd,
    buyerName: order.buyerName,
    buyerWhatsapp: order.buyerWhatsapp,
    videoUrl: order.approval.r2ObjectKey
      ? `/api/media/inspection/${encodeURIComponent(order.approval.token)}`
      : null,
    videoPosterUrl: order.approval.videoPosterUrl,
    videoNotes: order.approval.videoNotes,
    lotScaleWeightKg: order.approval.lotScaleWeightKg,
    pieceCountVerified: order.approval.pieceCountVerified,
    approvedAt: order.approval.approvedAt,
    approvedIp: order.approval.approvedIp,
    approvedUserAgent: order.approval.approvedUserAgent,
    createdAt: order.approval.createdAt,
  };
}

export async function listProducts(options?: {
  category?: string;
  tier?: string;
  includeInactive?: boolean;
}): Promise<{ items: BaleProduct[]; storageMode: StorageMode }> {
  const { db, mode } = await getDb();

  if (db && mode === "d1") {
    try {
      const rows = await db.select().from(schema.products);
      if (rows.length > 0) {
        let mapped = rows
          .filter((r) => options?.includeInactive || r.active)
          .map(mapProductRowToBaleProduct);

        if (options?.category && options.category !== "all") {
          mapped = mapped.filter((p) => p.category === options.category);
        }
        if (options?.tier && options.tier !== "all") {
          mapped = mapped.filter((p) => p.tier === options.tier);
        }
        return { items: mapped, storageMode: "d1" };
      }
    } catch {
      // Fall back cleanly if D1 schema is not yet migrated in local preview
    }
  }

  const store = getFallbackStore();
  let items = Array.from(store.products.values())
    .filter((p) => options?.includeInactive || p.active)
    .map((entry) => {
      const { active: _active, updatedAt: _updatedAt, ...bale } = entry;
      void _active;
      void _updatedAt;
      return bale;
    });

  if (options?.category && options.category !== "all") {
    items = items.filter((p) => p.category === options.category);
  }
  if (options?.tier && options.tier !== "all") {
    items = items.filter((p) => p.tier === options.tier);
  }

  return { items, storageMode: "fallback" };
}

export async function getProductBySlug(
  slug: string
): Promise<{ item: BaleProduct | null; storageMode: StorageMode }> {
  const { db, mode } = await getDb();

  if (db && mode === "d1") {
    try {
      const rows = await db
        .select()
        .from(schema.products)
        .where(eq(schema.products.slug, slug))
        .limit(1);

      if (rows.length > 0) {
        return {
          item: mapProductRowToBaleProduct(rows[0]),
          storageMode: "d1",
        };
      }
      // If D1 has products seeded, trust not found; otherwise allow fallback seed
      const anyRow = await db
        .select({ id: schema.products.id })
        .from(schema.products)
        .limit(1);
      if (anyRow.length > 0) {
        return { item: null, storageMode: "d1" };
      }
    } catch {
      // Fall back to runtime store
    }
  }

  const store = getFallbackStore();
  const found = store.products.get(slug);
  if (!found) {
    return { item: null, storageMode: "fallback" };
  }
  const { active: _active, updatedAt: _updatedAt, ...bale } = found;
  void _active;
  void _updatedAt;
  return { item: bale, storageMode: "fallback" };
}

export interface UpsertProductInput {
  id?: string;
  slug: string;
  skuCode?: string;
  title?: string;
  subtitle?: string;
  category?: BaleCategory;
  tier?: BaleTier;
  weightKg?: number;
  pieceCountMin?: number;
  pieceCountMax?: number;
  grade?: BaleProduct["grade"];
  exFactoryUsd?: number;
  airDdpUsd?: number;
  seaDdpUsd?: number;
  stockCount?: number;
  eraRange?: string;
  fabricSpec?: string;
  heroImage?: string;
  featured?: boolean;
  active?: boolean;
}

export async function upsertProduct(
  input: UpsertProductInput
): Promise<{ item: BaleProduct; storageMode: StorageMode }> {
  const now = new Date().toISOString();
  const { item: existing } = await getProductBySlug(input.slug);
  const catalogTemplate =
    existing ??
    INITIAL_BALE_CATALOG.find((p) => p.slug === input.slug) ??
    INITIAL_BALE_CATALOG[0];

  const merged: BaleProduct = {
    id: input.id ?? existing?.id ?? `bale-${crypto.randomUUID().slice(0, 8)}`,
    slug: input.slug,
    skuCode: input.skuCode ?? existing?.skuCode ?? `RTG-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
    title: input.title ?? existing?.title ?? "Custom Vintage Bale",
    subtitle: input.subtitle ?? existing?.subtitle ?? "Curated Guangzhou sorting floor lot",
    category: input.category ?? existing?.category ?? "hoodies",
    tier: input.tier ?? existing?.tier ?? "trial",
    weightKg: input.weightKg ?? existing?.weightKg ?? 18,
    pieceCountMin: input.pieceCountMin ?? existing?.pieceCountMin ?? 25,
    pieceCountMax: input.pieceCountMax ?? existing?.pieceCountMax ?? 30,
    grade: input.grade ?? existing?.grade ?? "Grade A",
    exFactoryUsd: input.exFactoryUsd ?? existing?.exFactoryUsd ?? 240,
    airDdpUsd: input.airDdpUsd ?? existing?.airDdpUsd ?? 410,
    seaDdpUsd: input.seaDdpUsd ?? existing?.seaDdpUsd ?? 290,
    stockCount: input.stockCount ?? existing?.stockCount ?? 0,
    eraRange: input.eraRange ?? existing?.eraRange ?? "1992–2005",
    fabricSpec: input.fabricSpec ?? existing?.fabricSpec ?? "Heavyweight cotton",
    heroImage: input.heroImage ?? existing?.heroImage ?? catalogTemplate.heroImage,
    galleryImages: existing?.galleryImages ?? catalogTemplate.galleryImages,
    unboxingClipId: existing?.unboxingClipId ?? catalogTemplate.unboxingClipId,
    unboxingDuration: existing?.unboxingDuration ?? catalogTemplate.unboxingDuration,
    unboxingSummary: existing?.unboxingSummary ?? catalogTemplate.unboxingSummary,
    sizeDistribution: existing?.sizeDistribution ?? catalogTemplate.sizeDistribution,
    gradeBreakdown: existing?.gradeBreakdown ?? catalogTemplate.gradeBreakdown,
    highlights: existing?.highlights ?? catalogTemplate.highlights,
    inspectionNotes: existing?.inspectionNotes ?? catalogTemplate.inspectionNotes,
    featured: input.featured ?? existing?.featured ?? false,
  };

  const activeFlag = input.active ?? true;
  const metadataJson = JSON.stringify({
    galleryImages: merged.galleryImages,
    unboxingClipId: merged.unboxingClipId,
    unboxingDuration: merged.unboxingDuration,
    unboxingSummary: merged.unboxingSummary,
    sizeDistribution: merged.sizeDistribution,
    gradeBreakdown: merged.gradeBreakdown,
    highlights: merged.highlights,
    inspectionNotes: merged.inspectionNotes,
  } satisfies ProductMetadata);

  const { db, mode } = await getDb();
  if (db && mode === "d1") {
    try {
      const existingRows = await db
        .select({ id: schema.products.id })
        .from(schema.products)
        .where(eq(schema.products.slug, merged.slug))
        .limit(1);

      if (existingRows.length > 0) {
        await db
          .update(schema.products)
          .set({
            skuCode: merged.skuCode,
            title: merged.title,
            subtitle: merged.subtitle,
            category: merged.category,
            tier: merged.tier,
            weightKg: merged.weightKg,
            pieceCountMin: merged.pieceCountMin,
            pieceCountMax: merged.pieceCountMax,
            grade: merged.grade,
            exFactoryUsd: merged.exFactoryUsd,
            airDdpUsd: merged.airDdpUsd,
            seaDdpUsd: merged.seaDdpUsd,
            stockCount: merged.stockCount,
            eraRange: merged.eraRange,
            fabricSpec: merged.fabricSpec,
            heroImage: merged.heroImage,
            metadataJson,
            featured: merged.featured,
            active: activeFlag,
            updatedAt: now,
          })
          .where(eq(schema.products.slug, merged.slug));
      } else {
        await db.insert(schema.products).values({
          id: merged.id,
          slug: merged.slug,
          skuCode: merged.skuCode,
          title: merged.title,
          subtitle: merged.subtitle,
          category: merged.category,
          tier: merged.tier,
          weightKg: merged.weightKg,
          pieceCountMin: merged.pieceCountMin,
          pieceCountMax: merged.pieceCountMax,
          grade: merged.grade,
          exFactoryUsd: merged.exFactoryUsd,
          airDdpUsd: merged.airDdpUsd,
          seaDdpUsd: merged.seaDdpUsd,
          stockCount: merged.stockCount,
          eraRange: merged.eraRange,
          fabricSpec: merged.fabricSpec,
          heroImage: merged.heroImage,
          metadataJson,
          featured: merged.featured,
          active: activeFlag,
          updatedAt: now,
        });
      }
      return { item: merged, storageMode: "d1" };
    } catch {
      // Fall back to runtime store
    }
  }

  const store = getFallbackStore();
  store.products.set(merged.slug, {
    ...merged,
    active: activeFlag,
    updatedAt: now,
  });
  return { item: merged, storageMode: "fallback" };
}

export interface CreateOrderInput {
  product: BaleProduct;
  quantity: number;
  weightKg: number;
  shippingMethod: ShippingMethod;
  destinationRegion: DestinationRegion;
  totalUsd: number;
  buyerName: string;
  buyerEmail: string;
  buyerWhatsapp: string;
  companyName?: string;
  shippingAddress: string;
  notes?: string;
  paymentProvider: "mock" | "oceanpayment";
  paymentReference?: string;
  status?: OrderStatus;
}

function generateOrderNumber(): string {
  const now = new Date();
  const yr = String(now.getUTCFullYear()).slice(-2);
  const mo = String(now.getUTCMonth() + 1).padStart(2, "0");
  const bytes = new Uint8Array(3);
  crypto.getRandomValues(bytes);
  const code = Array.from(bytes, (b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()
    .slice(0, 4);
  return `RTG-${yr}${mo}-${code}`;
}

function generateApprovalToken(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `lot-${hex}`;
}

export async function createOrderWithApproval(
  input: CreateOrderInput
): Promise<{ order: OrderWithApproval; storageMode: StorageMode }> {
  const now = new Date().toISOString();
  const orderId = `ord-${crypto.randomUUID()}`;
  const approvalId = `appr-${crypto.randomUUID()}`;
  const orderNumber = generateOrderNumber();
  const token = generateApprovalToken();
  const status: OrderStatus = input.status ?? "pending_payment";

  const composite: OrderWithApproval = {
    id: orderId,
    orderNumber,
    productId: input.product.id,
    productSlug: input.product.slug,
    productTitle: input.product.title,
    skuCode: input.product.skuCode,
    quantity: input.quantity,
    weightKg: input.weightKg,
    shippingMethod: input.shippingMethod,
    destinationRegion: input.destinationRegion,
    totalUsd: input.totalUsd,
    buyerName: input.buyerName,
    buyerEmail: input.buyerEmail,
    buyerWhatsapp: input.buyerWhatsapp,
    companyName: input.companyName?.trim() || null,
    shippingAddress: input.shippingAddress,
    notes: input.notes?.trim() || null,
    paymentProvider: input.paymentProvider,
    paymentReference: input.paymentReference ?? null,
    status,
    createdAt: now,
    updatedAt: now,
    approval: {
      id: approvalId,
      token,
      r2ObjectKey: null,
      videoPosterUrl: input.product.heroImage || "/images/inspection-video-still.jpg",
      videoNotes: null,
      lotScaleWeightKg: null,
      pieceCountVerified: null,
      approvedAt: null,
      approvedIp: null,
      approvedUserAgent: null,
      createdAt: now,
    },
  };

  const { db, mode } = await getDb();
  if (db && mode === "d1") {
    try {
      await db.insert(schema.orders).values({
        id: composite.id,
        orderNumber: composite.orderNumber,
        productId: composite.productId,
        productSlug: composite.productSlug,
        productTitle: composite.productTitle,
        skuCode: composite.skuCode,
        quantity: composite.quantity,
        weightKg: composite.weightKg,
        shippingMethod: composite.shippingMethod,
        destinationRegion: composite.destinationRegion,
        totalUsd: composite.totalUsd,
        buyerName: composite.buyerName,
        buyerEmail: composite.buyerEmail,
        buyerWhatsapp: composite.buyerWhatsapp,
        companyName: composite.companyName,
        shippingAddress: composite.shippingAddress,
        notes: composite.notes,
        paymentProvider: composite.paymentProvider,
        paymentReference: composite.paymentReference,
        status: composite.status,
        createdAt: composite.createdAt,
        updatedAt: composite.updatedAt,
      });

      await db.insert(schema.videoApprovals).values({
        id: approvalId,
        orderId: composite.id,
        token,
        r2ObjectKey: null,
        videoPosterUrl: composite.approval!.videoPosterUrl,
        videoNotes: null,
        lotScaleWeightKg: null,
        pieceCountVerified: null,
        approvedAt: null,
        approvedIp: null,
        approvedUserAgent: null,
        createdAt: now,
      });

      return { order: composite, storageMode: "d1" };
    } catch {
      // Fall back to runtime store
    }
  }

  const store = getFallbackStore();
  store.orders.set(composite.id, composite);
  store.approvalTokenToOrderId.set(token, composite.id);
  return { order: composite, storageMode: "fallback" };
}

export async function listOrdersWithApprovals(): Promise<{
  items: OrderWithApproval[];
  storageMode: StorageMode;
}> {
  const { db, mode } = await getDb();
  if (db && mode === "d1") {
    try {
      const orderRows = await db
        .select()
        .from(schema.orders)
        .orderBy(desc(schema.orders.createdAt));
      const approvalRows = await db.select().from(schema.videoApprovals);
      const approvalByOrder = new Map<string, schema.VideoApprovalRow>();
      for (const a of approvalRows) {
        approvalByOrder.set(a.orderId, a);
      }

      return {
        items: orderRows.map((o) =>
          mapOrderRowsToComposite(o, approvalByOrder.get(o.id) ?? null)
        ),
        storageMode: "d1",
      };
    } catch {
      // Fall back to runtime store
    }
  }

  const store = getFallbackStore();
  const items = Array.from(store.orders.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
  return { items, storageMode: "fallback" };
}

export async function markOrderPaid(identifier: {
  orderId?: string;
  orderNumber?: string;
  paymentReference?: string;
}): Promise<{ order: OrderWithApproval | null; storageMode: StorageMode }> {
  const now = new Date().toISOString();
  const { db, mode } = await getDb();

  if (db && mode === "d1") {
    try {
      const whereClause = identifier.orderId
        ? eq(schema.orders.id, identifier.orderId)
        : identifier.orderNumber
          ? eq(schema.orders.orderNumber, identifier.orderNumber)
          : null;

      if (!whereClause) {
        return { order: null, storageMode: "d1" };
      }

      const found = await db
        .select()
        .from(schema.orders)
        .where(whereClause)
        .limit(1);

      if (found.length === 0) {
        return { order: null, storageMode: "d1" };
      }

      const target = found[0];
      const nextStatus: OrderStatus =
        target.status === "pending_payment"
          ? "paid_awaiting_video"
          : (target.status as OrderStatus);

      await db
        .update(schema.orders)
        .set({
          status: nextStatus,
          paymentReference:
            identifier.paymentReference ??
            target.paymentReference ??
            `PAID-${Date.now()}`,
          updatedAt: now,
        })
        .where(eq(schema.orders.id, target.id));

      const updatedOrders = await db
        .select()
        .from(schema.orders)
        .where(eq(schema.orders.id, target.id))
        .limit(1);
      const approvals = await db
        .select()
        .from(schema.videoApprovals)
        .where(eq(schema.videoApprovals.orderId, target.id))
        .limit(1);

      return {
        order: updatedOrders[0]
          ? mapOrderRowsToComposite(updatedOrders[0], approvals[0] ?? null)
          : null,
        storageMode: "d1",
      };
    } catch {
      // Fall back
    }
  }

  const store = getFallbackStore();
  let target: OrderWithApproval | undefined;
  if (identifier.orderId) {
    target = store.orders.get(identifier.orderId);
  } else if (identifier.orderNumber) {
    target = Array.from(store.orders.values()).find(
      (o) => o.orderNumber === identifier.orderNumber
    );
  }

  if (!target) {
    return { order: null, storageMode: "fallback" };
  }

  target.status =
    target.status === "pending_payment" ? "paid_awaiting_video" : target.status;
  target.paymentReference =
    identifier.paymentReference ??
    target.paymentReference ??
    `MOCK-PAID-${Date.now()}`;
  target.updatedAt = now;
  store.orders.set(target.id, target);

  return { order: target, storageMode: "fallback" };
}

export async function updateOrderStatus(
  orderId: string,
  status: OrderStatus
): Promise<{ order: OrderWithApproval | null; storageMode: StorageMode }> {
  const now = new Date().toISOString();
  const { db, mode } = await getDb();

  if (db && mode === "d1") {
    try {
      await db
        .update(schema.orders)
        .set({ status, updatedAt: now })
        .where(eq(schema.orders.id, orderId));

      const updated = await db
        .select()
        .from(schema.orders)
        .where(eq(schema.orders.id, orderId))
        .limit(1);
      if (updated.length === 0) return { order: null, storageMode: "d1" };
      const approvals = await db
        .select()
        .from(schema.videoApprovals)
        .where(eq(schema.videoApprovals.orderId, orderId))
        .limit(1);

      return {
        order: mapOrderRowsToComposite(updated[0], approvals[0] ?? null),
        storageMode: "d1",
      };
    } catch {
      // Fall back
    }
  }

  const store = getFallbackStore();
  const target = store.orders.get(orderId);
  if (!target) return { order: null, storageMode: "fallback" };
  target.status = status;
  target.updatedAt = now;
  return { order: target, storageMode: "fallback" };
}

export interface AttachInspectionVideoInput {
  orderId: string;
  r2ObjectKey?: string | null;
  lotScaleWeightKg?: number | null;
  pieceCountVerified?: number | null;
  videoNotes?: string | null;
  videoPosterUrl?: string | null;
}

export async function attachInspectionVideo(
  input: AttachInspectionVideoInput
): Promise<{ order: OrderWithApproval | null; storageMode: StorageMode }> {
  const now = new Date().toISOString();
  const { db, mode } = await getDb();

  if (db && mode === "d1") {
    try {
      const orderRows = await db
        .select()
        .from(schema.orders)
        .where(eq(schema.orders.id, input.orderId))
        .limit(1);
      if (orderRows.length === 0) {
        return { order: null, storageMode: "d1" };
      }
      const existingOrder = orderRows[0];

      const existingApprovals = await db
        .select()
        .from(schema.videoApprovals)
        .where(eq(schema.videoApprovals.orderId, input.orderId))
        .limit(1);

      if (existingApprovals.length > 0) {
        const current = existingApprovals[0];
        await db
          .update(schema.videoApprovals)
          .set({
            r2ObjectKey:
              input.r2ObjectKey !== undefined
                ? input.r2ObjectKey
                : current.r2ObjectKey,
            lotScaleWeightKg:
              input.lotScaleWeightKg !== undefined
                ? input.lotScaleWeightKg
                : current.lotScaleWeightKg,
            pieceCountVerified:
              input.pieceCountVerified !== undefined
                ? input.pieceCountVerified
                : current.pieceCountVerified,
            videoNotes:
              input.videoNotes !== undefined
                ? input.videoNotes
                : current.videoNotes,
            videoPosterUrl:
              input.videoPosterUrl !== undefined && input.videoPosterUrl !== null
                ? input.videoPosterUrl
                : current.videoPosterUrl,
          })
          .where(eq(schema.videoApprovals.id, current.id));
      } else {
        await db.insert(schema.videoApprovals).values({
          id: `appr-${crypto.randomUUID()}`,
          orderId: input.orderId,
          token: generateApprovalToken(),
          r2ObjectKey: input.r2ObjectKey ?? null,
          videoPosterUrl:
            input.videoPosterUrl ?? "/images/inspection-video-still.jpg",
          videoNotes: input.videoNotes ?? null,
          lotScaleWeightKg: input.lotScaleWeightKg ?? null,
          pieceCountVerified: input.pieceCountVerified ?? null,
          approvedAt: null,
          approvedIp: null,
          approvedUserAgent: null,
          createdAt: now,
        });
      }

      const nextStatus: OrderStatus =
        existingOrder.status === "approved_to_ship" ||
        existingOrder.status === "shipped"
          ? (existingOrder.status as OrderStatus)
          : "video_ready";

      await db
        .update(schema.orders)
        .set({ status: nextStatus, updatedAt: now })
        .where(eq(schema.orders.id, input.orderId));

      const [updatedOrder] = await db
        .select()
        .from(schema.orders)
        .where(eq(schema.orders.id, input.orderId))
        .limit(1);
      const [updatedApproval] = await db
        .select()
        .from(schema.videoApprovals)
        .where(eq(schema.videoApprovals.orderId, input.orderId))
        .limit(1);

      return {
        order: updatedOrder
          ? mapOrderRowsToComposite(updatedOrder, updatedApproval ?? null)
          : null,
        storageMode: "d1",
      };
    } catch {
      // Fall back
    }
  }

  const store = getFallbackStore();
  const target = store.orders.get(input.orderId);
  if (!target) {
    return { order: null, storageMode: "fallback" };
  }

  if (!target.approval) {
    const token = generateApprovalToken();
    target.approval = {
      id: `appr-${crypto.randomUUID()}`,
      token,
      r2ObjectKey: input.r2ObjectKey ?? null,
      videoPosterUrl:
        input.videoPosterUrl ?? "/images/inspection-video-still.jpg",
      videoNotes: input.videoNotes ?? null,
      lotScaleWeightKg: input.lotScaleWeightKg ?? null,
      pieceCountVerified: input.pieceCountVerified ?? null,
      approvedAt: null,
      approvedIp: null,
      approvedUserAgent: null,
      createdAt: now,
    };
    store.approvalTokenToOrderId.set(token, target.id);
  } else {
    if (input.r2ObjectKey !== undefined) {
      target.approval.r2ObjectKey = input.r2ObjectKey;
    }
    if (input.lotScaleWeightKg !== undefined) {
      target.approval.lotScaleWeightKg = input.lotScaleWeightKg;
    }
    if (input.pieceCountVerified !== undefined) {
      target.approval.pieceCountVerified = input.pieceCountVerified;
    }
    if (input.videoNotes !== undefined) {
      target.approval.videoNotes = input.videoNotes;
    }
    if (input.videoPosterUrl) {
      target.approval.videoPosterUrl = input.videoPosterUrl;
    }
  }

  if (target.status !== "approved_to_ship" && target.status !== "shipped") {
    target.status = "video_ready";
  }
  target.updatedAt = now;
  store.orders.set(target.id, target);

  return { order: target, storageMode: "fallback" };
}

export async function getApprovalByToken(token: string): Promise<{
  approval: ApprovalPortalPayload | null;
  r2ObjectKey: string | null;
  orderEmail: string | null;
  storageMode: StorageMode;
}> {
  const { db, mode } = await getDb();

  if (db && mode === "d1") {
    try {
      const approvalRows = await db
        .select()
        .from(schema.videoApprovals)
        .where(eq(schema.videoApprovals.token, token))
        .limit(1);

      if (approvalRows.length > 0) {
        const approvalRow = approvalRows[0];
        const orderRows = await db
          .select()
          .from(schema.orders)
          .where(eq(schema.orders.id, approvalRow.orderId))
          .limit(1);

        if (orderRows.length > 0) {
          const composite = mapOrderRowsToComposite(orderRows[0], approvalRow);
          return {
            approval: buildApprovalPayload(composite),
            r2ObjectKey: approvalRow.r2ObjectKey,
            orderEmail: composite.buyerEmail,
            storageMode: "d1",
          };
        }
      }
      // Check if D1 has orders; if not and demo token is requested, allow fallback
      if (token !== "demo-lot-260408") {
        return {
          approval: null,
          r2ObjectKey: null,
          orderEmail: null,
          storageMode: "d1",
        };
      }
    } catch {
      // Fall back
    }
  }

  const store = getFallbackStore();
  const orderId = store.approvalTokenToOrderId.get(token);
  if (!orderId) {
    return {
      approval: null,
      r2ObjectKey: null,
      orderEmail: null,
      storageMode: "fallback",
    };
  }
  const order = store.orders.get(orderId);
  if (!order || !order.approval) {
    return {
      approval: null,
      r2ObjectKey: null,
      orderEmail: null,
      storageMode: "fallback",
    };
  }

  return {
    approval: buildApprovalPayload(order),
    r2ObjectKey: order.approval.r2ObjectKey,
    orderEmail: order.buyerEmail,
    storageMode: "fallback",
  };
}

export async function recordVideoApproval(input: {
  token: string;
  ip: string;
  userAgent: string;
}): Promise<{
  approval: ApprovalPortalPayload | null;
  orderEmail: string | null;
  alreadyApproved: boolean;
  storageMode: StorageMode;
}> {
  const now = new Date().toISOString();
  const { db, mode } = await getDb();

  if (db && mode === "d1") {
    try {
      const approvalRows = await db
        .select()
        .from(schema.videoApprovals)
        .where(eq(schema.videoApprovals.token, input.token))
        .limit(1);

      if (approvalRows.length > 0) {
        const approvalRow = approvalRows[0];
        const orderRows = await db
          .select()
          .from(schema.orders)
          .where(eq(schema.orders.id, approvalRow.orderId))
          .limit(1);
        if (orderRows.length === 0) {
          return {
            approval: null,
            orderEmail: null,
            alreadyApproved: false,
            storageMode: "d1",
          };
        }

        if (approvalRow.approvedAt) {
          const existingComposite = mapOrderRowsToComposite(
            orderRows[0],
            approvalRow
          );
          return {
            approval: buildApprovalPayload(existingComposite),
            orderEmail: existingComposite.buyerEmail,
            alreadyApproved: true,
            storageMode: "d1",
          };
        }

        await db
          .update(schema.videoApprovals)
          .set({
            approvedAt: now,
            approvedIp: input.ip,
            approvedUserAgent: input.userAgent,
          })
          .where(eq(schema.videoApprovals.id, approvalRow.id));

        await db
          .update(schema.orders)
          .set({
            status: "approved_to_ship",
            updatedAt: now,
          })
          .where(eq(schema.orders.id, approvalRow.orderId));

        const updatedApproval: schema.VideoApprovalRow = {
          ...approvalRow,
          approvedAt: now,
          approvedIp: input.ip,
          approvedUserAgent: input.userAgent,
        };
        const updatedOrder: schema.OrderRow = {
          ...orderRows[0],
          status: "approved_to_ship",
          updatedAt: now,
        };
        const composite = mapOrderRowsToComposite(updatedOrder, updatedApproval);

        return {
          approval: buildApprovalPayload(composite),
          orderEmail: composite.buyerEmail,
          alreadyApproved: false,
          storageMode: "d1",
        };
      }
      if (input.token !== "demo-lot-260408") {
        return {
          approval: null,
          orderEmail: null,
          alreadyApproved: false,
          storageMode: "d1",
        };
      }
    } catch {
      // Fall back
    }
  }

  const store = getFallbackStore();
  const orderId = store.approvalTokenToOrderId.get(input.token);
  if (!orderId) {
    return {
      approval: null,
      orderEmail: null,
      alreadyApproved: false,
      storageMode: "fallback",
    };
  }
  const order = store.orders.get(orderId);
  if (!order || !order.approval) {
    return {
      approval: null,
      orderEmail: null,
      alreadyApproved: false,
      storageMode: "fallback",
    };
  }

  if (order.approval.approvedAt) {
    return {
      approval: buildApprovalPayload(order),
      orderEmail: order.buyerEmail,
      alreadyApproved: true,
      storageMode: "fallback",
    };
  }

  order.approval.approvedAt = now;
  order.approval.approvedIp = input.ip;
  order.approval.approvedUserAgent = input.userAgent;
  order.status = "approved_to_ship";
  order.updatedAt = now;
  store.orders.set(order.id, order);

  return {
    approval: buildApprovalPayload(order),
    orderEmail: order.buyerEmail,
    alreadyApproved: false,
    storageMode: "fallback",
  };
}

export interface CreateBulkInquiryInput {
  contactName: string;
  email: string;
  whatsapp: string;
  businessName: string;
  destinationCountry: string;
  targetWeightKg: number;
  categoryFocus: "hoodies" | "trousers" | "mixed";
  shippingPreference: ShippingMethod | "both";
  priorTrialOrderNumber?: string;
  estimatedCreditUsd: number;
  notes?: string;
}

export async function createBulkInquiry(
  input: CreateBulkInquiryInput
): Promise<{ inquiry: BulkInquiryRecord; storageMode: StorageMode }> {
  const now = new Date().toISOString();
  const record: BulkInquiryRecord = {
    id: `inq-${crypto.randomUUID()}`,
    contactName: input.contactName,
    email: input.email,
    whatsapp: input.whatsapp,
    businessName: input.businessName,
    destinationCountry: input.destinationCountry,
    targetWeightKg: input.targetWeightKg,
    categoryFocus: input.categoryFocus,
    shippingPreference: input.shippingPreference,
    priorTrialOrderNumber: input.priorTrialOrderNumber?.trim() || null,
    estimatedCreditUsd: input.estimatedCreditUsd,
    notes: input.notes?.trim() || null,
    status: "new",
    createdAt: now,
  };

  const { db, mode } = await getDb();
  if (db && mode === "d1") {
    try {
      await db.insert(schema.bulkInquiries).values({
        id: record.id,
        contactName: record.contactName,
        email: record.email,
        whatsapp: record.whatsapp,
        businessName: record.businessName,
        destinationCountry: record.destinationCountry,
        targetWeightKg: record.targetWeightKg,
        categoryFocus: record.categoryFocus,
        shippingPreference: record.shippingPreference,
        priorTrialOrderNumber: record.priorTrialOrderNumber,
        estimatedCreditUsd: record.estimatedCreditUsd,
        notes: record.notes,
        status: record.status,
        createdAt: record.createdAt,
      });
      return { inquiry: record, storageMode: "d1" };
    } catch {
      // Fall back
    }
  }

  const store = getFallbackStore();
  store.inquiries.set(record.id, record);
  return { inquiry: record, storageMode: "fallback" };
}

export async function listBulkInquiries(): Promise<{
  items: BulkInquiryRecord[];
  storageMode: StorageMode;
}> {
  const { db, mode } = await getDb();
  if (db && mode === "d1") {
    try {
      const rows = await db
        .select()
        .from(schema.bulkInquiries)
        .orderBy(desc(schema.bulkInquiries.createdAt));

      return {
        items: rows.map((r) => ({
          id: r.id,
          contactName: r.contactName,
          email: r.email,
          whatsapp: r.whatsapp,
          businessName: r.businessName,
          destinationCountry: r.destinationCountry,
          targetWeightKg: r.targetWeightKg,
          categoryFocus: r.categoryFocus as BulkInquiryRecord["categoryFocus"],
          shippingPreference:
            r.shippingPreference as BulkInquiryRecord["shippingPreference"],
          priorTrialOrderNumber: r.priorTrialOrderNumber,
          estimatedCreditUsd: r.estimatedCreditUsd,
          notes: r.notes,
          status: r.status as BulkInquiryStatus,
          createdAt: r.createdAt,
        })),
        storageMode: "d1",
      };
    } catch {
      // Fall back
    }
  }

  const store = getFallbackStore();
  const items = Array.from(store.inquiries.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
  return { items, storageMode: "fallback" };
}

export async function updateBulkInquiryStatus(
  id: string,
  status: BulkInquiryStatus
): Promise<{ inquiry: BulkInquiryRecord | null; storageMode: StorageMode }> {
  const { db, mode } = await getDb();
  if (db && mode === "d1") {
    try {
      await db
        .update(schema.bulkInquiries)
        .set({ status })
        .where(eq(schema.bulkInquiries.id, id));
      const rows = await db
        .select()
        .from(schema.bulkInquiries)
        .where(eq(schema.bulkInquiries.id, id))
        .limit(1);
      if (rows.length === 0) return { inquiry: null, storageMode: "d1" };
      const r = rows[0];
      return {
        inquiry: {
          id: r.id,
          contactName: r.contactName,
          email: r.email,
          whatsapp: r.whatsapp,
          businessName: r.businessName,
          destinationCountry: r.destinationCountry,
          targetWeightKg: r.targetWeightKg,
          categoryFocus: r.categoryFocus as BulkInquiryRecord["categoryFocus"],
          shippingPreference:
            r.shippingPreference as BulkInquiryRecord["shippingPreference"],
          priorTrialOrderNumber: r.priorTrialOrderNumber,
          estimatedCreditUsd: r.estimatedCreditUsd,
          notes: r.notes,
          status: r.status as BulkInquiryStatus,
          createdAt: r.createdAt,
        },
        storageMode: "d1",
      };
    } catch {
      // Fall back
    }
  }

  const store = getFallbackStore();
  const existing = store.inquiries.get(id);
  if (!existing) return { inquiry: null, storageMode: "fallback" };
  existing.status = status;
  store.inquiries.set(id, existing);
  return { inquiry: existing, storageMode: "fallback" };
}

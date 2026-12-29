import { getCloudflareContext } from "@opennextjs/cloudflare";
import { and, desc, eq } from "drizzle-orm";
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
import {
  verifyInspectionVideoInR2,
  type R2BucketBinding,
} from "@/lib/r2";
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
  OCEANPAYMENT_ENV?: string;
  OCEANPAYMENT_ACCOUNT?: string;
  OCEANPAYMENT_TERMINAL?: string;
  OCEANPAYMENT_SECURE_CODE?: string;
  OCEANPAYMENT_METHODS?: string;
  OCEANPAYMENT_API_URL?: string;
  CF_ACCESS_TEAM_DOMAIN?: string;
  CF_ACCESS_AUD?: string;
  CF_ACCESS_ALLOWED_EMAILS?: string;
  ALLOW_LOCAL_DEV_BYPASS?: string;
  ALLOW_MOCK_PAYMENTS?: string;
  MOCK_WEBHOOK_SECRET?: string;
  CHECKOUT_RESERVATION_TTL_MINUTES?: string;
  COMMERCE_BACKEND?: string;
  VENDURE_SHOP_API_URL?: string;
  FX_RATE_GBP?: string;
  FX_RATE_EUR?: string;
  FX_BUFFER_PERCENT?: string;
  US_SALES_TAX_NEXUS_STATES?: string;
}

export type StorageMode = "d1" | "fallback";

export type BulkInquiryStatus =
  | "new"
  | "contacted"
  | "quoted"
  | "won"
  | "archived";

export class DomainError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "DomainError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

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
  PAYMENT_PROVIDER?: "mock" | "oceanpayment";
  OCEANPAYMENT_ENV: "sandbox" | "production";
  OCEANPAYMENT_ACCOUNT?: string;
  OCEANPAYMENT_TERMINAL?: string;
  OCEANPAYMENT_SECURE_CODE?: string;
  OCEANPAYMENT_METHODS: string;
  OCEANPAYMENT_API_URL: string;
  CF_ACCESS_TEAM_DOMAIN?: string;
  CF_ACCESS_AUD?: string;
  CF_ACCESS_ALLOWED_EMAILS?: string;
  ALLOW_LOCAL_DEV_BYPASS?: string;
  ALLOW_MOCK_PAYMENTS?: string;
  MOCK_WEBHOOK_SECRET?: string;
  CHECKOUT_RESERVATION_TTL_MINUTES: number;
  COMMERCE_BACKEND?: string;
  VENDURE_SHOP_API_URL?: string;
  FX_RATE_GBP?: string;
  FX_RATE_EUR?: string;
  FX_BUFFER_PERCENT?: string;
  US_SALES_TAX_NEXUS_STATES?: string;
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

export interface VideoApprovalRecord {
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
  approval: VideoApprovalRecord | null;
  approvalHistoryCount?: number;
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
  paymentProvider: "mock" | "oceanpayment" | "unconfigured";
  oceanpaymentConfigured: boolean;
  webhookEnabled: boolean;
  cfAccessConfigured: boolean;
}

interface RawD1Meta {
  changes?: number;
}

interface RawD1Result<T = Record<string, unknown>> {
  results?: T[];
  success?: boolean;
  meta?: RawD1Meta;
}

interface RawD1PreparedStatement {
  bind(...values: unknown[]): RawD1PreparedStatement;
  all<T = Record<string, unknown>>(): Promise<RawD1Result<T>>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<RawD1Result>;
}

interface RawD1Database {
  prepare(query: string): RawD1PreparedStatement;
  batch<T = Record<string, unknown>>(
    statements: RawD1PreparedStatement[]
  ): Promise<RawD1Result<T>[]>;
}

function asRawD1(db: AnyD1Database): RawD1Database {
  return db as unknown as RawD1Database;
}

function uniqueIsoTimestamp(): string {
  const iso = new Date().toISOString();
  const bytes = new Uint8Array(2);
  crypto.getRandomValues(bytes);
  const micro = String(((bytes[0] << 8) | bytes[1]) % 1000).padStart(3, "0");
  return iso.replace("Z", `${micro}Z`);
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
  const paymentProvider: "mock" | "oceanpayment" | undefined =
    providerRaw === "oceanpayment"
      ? "oceanpayment"
      : providerRaw === "mock"
        ? "mock"
        : undefined;

  const ttlRaw = readStringVar(cfEnv, "CHECKOUT_RESERVATION_TTL_MINUTES");
  const ttlParsed = ttlRaw ? Number.parseInt(ttlRaw, 10) : 60;
  const reservationTtlMinutes =
    Number.isFinite(ttlParsed) && ttlParsed >= 5 && ttlParsed <= 1440
      ? ttlParsed
      : 60;

  const oceanpaymentEnvRaw = readStringVar(cfEnv, "OCEANPAYMENT_ENV");
  const oceanpaymentEnv: "sandbox" | "production" =
    oceanpaymentEnvRaw === "production" ? "production" : "sandbox";
  const defaultOceanpaymentUrl =
    oceanpaymentEnv === "sandbox"
      ? "https://test-secure.oceanpayment.com/gateway/service/test"
      : "https://secure.oceanpayment.com/gateway/service/pay";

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
    OCEANPAYMENT_ENV: oceanpaymentEnv,
    OCEANPAYMENT_ACCOUNT: readStringVar(cfEnv, "OCEANPAYMENT_ACCOUNT"),
    OCEANPAYMENT_TERMINAL: readStringVar(cfEnv, "OCEANPAYMENT_TERMINAL"),
    OCEANPAYMENT_SECURE_CODE: readStringVar(cfEnv, "OCEANPAYMENT_SECURE_CODE"),
    OCEANPAYMENT_METHODS:
      readStringVar(cfEnv, "OCEANPAYMENT_METHODS") ?? "Credit Card",
    OCEANPAYMENT_API_URL:
      readStringVar(cfEnv, "OCEANPAYMENT_API_URL") ?? defaultOceanpaymentUrl,
    CF_ACCESS_TEAM_DOMAIN: readStringVar(cfEnv, "CF_ACCESS_TEAM_DOMAIN"),
    CF_ACCESS_AUD: readStringVar(cfEnv, "CF_ACCESS_AUD"),
    CF_ACCESS_ALLOWED_EMAILS: readStringVar(cfEnv, "CF_ACCESS_ALLOWED_EMAILS"),
    ALLOW_LOCAL_DEV_BYPASS: readStringVar(cfEnv, "ALLOW_LOCAL_DEV_BYPASS"),
    ALLOW_MOCK_PAYMENTS: readStringVar(cfEnv, "ALLOW_MOCK_PAYMENTS"),
    MOCK_WEBHOOK_SECRET: readStringVar(cfEnv, "MOCK_WEBHOOK_SECRET"),
    CHECKOUT_RESERVATION_TTL_MINUTES: reservationTtlMinutes,
    COMMERCE_BACKEND: readStringVar(cfEnv, "COMMERCE_BACKEND"),
    VENDURE_SHOP_API_URL: readStringVar(cfEnv, "VENDURE_SHOP_API_URL"),
    FX_RATE_GBP: readStringVar(cfEnv, "FX_RATE_GBP"),
    FX_RATE_EUR: readStringVar(cfEnv, "FX_RATE_EUR"),
    FX_BUFFER_PERCENT: readStringVar(cfEnv, "FX_BUFFER_PERCENT"),
    US_SALES_TAX_NEXUS_STATES: readStringVar(
      cfEnv,
      "US_SALES_TAX_NEXUS_STATES"
    ),
  };
}

export function isLocalMemoryFallbackAllowed(env: RuntimeEnv): boolean {
  if (env.DB) return false;
  return (
    process.env.NODE_ENV === "development" ||
    env.ALLOW_LOCAL_DEV_BYPASS === "true"
  );
}

type StorageContext =
  | {
      kind: "d1";
      db: DrizzleD1Database<typeof schema>;
      d1: RawD1Database;
      env: RuntimeEnv;
    }
  | {
      kind: "fallback";
      env: RuntimeEnv;
    };

async function requireStorage(): Promise<StorageContext> {
  const env = await getCfEnv();
  if (env.DB) {
    return {
      kind: "d1",
      db: drizzle(env.DB, { schema }),
      d1: asRawD1(env.DB),
      env,
    };
  }

  if (isLocalMemoryFallbackAllowed(env)) {
    return {
      kind: "fallback",
      env,
    };
  }

  throw new DomainError(
    503,
    "DB_UNAVAILABLE",
    "Cloudflare D1 database binding (DB) is required in this environment."
  );
}

export async function getDb(): Promise<{
  db: DrizzleD1Database<typeof schema> | null;
  mode: StorageMode;
  env: RuntimeEnv;
}> {
  const ctx = await requireStorage();
  if (ctx.kind === "d1") {
    return { db: ctx.db, mode: "d1", env: ctx.env };
  }
  return { db: null, mode: "fallback", env: ctx.env };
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

  const oceanpaymentConfigured = Boolean(
    env.OCEANPAYMENT_ACCOUNT &&
      env.OCEANPAYMENT_TERMINAL &&
      env.OCEANPAYMENT_SECURE_CODE
  );

  let effectiveProvider: "mock" | "oceanpayment" | "unconfigured" =
    "unconfigured";
  if (env.PAYMENT_PROVIDER === "oceanpayment") {
    effectiveProvider = oceanpaymentConfigured
      ? "oceanpayment"
      : "unconfigured";
  } else if (
    env.ALLOW_MOCK_PAYMENTS === "true" ||
    process.env.NODE_ENV === "development"
  ) {
    effectiveProvider = "mock";
  }

  const webhookEnabled =
    (env.PAYMENT_PROVIDER === "oceanpayment" && oceanpaymentConfigured) ||
    (env.PAYMENT_PROVIDER !== "oceanpayment" &&
      env.ALLOW_MOCK_PAYMENTS === "true" &&
      Boolean(env.MOCK_WEBHOOK_SECRET));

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
    paymentProvider: effectiveProvider,
    oceanpaymentConfigured,
    webhookEnabled,
    cfAccessConfigured: Boolean(env.CF_ACCESS_TEAM_DOMAIN && env.CF_ACCESS_AUD),
  };
}

interface FallbackOrderEntry {
  order: Omit<OrderWithApproval, "approval" | "approvalHistoryCount">;
  approvals: VideoApprovalRecord[];
}

interface FallbackStore {
  products: Map<string, BaleProduct & { active: boolean; updatedAt: string }>;
  orders: Map<string, FallbackOrderEntry>;
  approvalTokenToOrderId: Map<string, string>;
  inquiries: Map<string, BulkInquiryRecord>;
}

const FALLBACK_STORE_SYMBOL = Symbol.for("realism_thrift_fallback_store_v2");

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

  const demoOrder: FallbackOrderEntry["order"] = {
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
    status: "paid_awaiting_video",
    createdAt: "2026-12-24T14:20:00.000Z",
    updatedAt: "2026-12-25T09:15:00.000Z",
  };

  const demoApproval: VideoApprovalRecord = {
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
  };

  const ordersMap = new Map<string, FallbackOrderEntry>([
    [demoOrder.id, { order: demoOrder, approvals: [demoApproval] }],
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

function toOrderWithApproval(entry: FallbackOrderEntry): OrderWithApproval {
  const latest =
    entry.approvals.length > 0
      ? entry.approvals[entry.approvals.length - 1]
      : null;
  return {
    ...entry.order,
    approval: latest ? { ...latest } : null,
    approvalHistoryCount: entry.approvals.length,
  };
}

function isValidGrade(grade: string): grade is BaleProduct["grade"] {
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
    active: Boolean(row.active),
  };
}

function mapRawApprovalRow(row: Record<string, unknown>): VideoApprovalRecord {
  return {
    id: String(row.id),
    token: String(row.token),
    r2ObjectKey: row.r2_object_key == null ? null : String(row.r2_object_key),
    videoPosterUrl: String(row.video_poster_url),
    videoNotes: row.video_notes == null ? null : String(row.video_notes),
    lotScaleWeightKg:
      row.lot_scale_weight_kg == null ? null : Number(row.lot_scale_weight_kg),
    pieceCountVerified:
      row.piece_count_verified == null
        ? null
        : Number(row.piece_count_verified),
    approvedAt: row.approved_at == null ? null : String(row.approved_at),
    approvedIp: row.approved_ip == null ? null : String(row.approved_ip),
    approvedUserAgent:
      row.approved_user_agent == null ? null : String(row.approved_user_agent),
    createdAt: String(row.created_at),
  };
}

function mapOrderRowsToComposite(
  orderRow: schema.OrderRow,
  approvalRow: VideoApprovalRecord | null,
  approvalHistoryCount?: number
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
    approval: approvalRow,
    approvalHistoryCount,
  };
}

function buildApprovalPayload(
  order: OrderWithApproval,
  specificApproval?: VideoApprovalRecord
): ApprovalPortalPayload | null {
  const approval = specificApproval ?? order.approval;
  if (!approval) return null;
  return {
    token: approval.token,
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
    videoUrl: approval.r2ObjectKey
      ? `/api/media/inspection/${encodeURIComponent(approval.token)}`
      : null,
    videoPosterUrl: approval.videoPosterUrl,
    videoNotes: approval.videoNotes,
    lotScaleWeightKg: approval.lotScaleWeightKg,
    pieceCountVerified: approval.pieceCountVerified,
    approvedAt: approval.approvedAt,
    approvedIp: approval.approvedIp,
    approvedUserAgent: approval.approvedUserAgent,
    createdAt: approval.createdAt,
  };
}

async function getLatestApprovalForOrderD1(
  d1: RawD1Database,
  orderId: string
): Promise<{ latest: VideoApprovalRecord | null; count: number }> {
  const res = await d1
    .prepare(
      `SELECT id, order_id, token, r2_object_key, video_poster_url, video_notes,
              lot_scale_weight_kg, piece_count_verified, approved_at, approved_ip,
              approved_user_agent, created_at
       FROM video_approvals
       WHERE order_id = ?
       ORDER BY rowid DESC`
    )
    .bind(orderId)
    .all();

  const rows = res.results ?? [];
  return {
    latest: rows.length > 0 ? mapRawApprovalRow(rows[0]) : null,
    count: rows.length,
  };
}

export async function listProducts(options?: {
  category?: string;
  tier?: string;
  includeInactive?: boolean;
}): Promise<{ items: BaleProduct[]; storageMode: StorageMode }> {
  // A sold-out bale cannot trigger checkout. Reclaim expired holds before public reads.
  if (!options?.includeInactive) await releaseExpiredPendingOrders();
  const ctx = await requireStorage();

  if (ctx.kind === "d1") {
    const rows = options?.includeInactive
      ? await ctx.db.select().from(schema.products)
      : await ctx.db
          .select()
          .from(schema.products)
          .where(eq(schema.products.active, true));

    let mapped = rows.map(mapProductRowToBaleProduct);
    if (options?.category && options.category !== "all") {
      mapped = mapped.filter((p) => p.category === options.category);
    }
    if (options?.tier && options.tier !== "all") {
      mapped = mapped.filter((p) => p.tier === options.tier);
    }
    return { items: mapped, storageMode: "d1" };
  }

  const store = getFallbackStore();
  let items = Array.from(store.products.values())
    .filter((p) => options?.includeInactive || p.active)
    .map((entry) => {
      const { updatedAt: _updatedAt, ...bale } = entry;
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
  slug: string,
  options?: { includeInactive?: boolean }
): Promise<{ item: BaleProduct | null; storageMode: StorageMode }> {
  // A sold-out bale cannot trigger checkout. Reclaim expired holds before public reads.
  if (!options?.includeInactive) await releaseExpiredPendingOrders();
  const ctx = await requireStorage();

  if (ctx.kind === "d1") {
    const whereClause = options?.includeInactive
      ? eq(schema.products.slug, slug)
      : and(eq(schema.products.slug, slug), eq(schema.products.active, true));

    const rows = await ctx.db
      .select()
      .from(schema.products)
      .where(whereClause)
      .limit(1);

    if (rows.length === 0) {
      return { item: null, storageMode: "d1" };
    }
    return {
      item: mapProductRowToBaleProduct(rows[0]),
      storageMode: "d1",
    };
  }

  const store = getFallbackStore();
  const found = store.products.get(slug);
  if (!found || (!options?.includeInactive && !found.active)) {
    return { item: null, storageMode: "fallback" };
  }
  const { updatedAt: _updatedAt, ...bale } = found;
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
  expectedStockCount?: number;
  eraRange?: string;
  fabricSpec?: string;
  heroImage?: string;
  featured?: boolean;
  active?: boolean;
}

export async function upsertProduct(
  input: UpsertProductInput
): Promise<{ item: BaleProduct; storageMode: StorageMode }> {
  const now = uniqueIsoTimestamp();
  const ctx = await requireStorage();
  const { item: existing } = await getProductBySlug(input.slug, {
    includeInactive: true,
  });
  const stockConflict = () => new DomainError(
    409, "STOCK_CHANGED", "Stock changed. Refresh the inventory before editing it."
  );
  if (existing && input.stockCount !== undefined &&
      input.expectedStockCount !== existing.stockCount) {
    throw stockConflict();
  }
  const catalogTemplate =
    existing ??
    INITIAL_BALE_CATALOG.find((p) => p.slug === input.slug) ??
    INITIAL_BALE_CATALOG[0];

  const activeFlag =
    input.active !== undefined
      ? input.active
      : existing?.active !== undefined
        ? existing.active
        : true;

  const merged: BaleProduct = {
    id: input.id ?? existing?.id ?? `bale-${crypto.randomUUID().slice(0, 8)}`,
    slug: input.slug,
    skuCode:
      input.skuCode ??
      existing?.skuCode ??
      `RTG-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
    title: input.title ?? existing?.title ?? "Custom Vintage Bale",
    subtitle:
      input.subtitle ?? existing?.subtitle ?? "Curated Guangzhou sorting floor lot",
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
    heroImage:
      input.heroImage ?? existing?.heroImage ?? catalogTemplate.heroImage,
    galleryImages: existing?.galleryImages ?? catalogTemplate.galleryImages,
    unboxingClipId: existing?.unboxingClipId ?? catalogTemplate.unboxingClipId,
    unboxingDuration:
      existing?.unboxingDuration ?? catalogTemplate.unboxingDuration,
    unboxingSummary:
      existing?.unboxingSummary ?? catalogTemplate.unboxingSummary,
    sizeDistribution:
      existing?.sizeDistribution ?? catalogTemplate.sizeDistribution,
    gradeBreakdown: existing?.gradeBreakdown ?? catalogTemplate.gradeBreakdown,
    highlights: existing?.highlights ?? catalogTemplate.highlights,
    inspectionNotes:
      existing?.inspectionNotes ?? catalogTemplate.inspectionNotes,
    featured: input.featured ?? existing?.featured ?? false,
    active: activeFlag,
  };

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

  if (ctx.kind === "d1") {
    if (existing) {
      const [updated] = await ctx.db
        .update(schema.products)
        .set({
          skuCode: input.skuCode,
          title: input.title,
          subtitle: input.subtitle,
          category: input.category,
          tier: input.tier,
          weightKg: input.weightKg,
          pieceCountMin: input.pieceCountMin,
          pieceCountMax: input.pieceCountMax,
          grade: input.grade,
          exFactoryUsd: input.exFactoryUsd,
          airDdpUsd: input.airDdpUsd,
          seaDdpUsd: input.seaDdpUsd,
          stockCount: input.stockCount,
          eraRange: input.eraRange,
          fabricSpec: input.fabricSpec,
          heroImage: input.heroImage,
          featured: input.featured,
          active: input.active,
          updatedAt: now,
        })
        .where(and(
          eq(schema.products.slug, merged.slug),
          input.stockCount === undefined
            ? undefined
            : eq(schema.products.stockCount, existing.stockCount)
        ))
        .returning();
      if (!updated) throw stockConflict();
      return { item: mapProductRowToBaleProduct(updated), storageMode: "d1" };
    } else {
      await ctx.db.insert(schema.products).values({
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
  }

  const store = getFallbackStore();
  store.products.set(merged.slug, {
    ...merged,
    active: activeFlag,
    updatedAt: now,
  });
  return { item: merged, storageMode: "fallback" };
}

export function generateOrderNumber(): string {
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

export function generateApprovalToken(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `lot-${hex}`;
}

/**
 * Releases stock reserved by expired unpaid (`pending_payment`) orders older than TTL.
 */
export async function releaseExpiredPendingOrders(options?: {
  productId?: string;
  ttlMinutes?: number;
}): Promise<{ releasedCount: number; storageMode: StorageMode }> {
  const ctx = await requireStorage();
  const ttlMinutes =
    options?.ttlMinutes ?? ctx.env.CHECKOUT_RESERVATION_TTL_MINUTES;
  const cutoffIso = new Date(Date.now() - ttlMinutes * 60_000).toISOString();

  if (ctx.kind === "d1") {
    const query = options?.productId
      ? ctx.d1
          .prepare(
            `SELECT id, product_id, quantity
             FROM orders
             WHERE status = 'pending_payment' AND product_id = ? AND created_at < ?`
          )
          .bind(options.productId, cutoffIso)
      : ctx.d1
          .prepare(
            `SELECT id, product_id, quantity
             FROM orders
             WHERE status = 'pending_payment' AND created_at < ?`
          )
          .bind(cutoffIso);

    const expired = await query.all<{
      id: string;
      product_id: string;
      quantity: number;
    }>();
    const rows = expired.results ?? [];
    let releasedCount = 0;

    for (const row of rows) {
      const cancelTs = uniqueIsoTimestamp();
      const batchRes = await ctx.d1.batch([
        ctx.d1
          .prepare(
            `UPDATE orders
             SET status = 'cancelled', updated_at = ?
             WHERE id = ? AND status = 'pending_payment'`
          )
          .bind(cancelTs, row.id),
        ctx.d1
          .prepare(
            `UPDATE products
             SET stock_count = stock_count + ?, updated_at = ?
             WHERE id = ?
               AND EXISTS (
                 SELECT 1 FROM orders
                 WHERE id = ? AND status = 'cancelled' AND updated_at = ?
               )`
          )
          .bind(row.quantity, cancelTs, row.product_id, row.id, cancelTs),
      ]);

      if ((batchRes[0]?.meta?.changes ?? 0) === 1) {
        releasedCount += 1;
      }
    }

    return { releasedCount, storageMode: "d1" };
  }

  const store = getFallbackStore();
  let releasedCount = 0;
  for (const entry of store.orders.values()) {
    if (
      entry.order.status === "pending_payment" &&
      entry.order.createdAt < cutoffIso &&
      (!options?.productId || entry.order.productId === options.productId)
    ) {
      entry.order.status = "cancelled";
      entry.order.updatedAt = uniqueIsoTimestamp();
      const prod = store.products.get(entry.order.productSlug);
      if (prod) {
        prod.stockCount += entry.order.quantity;
        prod.updatedAt = entry.order.updatedAt;
      }
      releasedCount += 1;
    }
  }

  return { releasedCount, storageMode: "fallback" };
}

export interface CreateOrderInput {
  orderId?: string;
  orderNumber?: string;
  approvalToken?: string;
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

export async function createOrderWithApproval(
  input: CreateOrderInput
): Promise<{ order: OrderWithApproval; storageMode: StorageMode }> {
  const ctx = await requireStorage();
  const now = uniqueIsoTimestamp();
  const orderId = input.orderId ?? `ord-${crypto.randomUUID()}`;
  const approvalId = `appr-${crypto.randomUUID()}`;
  const orderNumber = input.orderNumber ?? generateOrderNumber();
  const token = input.approvalToken ?? generateApprovalToken();
  const status: OrderStatus = input.status ?? "pending_payment";
  const videoPosterUrl =
    input.product.heroImage || "/images/inspection-video-still.jpg";
  const companyName = input.companyName?.trim() || null;
  const notes = input.notes?.trim() || null;
  const paymentReference = input.paymentReference ?? null;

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
    companyName,
    shippingAddress: input.shippingAddress,
    notes,
    paymentProvider: input.paymentProvider,
    paymentReference,
    status,
    createdAt: now,
    updatedAt: now,
    approval: {
      id: approvalId,
      token,
      r2ObjectKey: null,
      videoPosterUrl,
      videoNotes: null,
      lotScaleWeightKg: null,
      pieceCountVerified: null,
      approvedAt: null,
      approvedIp: null,
      approvedUserAgent: null,
      createdAt: now,
    },
    approvalHistoryCount: 1,
  };

  if (ctx.kind === "d1") {
    const results = await ctx.d1.batch([
      ctx.d1
        .prepare(
          `INSERT INTO orders (
             id, order_number, product_id, product_slug, product_title, sku_code,
             quantity, weight_kg, shipping_method, destination_region, total_usd,
             buyer_name, buyer_email, buyer_whatsapp, company_name, shipping_address,
             notes, payment_provider, payment_reference, status, created_at, updated_at
           )
           SELECT ?, ?, p.id, p.slug, p.title, p.sku_code,
                  ?, ?, ?, ?, ?,
                  ?, ?, ?, ?, ?,
                  ?, ?, ?, ?, ?, ?
           FROM products p
           WHERE p.id = ? AND p.active = 1 AND p.stock_count >= ?`
        )
        .bind(
          composite.id,
          composite.orderNumber,
          composite.quantity,
          composite.weightKg,
          composite.shippingMethod,
          composite.destinationRegion,
          composite.totalUsd,
          composite.buyerName,
          composite.buyerEmail,
          composite.buyerWhatsapp,
          composite.companyName,
          composite.shippingAddress,
          composite.notes,
          composite.paymentProvider,
          composite.paymentReference,
          composite.status,
          composite.createdAt,
          composite.updatedAt,
          composite.productId,
          composite.quantity
        ),
      ctx.d1
        .prepare(
          `INSERT INTO video_approvals (
             id, order_id, token, r2_object_key, video_poster_url, video_notes,
             lot_scale_weight_kg, piece_count_verified, approved_at, approved_ip,
             approved_user_agent, created_at
           )
           SELECT ?, o.id, ?, NULL, ?, NULL, NULL, NULL, NULL, NULL, NULL, ?
           FROM orders o
           WHERE o.id = ?`
        )
        .bind(approvalId, token, videoPosterUrl, now, composite.id),
      ctx.d1
        .prepare(
          `UPDATE products
           SET stock_count = stock_count - ?, updated_at = ?
           WHERE id = ? AND active = 1 AND stock_count >= ?
             AND EXISTS (SELECT 1 FROM orders WHERE id = ?)`
        )
        .bind(
          composite.quantity,
          now,
          composite.productId,
          composite.quantity,
          composite.id
        ),
    ]);

    const orderInserted = (results[0]?.meta?.changes ?? 0) === 1;
    const approvalInserted = (results[1]?.meta?.changes ?? 0) === 1;
    const stockReserved = (results[2]?.meta?.changes ?? 0) === 1;

    if (!orderInserted) {
      const latestProduct = await ctx.db
        .select({
          active: schema.products.active,
          stockCount: schema.products.stockCount,
        })
        .from(schema.products)
        .where(eq(schema.products.id, composite.productId))
        .limit(1);

      const current = latestProduct[0];
      if (!current || !current.active) {
        throw new DomainError(
          409,
          "PRODUCT_INACTIVE",
          "This bale SKU is no longer available for purchase."
        );
      }
      throw new DomainError(
        409,
        "INSUFFICIENT_STOCK",
        current.stockCount === 0
          ? "This bale SKU is currently out of stock."
          : `Only ${current.stockCount} bale(s) remain in stock for this SKU.`,
        { availableStock: current.stockCount }
      );
    }

    if (!approvalInserted || !stockReserved) {
      throw new DomainError(
        500,
        "ORDER_COMMIT_INCONSISTENT",
        "Failed to finalize atomic order creation and stock reservation."
      );
    }

    return { order: composite, storageMode: "d1" };
  }

  // Explicit local fallback store: check active + stock and decrement atomically
  const store = getFallbackStore();
  const productEntry = store.products.get(input.product.slug);
  if (!productEntry || !productEntry.active) {
    throw new DomainError(
      409,
      "PRODUCT_INACTIVE",
      "This bale SKU is no longer available for purchase."
    );
  }
  if (productEntry.stockCount < input.quantity) {
    throw new DomainError(
      409,
      "INSUFFICIENT_STOCK",
      productEntry.stockCount === 0
        ? "This bale SKU is currently out of stock."
        : `Only ${productEntry.stockCount} bale(s) remain in stock for this SKU.`,
      { availableStock: productEntry.stockCount }
    );
  }

  productEntry.stockCount -= input.quantity;
  productEntry.updatedAt = now;

  const { approval, approvalHistoryCount: _count, ...orderOnly } = composite;
  void _count;
  store.orders.set(composite.id, {
    order: orderOnly,
    approvals: approval ? [approval] : [],
  });
  store.approvalTokenToOrderId.set(token, composite.id);
  return { order: composite, storageMode: "fallback" };
}

export async function listOrdersWithApprovals(): Promise<{
  items: OrderWithApproval[];
  storageMode: StorageMode;
}> {
  const ctx = await requireStorage();
  if (ctx.kind === "d1") {
    const orderRows = await ctx.db
      .select()
      .from(schema.orders)
      .orderBy(desc(schema.orders.createdAt));

    const approvalRes = await ctx.d1
      .prepare(
        `SELECT id, order_id, token, r2_object_key, video_poster_url, video_notes,
                lot_scale_weight_kg, piece_count_verified, approved_at, approved_ip,
                approved_user_agent, created_at
         FROM video_approvals
         ORDER BY rowid ASC`
      )
      .all();

    const latestByOrder = new Map<string, VideoApprovalRecord>();
    const countByOrder = new Map<string, number>();
    for (const row of approvalRes.results ?? []) {
      const orderId = String(row.order_id);
      latestByOrder.set(orderId, mapRawApprovalRow(row));
      countByOrder.set(orderId, (countByOrder.get(orderId) ?? 0) + 1);
    }

    return {
      items: orderRows.map((o) =>
        mapOrderRowsToComposite(
          o,
          latestByOrder.get(o.id) ?? null,
          countByOrder.get(o.id) ?? 0
        )
      ),
      storageMode: "d1",
    };
  }

  const store = getFallbackStore();
  const items = Array.from(store.orders.values())
    .map(toOrderWithApproval)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { items, storageMode: "fallback" };
}

export async function markOrderPaid(identifier: {
  orderId?: string;
  orderNumber?: string;
  paymentReference?: string;
  expectedProvider?: "mock" | "oceanpayment";
  amountUsd?: number;
  currency?: string;
}): Promise<{
  order: OrderWithApproval | null;
  alreadyPaid: boolean;
  storageMode: StorageMode;
}> {
  const ctx = await requireStorage();
  const now = uniqueIsoTimestamp();

  if (ctx.kind === "d1") {
    const whereClause = identifier.orderId
      ? eq(schema.orders.id, identifier.orderId)
      : identifier.orderNumber
        ? eq(schema.orders.orderNumber, identifier.orderNumber)
        : null;

    if (!whereClause) {
      return { order: null, alreadyPaid: false, storageMode: "d1" };
    }

    const found = await ctx.db
      .select()
      .from(schema.orders)
      .where(whereClause)
      .limit(1);

    if (found.length === 0) {
      return { order: null, alreadyPaid: false, storageMode: "d1" };
    }

    const target = found[0];
    if (
      identifier.expectedProvider &&
      target.paymentProvider !== identifier.expectedProvider
    ) {
      throw new DomainError(
        409,
        "PAYMENT_PROVIDER_MISMATCH",
        `Order ${target.orderNumber} belongs to payment provider "${target.paymentProvider}", not "${identifier.expectedProvider}".`
      );
    }

    if (identifier.currency && identifier.currency.toUpperCase() !== "USD") {
      throw new DomainError(
        409,
        "PAYMENT_CURRENCY_MISMATCH",
        `Expected USD payment for order ${target.orderNumber}, received ${identifier.currency}.`
      );
    }

    if (
      identifier.amountUsd !== undefined &&
      Math.abs(identifier.amountUsd - target.totalUsd) > 0.01
    ) {
      throw new DomainError(
        409,
        "PAYMENT_AMOUNT_MISMATCH",
        `Payment amount $${identifier.amountUsd.toFixed(2)} does not match order total $${target.totalUsd.toFixed(2)}.`
      );
    }

    if (target.status === "cancelled") {
      throw new DomainError(
        409,
        "ORDER_CANCELLED",
        `Order ${target.orderNumber} is cancelled and cannot be marked paid.`
      );
    }

    const { latest, count } = await getLatestApprovalForOrderD1(
      ctx.d1,
      target.id
    );

    if (target.status !== "pending_payment") {
      // Idempotent duplicate callback: preserve original paymentReference and status
      return {
        order: mapOrderRowsToComposite(target, latest, count),
        alreadyPaid: true,
        storageMode: "d1",
      };
    }

    const nextPaymentReference =
      identifier.paymentReference?.trim() ||
      target.paymentReference ||
      `PAID-${target.orderNumber}`;

    const updateRes = await ctx.d1
      .prepare(
        `UPDATE orders
         SET status = 'paid_awaiting_video',
             payment_reference = ?,
             updated_at = ?
         WHERE id = ?
           AND status = 'pending_payment'
           AND payment_provider = ?`
      )
      .bind(nextPaymentReference, now, target.id, target.paymentProvider)
      .run();

    const [updatedOrder] = await ctx.db
      .select()
      .from(schema.orders)
      .where(eq(schema.orders.id, target.id))
      .limit(1);

    if (!updatedOrder) {
      return { order: null, alreadyPaid: false, storageMode: "d1" };
    }

    const transitioned = (updateRes.meta?.changes ?? 0) === 1;
    if (!transitioned && updatedOrder.status === "cancelled") {
      throw new DomainError(
        409,
        "ORDER_CANCELLED",
        `Order ${updatedOrder.orderNumber} was cancelled before payment settled.`
      );
    }

    return {
      order: mapOrderRowsToComposite(updatedOrder, latest, count),
      alreadyPaid: !transitioned,
      storageMode: "d1",
    };
  }

  const store = getFallbackStore();
  let entry: FallbackOrderEntry | undefined;
  if (identifier.orderId) {
    entry = store.orders.get(identifier.orderId);
  } else if (identifier.orderNumber) {
    entry = Array.from(store.orders.values()).find(
      (e) => e.order.orderNumber === identifier.orderNumber
    );
  }

  if (!entry) {
    return { order: null, alreadyPaid: false, storageMode: "fallback" };
  }

  if (
    identifier.expectedProvider &&
    entry.order.paymentProvider !== identifier.expectedProvider
  ) {
    throw new DomainError(
      409,
      "PAYMENT_PROVIDER_MISMATCH",
      `Order ${entry.order.orderNumber} belongs to payment provider "${entry.order.paymentProvider}", not "${identifier.expectedProvider}".`
    );
  }

  if (identifier.currency && identifier.currency.toUpperCase() !== "USD") {
    throw new DomainError(
      409,
      "PAYMENT_CURRENCY_MISMATCH",
      `Expected USD payment for order ${entry.order.orderNumber}, received ${identifier.currency}.`
    );
  }

  if (
    identifier.amountUsd !== undefined &&
    Math.abs(identifier.amountUsd - entry.order.totalUsd) > 0.01
  ) {
    throw new DomainError(
      409,
      "PAYMENT_AMOUNT_MISMATCH",
      `Payment amount $${identifier.amountUsd.toFixed(2)} does not match order total $${entry.order.totalUsd.toFixed(2)}.`
    );
  }

  if (entry.order.status === "cancelled") {
    throw new DomainError(
      409,
      "ORDER_CANCELLED",
      `Order ${entry.order.orderNumber} is cancelled and cannot be marked paid.`
    );
  }

  if (entry.order.status !== "pending_payment") {
    return {
      order: toOrderWithApproval(entry),
      alreadyPaid: true,
      storageMode: "fallback",
    };
  }

  entry.order.status = "paid_awaiting_video";
  entry.order.paymentReference =
    identifier.paymentReference?.trim() ||
    entry.order.paymentReference ||
    `MOCK-PAID-${entry.order.orderNumber}`;
  entry.order.updatedAt = now;

  return {
    order: toOrderWithApproval(entry),
    alreadyPaid: false,
    storageMode: "fallback",
  };
}

const CANCELLABLE_STATUSES = new Set<OrderStatus>([
  "pending_payment",
  "paid_awaiting_video",
  "video_ready",
  "approved_to_ship",
]);

export async function updateOrderStatus(
  orderId: string,
  nextStatus: OrderStatus
): Promise<{ order: OrderWithApproval | null; storageMode: StorageMode }> {
  const ctx = await requireStorage();
  const now = uniqueIsoTimestamp();

  if (nextStatus === "approved_to_ship") {
    throw new DomainError(
      409,
      "APPROVAL_REQUIRED",
      'Orders can only enter "approved_to_ship" via buyer sign-off on /approve/[token].'
    );
  }

  if (nextStatus === "pending_payment") {
    throw new DomainError(
      409,
      "INVALID_STATUS_TRANSITION",
      'Orders cannot be reverted to "pending_payment".'
    );
  }

  if (ctx.kind === "d1") {
    const found = await ctx.db
      .select()
      .from(schema.orders)
      .where(eq(schema.orders.id, orderId))
      .limit(1);

    if (found.length === 0) {
      return { order: null, storageMode: "d1" };
    }

    const current = found[0];
    const currentStatus = current.status as OrderStatus;
    const { latest, count } = await getLatestApprovalForOrderD1(ctx.d1, orderId);

    if (currentStatus === nextStatus) {
      return {
        order: mapOrderRowsToComposite(current, latest, count),
        storageMode: "d1",
      };
    }

    if (currentStatus === "shipped" || currentStatus === "cancelled") {
      throw new DomainError(
        409,
        "ORDER_TERMINAL",
        `Order ${current.orderNumber} is already "${currentStatus}" and cannot be changed.`
      );
    }

    if (nextStatus === "cancelled") {
      if (!CANCELLABLE_STATUSES.has(currentStatus)) {
        throw new DomainError(
          409,
          "INVALID_STATUS_TRANSITION",
          `Cannot cancel order in status "${currentStatus}".`
        );
      }

      const batchRes = await ctx.d1.batch([
        ctx.d1
          .prepare(
            `UPDATE orders
             SET status = 'cancelled', updated_at = ?
             WHERE id = ?
               AND status IN ('pending_payment', 'paid_awaiting_video', 'video_ready', 'approved_to_ship')`
          )
          .bind(now, orderId),
        ctx.d1
          .prepare(
            `UPDATE products
             SET stock_count = stock_count + ?, updated_at = ?
             WHERE id = ?
               AND EXISTS (
                 SELECT 1 FROM orders
                 WHERE id = ? AND status = 'cancelled' AND updated_at = ?
               )`
          )
          .bind(current.quantity, now, current.productId, orderId, now),
      ]);

      if ((batchRes[0]?.meta?.changes ?? 0) !== 1) {
        throw new DomainError(
          409,
          "CONCURRENT_STATUS_CHANGE",
          "Order status changed concurrently; refresh and retry."
        );
      }
    } else if (nextStatus === "paid_awaiting_video") {
      if (currentStatus !== "pending_payment") {
        throw new DomainError(
          409,
          "INVALID_STATUS_TRANSITION",
          `Can only move from "pending_payment" to "paid_awaiting_video".`
        );
      }
      const res = await ctx.d1
        .prepare(
          `UPDATE orders SET status = 'paid_awaiting_video', updated_at = ?
           WHERE id = ? AND status = 'pending_payment'`
        )
        .bind(now, orderId)
        .run();
      if ((res.meta?.changes ?? 0) !== 1) {
        throw new DomainError(
          409,
          "CONCURRENT_STATUS_CHANGE",
          "Order status changed concurrently; refresh and retry."
        );
      }
    } else if (nextStatus === "video_ready") {
      if (currentStatus !== "paid_awaiting_video") {
        throw new DomainError(
          409,
          "INVALID_STATUS_TRANSITION",
          `Order must be "paid_awaiting_video" before marking "video_ready".`
        );
      }
      if (!latest?.r2ObjectKey || latest.approvedAt) {
        throw new DomainError(
          409,
          "VIDEO_NOT_READY",
          "Upload and attach an unapproved inspection video in R2 before marking video_ready."
        );
      }
      const r2Check = await verifyInspectionVideoInR2(
        ctx.env.MEDIA,
        orderId,
        latest.r2ObjectKey
      );
      if (!r2Check.ok) {
        throw new DomainError(409, "R2_VIDEO_MISSING", r2Check.reason);
      }
      const res = await ctx.d1
        .prepare(
          `UPDATE orders SET status = 'video_ready', updated_at = ?
           WHERE id = ? AND status = 'paid_awaiting_video'`
        )
        .bind(now, orderId)
        .run();
      if ((res.meta?.changes ?? 0) !== 1) {
        throw new DomainError(
          409,
          "CONCURRENT_STATUS_CHANGE",
          "Order status changed concurrently; refresh and retry."
        );
      }
    } else if (nextStatus === "shipped") {
      if (currentStatus !== "approved_to_ship") {
        throw new DomainError(
          409,
          "APPROVAL_REQUIRED",
          'Order must be buyer-approved ("approved_to_ship") before marking shipped.'
        );
      }
      if (!latest?.approvedAt || !latest.r2ObjectKey) {
        throw new DomainError(
          409,
          "APPROVAL_EVIDENCE_MISSING",
          "Cannot mark shipped without a signed buyer approval record and verified inspection video."
        );
      }
      const res = await ctx.d1
        .prepare(
          `UPDATE orders SET status = 'shipped', updated_at = ?
           WHERE id = ? AND status = 'approved_to_ship'`
        )
        .bind(now, orderId)
        .run();
      if ((res.meta?.changes ?? 0) !== 1) {
        throw new DomainError(
          409,
          "CONCURRENT_STATUS_CHANGE",
          "Order status changed concurrently; refresh and retry."
        );
      }
    }

    const [updated] = await ctx.db
      .select()
      .from(schema.orders)
      .where(eq(schema.orders.id, orderId))
      .limit(1);

    return {
      order: updated ? mapOrderRowsToComposite(updated, latest, count) : null,
      storageMode: "d1",
    };
  }

  // Explicit local fallback
  const store = getFallbackStore();
  const entry = store.orders.get(orderId);
  if (!entry) return { order: null, storageMode: "fallback" };

  const currentStatus = entry.order.status;
  const latest =
    entry.approvals.length > 0
      ? entry.approvals[entry.approvals.length - 1]
      : null;

  if (currentStatus === nextStatus) {
    return { order: toOrderWithApproval(entry), storageMode: "fallback" };
  }
  if (currentStatus === "shipped" || currentStatus === "cancelled") {
    throw new DomainError(
      409,
      "ORDER_TERMINAL",
      `Order ${entry.order.orderNumber} is already "${currentStatus}" and cannot be changed.`
    );
  }

  if (nextStatus === "cancelled") {
    entry.order.status = "cancelled";
    entry.order.updatedAt = now;
    const prod = store.products.get(entry.order.productSlug);
    if (prod) {
      prod.stockCount += entry.order.quantity;
      prod.updatedAt = now;
    }
  } else if (nextStatus === "paid_awaiting_video") {
    if (currentStatus !== "pending_payment") {
      throw new DomainError(
        409,
        "INVALID_STATUS_TRANSITION",
        'Can only move from "pending_payment" to "paid_awaiting_video".'
      );
    }
    entry.order.status = "paid_awaiting_video";
    entry.order.updatedAt = now;
  } else if (nextStatus === "video_ready") {
    if (currentStatus !== "paid_awaiting_video") {
      throw new DomainError(
        409,
        "INVALID_STATUS_TRANSITION",
        'Order must be "paid_awaiting_video" before marking "video_ready".'
      );
    }
    if (!latest?.r2ObjectKey || latest.approvedAt) {
      throw new DomainError(
        409,
        "VIDEO_NOT_READY",
        "Upload and attach an unapproved inspection video in R2 before marking video_ready."
      );
    }
    const r2Check = await verifyInspectionVideoInR2(
      ctx.env.MEDIA,
      orderId,
      latest.r2ObjectKey
    );
    if (!r2Check.ok) {
      throw new DomainError(409, "R2_VIDEO_MISSING", r2Check.reason);
    }
    entry.order.status = "video_ready";
    entry.order.updatedAt = now;
  } else if (nextStatus === "shipped") {
    if (currentStatus !== "approved_to_ship") {
      throw new DomainError(
        409,
        "APPROVAL_REQUIRED",
        'Order must be buyer-approved ("approved_to_ship") before marking shipped.'
      );
    }
    if (!latest?.approvedAt || !latest.r2ObjectKey) {
      throw new DomainError(
        409,
        "APPROVAL_EVIDENCE_MISSING",
        "Cannot mark shipped without a signed buyer approval record and verified inspection video."
      );
    }
    entry.order.status = "shipped";
    entry.order.updatedAt = now;
  }

  return { order: toOrderWithApproval(entry), storageMode: "fallback" };
}

export interface AttachInspectionVideoInput {
  orderId: string;
  r2ObjectKey?: string | null;
  lotScaleWeightKg?: number | null;
  pieceCountVerified?: number | null;
  videoNotes?: string | null;
  videoPosterUrl?: string | null;
  /**
   * Required when replacing an already-approved video: preserves the original
   * approved video_approvals record untouched and creates a new pending approval token.
   */
  replaceApprovedVideo?: boolean;
}

export interface AttachInspectionVideoResult {
  order: OrderWithApproval | null;
  videoReady: boolean;
  shouldNotifyReady: boolean;
  replacedApprovedRecord: boolean;
  storageMode: StorageMode;
}

export async function attachInspectionVideo(
  input: AttachInspectionVideoInput
): Promise<AttachInspectionVideoResult> {
  const ctx = await requireStorage();
  const now = uniqueIsoTimestamp();
  const providedKey =
    typeof input.r2ObjectKey === "string" && input.r2ObjectKey.trim().length > 0
      ? input.r2ObjectKey.trim()
      : null;

  if (ctx.kind === "d1") {
    const orderRows = await ctx.db
      .select()
      .from(schema.orders)
      .where(eq(schema.orders.id, input.orderId))
      .limit(1);

    if (orderRows.length === 0) {
      return {
        order: null,
        videoReady: false,
        shouldNotifyReady: false,
        replacedApprovedRecord: false,
        storageMode: "d1",
      };
    }

    const existingOrder = orderRows[0];
    const orderStatus = existingOrder.status as OrderStatus;

    if (
      orderStatus === "pending_payment" ||
      orderStatus === "cancelled" ||
      orderStatus === "shipped"
    ) {
      throw new DomainError(
        409,
        "INVALID_ORDER_STATUS",
        orderStatus === "pending_payment"
          ? "Order must be paid before attaching inspection evidence or marking video ready."
          : `Inspection records cannot be modified for orders in status "${orderStatus}".`
      );
    }

    const { latest: currentApproval } = await getLatestApprovalForOrderD1(
      ctx.d1,
      input.orderId
    );

    // Post-approval locking (Finding 4): never mutate an already-approved record
    if (currentApproval?.approvedAt || orderStatus === "approved_to_ship") {
      if (!input.replaceApprovedVideo) {
        throw new DomainError(
          409,
          "APPROVAL_LOCKED",
          "Inspection video, scale weight, and piece count are locked after buyer sign-off. Upload a new video with replaceApprovedVideo=true to issue a fresh approval request while preserving the original audit record."
        );
      }

      if (!providedKey) {
        throw new DomainError(
          400,
          "NEW_VIDEO_REQUIRED",
          "Replacing an approved inspection video requires uploading a new video to R2."
        );
      }

      if (currentApproval?.r2ObjectKey && providedKey === currentApproval.r2ObjectKey) {
        throw new DomainError(
          400,
          "SAME_VIDEO_KEY",
          "Upload a new inspection video file before replacing the previously approved video."
        );
      }

      const r2Check = await verifyInspectionVideoInR2(
        ctx.env.MEDIA,
        input.orderId,
        providedKey
      );
      if (!r2Check.ok) {
        throw new DomainError(409, "R2_VIDEO_MISSING", r2Check.reason);
      }

      const newApprovalId = `appr-${crypto.randomUUID()}`;
      const newToken = generateApprovalToken();
      const posterUrl =
        input.videoPosterUrl ??
        currentApproval?.videoPosterUrl ??
        "/images/inspection-video-still.jpg";
      const nextWeight =
        input.lotScaleWeightKg !== undefined
          ? input.lotScaleWeightKg
          : (currentApproval?.lotScaleWeightKg ?? null);
      const nextPieces =
        input.pieceCountVerified !== undefined
          ? input.pieceCountVerified
          : (currentApproval?.pieceCountVerified ?? null);
      const nextNotes =
        input.videoNotes !== undefined
          ? input.videoNotes
          : (currentApproval?.videoNotes ?? null);

      const batchRes = await ctx.d1.batch([
        ctx.d1
          .prepare(
            `INSERT INTO video_approvals (
               id, order_id, token, r2_object_key, video_poster_url, video_notes,
               lot_scale_weight_kg, piece_count_verified, approved_at, approved_ip,
               approved_user_agent, created_at
             )
             SELECT ?, o.id, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?
             FROM orders o
             WHERE o.id = ? AND o.status = 'approved_to_ship'`
          )
          .bind(
            newApprovalId,
            newToken,
            providedKey,
            posterUrl,
            nextNotes,
            nextWeight,
            nextPieces,
            now,
            input.orderId
          ),
        ctx.d1
          .prepare(
            `UPDATE orders
             SET status = 'video_ready', updated_at = ?
             WHERE id = ? AND status = 'approved_to_ship'
               AND EXISTS (SELECT 1 FROM video_approvals WHERE id = ?)`
          )
          .bind(now, input.orderId, newApprovalId),
      ]);

      if (
        (batchRes[0]?.meta?.changes ?? 0) !== 1 ||
        (batchRes[1]?.meta?.changes ?? 0) !== 1
      ) {
        throw new DomainError(
          409,
          "CONCURRENT_STATUS_CHANGE",
          "Unable to replace approved video because order status changed concurrently."
        );
      }

      const [updatedOrder] = await ctx.db
        .select()
        .from(schema.orders)
        .where(eq(schema.orders.id, input.orderId))
        .limit(1);
      const { latest, count } = await getLatestApprovalForOrderD1(
        ctx.d1,
        input.orderId
      );

      return {
        order: updatedOrder
          ? mapOrderRowsToComposite(updatedOrder, latest, count)
          : null,
        videoReady: true,
        shouldNotifyReady: true,
        replacedApprovedRecord: true,
        storageMode: "d1",
      };
    }

    // Unapproved paid order (paid_awaiting_video or video_ready)
    const effectiveKey = providedKey ?? currentApproval?.r2ObjectKey ?? null;

    if (effectiveKey) {
      const r2Check = await verifyInspectionVideoInR2(
        ctx.env.MEDIA,
        input.orderId,
        effectiveKey
      );
      if (!r2Check.ok) {
        throw new DomainError(409, "R2_VIDEO_MISSING", r2Check.reason);
      }
    }

    const nextWeight =
      input.lotScaleWeightKg !== undefined
        ? input.lotScaleWeightKg
        : (currentApproval?.lotScaleWeightKg ?? null);
    const nextPieces =
      input.pieceCountVerified !== undefined
        ? input.pieceCountVerified
        : (currentApproval?.pieceCountVerified ?? null);
    const nextNotes =
      input.videoNotes !== undefined
        ? input.videoNotes
        : (currentApproval?.videoNotes ?? null);
    const nextPoster =
      input.videoPosterUrl !== undefined && input.videoPosterUrl !== null
        ? input.videoPosterUrl
        : (currentApproval?.videoPosterUrl ?? "/images/inspection-video-still.jpg");

    const shouldBeVideoReady = Boolean(effectiveKey);
    const nextOrderStatus: OrderStatus = shouldBeVideoReady
      ? "video_ready"
      : "paid_awaiting_video";

    // Once published, each edit gets a distinct link. Only the latest row can sign.
    const publishRevision = Boolean(currentApproval?.r2ObjectKey);
    const revisionId = publishRevision || !currentApproval
      ? `appr-${crypto.randomUUID()}` : currentApproval.id;
    const latestId = `SELECT id FROM video_approvals
                      WHERE order_id = ? ORDER BY rowid DESC LIMIT 1`;
    const writable = `SELECT 1 FROM orders WHERE id = ?
                      AND status IN ('paid_awaiting_video', 'video_ready')`;
    const writeEvidence = currentApproval && !publishRevision
      ? ctx.d1.prepare(
          `UPDATE video_approvals SET r2_object_key = ?, lot_scale_weight_kg = ?,
             piece_count_verified = ?, video_notes = ?, video_poster_url = ?
           WHERE id = ? AND approved_at IS NULL AND r2_object_key IS NULL
             AND EXISTS (${writable})`
        ).bind(effectiveKey, nextWeight, nextPieces, nextNotes, nextPoster,
               revisionId, input.orderId)
      : ctx.d1.prepare(
          `INSERT INTO video_approvals (
             id, order_id, token, r2_object_key, video_poster_url, video_notes,
             lot_scale_weight_kg, piece_count_verified, created_at
           ) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?
             WHERE EXISTS (${writable}) AND (${latestId}) IS ?`
        ).bind(revisionId, input.orderId, generateApprovalToken(), effectiveKey,
               nextPoster, nextNotes, nextWeight, nextPieces, now, input.orderId,
               input.orderId, currentApproval?.id ?? null);
    const results = await ctx.d1.batch([
      writeEvidence,
      ctx.d1.prepare(
        `UPDATE orders SET status = ?, updated_at = ?
         WHERE id = ? AND (${latestId}) = ?
           AND status IN ('paid_awaiting_video', 'video_ready')
           AND EXISTS (SELECT 1 FROM video_approvals WHERE id = ? AND r2_object_key IS ?)`
      ).bind(nextOrderStatus, now, input.orderId, input.orderId, revisionId, revisionId, effectiveKey),
    ]);
    if (results.some((result) => result.meta?.changes !== 1)) {
      throw new DomainError(409, "APPROVAL_CONFLICT", "Refresh before editing this inspection.");
    }

    const [updatedOrder] = await ctx.db
      .select()
      .from(schema.orders)
      .where(eq(schema.orders.id, input.orderId))
      .limit(1);
    const { latest, count } = await getLatestApprovalForOrderD1(
      ctx.d1,
      input.orderId
    );

    return {
      order: updatedOrder
        ? mapOrderRowsToComposite(updatedOrder, latest, count)
        : null,
      videoReady: shouldBeVideoReady,
      shouldNotifyReady: shouldBeVideoReady,
      replacedApprovedRecord: false,
      storageMode: "d1",
    };
  }

  // Explicit local fallback store (enforces exact same rules!)
  const store = getFallbackStore();
  const entry = store.orders.get(input.orderId);
  if (!entry) {
    return {
      order: null,
      videoReady: false,
      shouldNotifyReady: false,
      replacedApprovedRecord: false,
      storageMode: "fallback",
    };
  }

  const orderStatus = entry.order.status;
  if (
    orderStatus === "pending_payment" ||
    orderStatus === "cancelled" ||
    orderStatus === "shipped"
  ) {
    throw new DomainError(
      409,
      "INVALID_ORDER_STATUS",
      orderStatus === "pending_payment"
        ? "Order must be paid before attaching inspection evidence or marking video ready."
        : `Inspection records cannot be modified for orders in status "${orderStatus}".`
    );
  }

  const currentApproval =
    entry.approvals.length > 0
      ? entry.approvals[entry.approvals.length - 1]
      : null;

  if (currentApproval?.approvedAt || orderStatus === "approved_to_ship") {
    if (!input.replaceApprovedVideo) {
      throw new DomainError(
        409,
        "APPROVAL_LOCKED",
        "Inspection video, scale weight, and piece count are locked after buyer sign-off. Upload a new video with replaceApprovedVideo=true to issue a fresh approval request while preserving the original audit record."
      );
    }
    if (!providedKey) {
      throw new DomainError(
        400,
        "NEW_VIDEO_REQUIRED",
        "Replacing an approved inspection video requires uploading a new video to R2."
      );
    }
    if (currentApproval?.r2ObjectKey && providedKey === currentApproval.r2ObjectKey) {
      throw new DomainError(
        400,
        "SAME_VIDEO_KEY",
        "Upload a new inspection video file before replacing the previously approved video."
      );
    }
    const r2Check = await verifyInspectionVideoInR2(
      ctx.env.MEDIA,
      input.orderId,
      providedKey
    );
    if (!r2Check.ok) {
      throw new DomainError(409, "R2_VIDEO_MISSING", r2Check.reason);
    }

    const newToken = generateApprovalToken();
    const newApproval: VideoApprovalRecord = {
      id: `appr-${crypto.randomUUID()}`,
      token: newToken,
      r2ObjectKey: providedKey,
      videoPosterUrl:
        input.videoPosterUrl ??
        currentApproval?.videoPosterUrl ??
        "/images/inspection-video-still.jpg",
      videoNotes:
        input.videoNotes !== undefined
          ? input.videoNotes
          : (currentApproval?.videoNotes ?? null),
      lotScaleWeightKg:
        input.lotScaleWeightKg !== undefined
          ? input.lotScaleWeightKg
          : (currentApproval?.lotScaleWeightKg ?? null),
      pieceCountVerified:
        input.pieceCountVerified !== undefined
          ? input.pieceCountVerified
          : (currentApproval?.pieceCountVerified ?? null),
      approvedAt: null,
      approvedIp: null,
      approvedUserAgent: null,
      createdAt: now,
    };

    entry.approvals.push(newApproval);
    store.approvalTokenToOrderId.set(newToken, entry.order.id);
    entry.order.status = "video_ready";
    entry.order.updatedAt = now;

    return {
      order: toOrderWithApproval(entry),
      videoReady: true,
      shouldNotifyReady: true,
      replacedApprovedRecord: true,
      storageMode: "fallback",
    };
  }

  const effectiveKey = providedKey ?? currentApproval?.r2ObjectKey ?? null;

  if (effectiveKey) {
    const r2Check = await verifyInspectionVideoInR2(
      ctx.env.MEDIA,
      input.orderId,
      effectiveKey
    );
    if (!r2Check.ok) {
      throw new DomainError(409, "R2_VIDEO_MISSING", r2Check.reason);
    }
  }

  if (entry.order.status !== orderStatus || entry.approvals.at(-1) !== (currentApproval ?? undefined)) {
    throw new DomainError(409, "APPROVAL_CONFLICT", "Refresh before editing this inspection.");
  }
  if (!currentApproval || currentApproval.r2ObjectKey) {
    const token = generateApprovalToken();
    const created: VideoApprovalRecord = {
      id: `appr-${crypto.randomUUID()}`,
      token,
      r2ObjectKey: effectiveKey,
      videoPosterUrl:
        input.videoPosterUrl ?? currentApproval?.videoPosterUrl ?? "/images/inspection-video-still.jpg",
      videoNotes: input.videoNotes === undefined ? currentApproval?.videoNotes ?? null : input.videoNotes,
      lotScaleWeightKg: input.lotScaleWeightKg ?? currentApproval?.lotScaleWeightKg ?? null,
      pieceCountVerified: input.pieceCountVerified ?? currentApproval?.pieceCountVerified ?? null,
      approvedAt: null,
      approvedIp: null,
      approvedUserAgent: null,
      createdAt: now,
    };
    entry.approvals.push(created);
    store.approvalTokenToOrderId.set(token, entry.order.id);
  } else {
    currentApproval.r2ObjectKey = effectiveKey;
    if (input.lotScaleWeightKg !== undefined) {
      currentApproval.lotScaleWeightKg = input.lotScaleWeightKg;
    }
    if (input.pieceCountVerified !== undefined) {
      currentApproval.pieceCountVerified = input.pieceCountVerified;
    }
    if (input.videoNotes !== undefined) {
      currentApproval.videoNotes = input.videoNotes;
    }
    if (input.videoPosterUrl) {
      currentApproval.videoPosterUrl = input.videoPosterUrl;
    }
  }

  const shouldBeVideoReady = Boolean(effectiveKey);
  entry.order.status = shouldBeVideoReady ? "video_ready" : "paid_awaiting_video";
  entry.order.updatedAt = now;

  return {
    order: toOrderWithApproval(entry),
    videoReady: shouldBeVideoReady,
    shouldNotifyReady: shouldBeVideoReady,
    replacedApprovedRecord: false,
    storageMode: "fallback",
  };
}

export async function getApprovalByToken(token: string): Promise<{
  approval: ApprovalPortalPayload | null;
  r2ObjectKey: string | null;
  orderEmail: string | null;
  isLatest: boolean;
  storageMode: StorageMode;
}> {
  const ctx = await requireStorage();

  if (ctx.kind === "d1") {
    const approvalRows = await ctx.db
      .select()
      .from(schema.videoApprovals)
      .where(eq(schema.videoApprovals.token, token))
      .limit(1);

    if (approvalRows.length === 0) {
      return {
        approval: null,
        r2ObjectKey: null,
        orderEmail: null,
        isLatest: false,
        storageMode: "d1",
      };
    }

    const approvalRow = approvalRows[0];
    const orderRows = await ctx.db
      .select()
      .from(schema.orders)
      .where(eq(schema.orders.id, approvalRow.orderId))
      .limit(1);

    if (orderRows.length === 0) {
      return {
        approval: null,
        r2ObjectKey: null,
        orderEmail: null,
        isLatest: false,
        storageMode: "d1",
      };
    }

    const { latest, count } = await getLatestApprovalForOrderD1(
      ctx.d1,
      approvalRow.orderId
    );
    const record: VideoApprovalRecord = {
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
    };
    const composite = mapOrderRowsToComposite(orderRows[0], record, count);

    return {
      approval: buildApprovalPayload(composite, record),
      r2ObjectKey: record.r2ObjectKey,
      orderEmail: composite.buyerEmail,
      isLatest: latest?.id === record.id,
      storageMode: "d1",
    };
  }

  const store = getFallbackStore();
  const orderId = store.approvalTokenToOrderId.get(token);
  if (!orderId) {
    return {
      approval: null,
      r2ObjectKey: null,
      orderEmail: null,
      isLatest: false,
      storageMode: "fallback",
    };
  }
  const entry = store.orders.get(orderId);
  if (!entry) {
    return {
      approval: null,
      r2ObjectKey: null,
      orderEmail: null,
      isLatest: false,
      storageMode: "fallback",
    };
  }

  const matched = entry.approvals.find((a) => a.token === token);
  if (!matched) {
    return {
      approval: null,
      r2ObjectKey: null,
      orderEmail: null,
      isLatest: false,
      storageMode: "fallback",
    };
  }

  const latest = entry.approvals[entry.approvals.length - 1];
  const composite = toOrderWithApproval(entry);
  return {
    approval: buildApprovalPayload(composite, matched),
    r2ObjectKey: matched.r2ObjectKey,
    orderEmail: entry.order.buyerEmail,
    isLatest: latest?.id === matched.id,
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
  const ctx = await requireStorage();
  const now = uniqueIsoTimestamp();

  if (ctx.kind === "d1") {
    const approvalRows = await ctx.db
      .select()
      .from(schema.videoApprovals)
      .where(eq(schema.videoApprovals.token, input.token))
      .limit(1);

    if (approvalRows.length === 0) {
      return {
        approval: null,
        orderEmail: null,
        alreadyApproved: false,
        storageMode: "d1",
      };
    }

    const approvalRow = approvalRows[0];
    const orderRows = await ctx.db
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

    const orderRow = orderRows[0];
    const { latest, count } = await getLatestApprovalForOrderD1(
      ctx.d1,
      approvalRow.orderId
    );
    const currentRecord: VideoApprovalRecord = {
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
    };

    if (latest?.id !== approvalRow.id) {
      throw new DomainError(
        409,
        "APPROVAL_SUPERSEDED",
        "This inspection link has been superseded by a newer video upload. Open the latest link sent to your WhatsApp or email."
      );
    }

    if (approvalRow.approvedAt) {
      const existingComposite = mapOrderRowsToComposite(
        orderRow,
        currentRecord,
        count
      );
      return {
        approval: buildApprovalPayload(existingComposite, currentRecord),
        orderEmail: existingComposite.buyerEmail,
        alreadyApproved: true,
        storageMode: "d1",
      };
    }

    if (orderRow.status !== "video_ready") {
      throw new DomainError(
        409,
        "ORDER_NOT_READY_FOR_APPROVAL",
        orderRow.status === "pending_payment"
          ? "Payment must settle before this lot can be approved for dispatch."
          : orderRow.status === "cancelled"
            ? "Cancelled orders cannot be approved for dispatch."
            : "This lot is not ready for pre-shipment sign-off yet."
      );
    }

    if (!approvalRow.r2ObjectKey || approvalRow.r2ObjectKey.trim().length === 0) {
      throw new DomainError(
        409,
        "VIDEO_NOT_UPLOADED",
        "Pre-shipment inspection video has not been uploaded yet."
      );
    }

    const r2Check = await verifyInspectionVideoInR2(
      ctx.env.MEDIA,
      orderRow.id,
      approvalRow.r2ObjectKey
    );
    if (!r2Check.ok) {
      throw new DomainError(409, "R2_VIDEO_MISSING", r2Check.reason);
    }

    // Atomic conditional D1 batch: approval record + order status update succeed or roll back together
    const batchRes = await ctx.d1.batch([
      ctx.d1
        .prepare(
          `UPDATE video_approvals
           SET approved_at = ?, approved_ip = ?, approved_user_agent = ?
           WHERE id = ?
             AND approved_at IS NULL
             AND id = (SELECT id FROM video_approvals WHERE order_id = ? ORDER BY rowid DESC LIMIT 1)
             AND r2_object_key IS NOT NULL
             AND trim(r2_object_key) != ''
             AND EXISTS (
               SELECT 1 FROM orders o
               WHERE o.id = video_approvals.order_id
                 AND o.status = 'video_ready'
             )`
        )
        .bind(now, input.ip, input.userAgent, approvalRow.id, orderRow.id),
      ctx.d1
        .prepare(
          `UPDATE orders
           SET status = 'approved_to_ship', updated_at = ?
           WHERE id = ?
             AND status = 'video_ready'
             AND EXISTS (
               SELECT 1 FROM video_approvals va
               WHERE va.id = ?
                 AND va.order_id = orders.id
                 AND va.approved_at = ?
             )`
        )
        .bind(now, orderRow.id, approvalRow.id, now),
    ]);

    const approvalUpdated = (batchRes[0]?.meta?.changes ?? 0) === 1;
    const orderUpdated = (batchRes[1]?.meta?.changes ?? 0) === 1;

    if (!approvalUpdated || !orderUpdated) {
      // Re-read to handle idempotent concurrent double-submit cleanly
      const [refetchedApproval] = await ctx.db
        .select()
        .from(schema.videoApprovals)
        .where(eq(schema.videoApprovals.id, approvalRow.id))
        .limit(1);
      const [refetchedOrder] = await ctx.db
        .select()
        .from(schema.orders)
        .where(eq(schema.orders.id, orderRow.id))
        .limit(1);

      if (refetchedApproval?.approvedAt && refetchedOrder) {
        const refRecord: VideoApprovalRecord = {
          id: refetchedApproval.id,
          token: refetchedApproval.token,
          r2ObjectKey: refetchedApproval.r2ObjectKey,
          videoPosterUrl: refetchedApproval.videoPosterUrl,
          videoNotes: refetchedApproval.videoNotes,
          lotScaleWeightKg: refetchedApproval.lotScaleWeightKg,
          pieceCountVerified: refetchedApproval.pieceCountVerified,
          approvedAt: refetchedApproval.approvedAt,
          approvedIp: refetchedApproval.approvedIp,
          approvedUserAgent: refetchedApproval.approvedUserAgent,
          createdAt: refetchedApproval.createdAt,
        };
        const composite = mapOrderRowsToComposite(
          refetchedOrder,
          refRecord,
          count
        );
        return {
          approval: buildApprovalPayload(composite, refRecord),
          orderEmail: composite.buyerEmail,
          alreadyApproved: true,
          storageMode: "d1",
        };
      }

      throw new DomainError(
        409,
        "APPROVAL_CONFLICT",
        "Unable to complete pre-shipment sign-off because order or video state changed."
      );
    }

    const updatedRecord: VideoApprovalRecord = {
      ...currentRecord,
      approvedAt: now,
      approvedIp: input.ip,
      approvedUserAgent: input.userAgent,
    };
    const updatedOrder: schema.OrderRow = {
      ...orderRow,
      status: "approved_to_ship",
      updatedAt: now,
    };
    const composite = mapOrderRowsToComposite(
      updatedOrder,
      updatedRecord,
      count
    );

    return {
      approval: buildApprovalPayload(composite, updatedRecord),
      orderEmail: composite.buyerEmail,
      alreadyApproved: false,
      storageMode: "d1",
    };
  }

  // Explicit local fallback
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
  const entry = store.orders.get(orderId);
  if (!entry) {
    return {
      approval: null,
      orderEmail: null,
      alreadyApproved: false,
      storageMode: "fallback",
    };
  }

  const matched = entry.approvals.find((a) => a.token === input.token);
  if (!matched) {
    return {
      approval: null,
      orderEmail: null,
      alreadyApproved: false,
      storageMode: "fallback",
    };
  }

  const latest = entry.approvals[entry.approvals.length - 1];
  if (latest?.id !== matched.id) {
    throw new DomainError(
      409,
      "APPROVAL_SUPERSEDED",
      "This inspection link has been superseded by a newer video upload."
    );
  }

  if (matched.approvedAt) {
    return {
      approval: buildApprovalPayload(toOrderWithApproval(entry), matched),
      orderEmail: entry.order.buyerEmail,
      alreadyApproved: true,
      storageMode: "fallback",
    };
  }

  if (entry.order.status !== "video_ready") {
    throw new DomainError(
      409,
      "ORDER_NOT_READY_FOR_APPROVAL",
      entry.order.status === "pending_payment"
        ? "Payment must settle before this lot can be approved for dispatch."
        : entry.order.status === "cancelled"
          ? "Cancelled orders cannot be approved for dispatch."
          : "This lot is not ready for pre-shipment sign-off yet."
    );
  }

  if (!matched.r2ObjectKey || matched.r2ObjectKey.trim().length === 0) {
    throw new DomainError(
      409,
      "VIDEO_NOT_UPLOADED",
      "Pre-shipment inspection video has not been uploaded yet."
    );
  }

  const r2Check = await verifyInspectionVideoInR2(
    ctx.env.MEDIA,
    entry.order.id,
    matched.r2ObjectKey
  );
  if (!r2Check.ok) {
    throw new DomainError(409, "R2_VIDEO_MISSING", r2Check.reason);
  }

  if (entry.approvals.at(-1) !== matched || entry.order.status !== "video_ready") {
    throw new DomainError(409, "APPROVAL_CONFLICT", "Open the latest inspection link.");
  }
  matched.approvedAt = now;
  matched.approvedIp = input.ip;
  matched.approvedUserAgent = input.userAgent;
  entry.order.status = "approved_to_ship";
  entry.order.updatedAt = now;

  return {
    approval: buildApprovalPayload(toOrderWithApproval(entry), matched),
    orderEmail: entry.order.buyerEmail,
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
  const ctx = await requireStorage();
  const now = uniqueIsoTimestamp();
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

  if (ctx.kind === "d1") {
    await ctx.db.insert(schema.bulkInquiries).values({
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
  }

  const store = getFallbackStore();
  store.inquiries.set(record.id, record);
  return { inquiry: record, storageMode: "fallback" };
}

export async function listBulkInquiries(): Promise<{
  items: BulkInquiryRecord[];
  storageMode: StorageMode;
}> {
  const ctx = await requireStorage();
  if (ctx.kind === "d1") {
    const rows = await ctx.db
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
  const ctx = await requireStorage();
  if (ctx.kind === "d1") {
    await ctx.db
      .update(schema.bulkInquiries)
      .set({ status })
      .where(eq(schema.bulkInquiries.id, id));
    const rows = await ctx.db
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
  }

  const store = getFallbackStore();
  const target = store.inquiries.get(id);
  if (!target) return { inquiry: null, storageMode: "fallback" };
  target.status = status;
  return { inquiry: target, storageMode: "fallback" };
}

import { AdminUiPlugin } from "@vendure/admin-ui-plugin";
import { AssetServerPlugin } from "@vendure/asset-server-plugin";
import {
  DefaultJobQueuePlugin,
  DefaultSearchPlugin,
  LanguageCode,
  VendureConfig,
  defaultFulfillmentProcess,
  defaultOrderProcess,
  defaultShippingCalculator,
  defaultShippingEligibilityChecker,
  dummyPaymentHandler,
} from "@vendure/core";
import path from "node:path";
import {
  baleInspectionFulfillmentProcess,
  baleInspectionOrderProcess,
} from "./plugins/bale-inspection/bale-inspection.process";
import { BaleInspectionPlugin } from "./plugins/bale-inspection/bale-inspection.plugin";
import { oceanpaymentHandler } from "./plugins/oceanpayment/oceanpayment.handler";
import { OceanpaymentPlugin } from "./plugins/oceanpayment/oceanpayment.plugin";
import { ResendEmailPlugin } from "./plugins/resend-email/resend-email.plugin";
import { MarketAwareTaxLineCalculationStrategy } from "./plugins/zip-freight-tax/market-tax.strategy";
import { ZipFreightTaxPlugin } from "./plugins/zip-freight-tax/zip-freight-tax.plugin";
import {
  zipDestinationEligibilityChecker,
  zipForwarderShippingCalculator,
} from "./plugins/zip-freight-tax/zip-shipping.calculator";

export const DEV_PLACEHOLDER_SECRETS = new Set([
  "superadmin",
  "dev-only-change-in-railway",
  "replace-with-64-char-random-hex",
  "change-me-strong-password",
]);

/**
 * Fails closed at startup in production if required database, admin, or cookie
 * secrets are missing or still set to development placeholders.
 */
export function assertProductionConfig(
  env: Record<string, string | undefined> = process.env
): void {
  const isProd = env.APP_ENV === "prod" || env.NODE_ENV === "production";
  if (!isProd) return;

  const missing: string[] = [];
  const checkRequired = (key: string) => {
    const val = env[key]?.trim() ?? "";
    if (!val || DEV_PLACEHOLDER_SECRETS.has(val)) {
      missing.push(key);
    }
  };

  checkRequired("DATABASE_URL");
  checkRequired("SUPERADMIN_USERNAME");
  checkRequired("SUPERADMIN_PASSWORD");
  checkRequired("COOKIE_SECRET");

  if ((env.COOKIE_SECRET?.trim().length ?? 0) < 32) {
    missing.push("COOKIE_SECRET (min 32 chars)");
  }

  if (missing.length > 0) {
    throw new Error(
      `Refusing to start Vendure in production with missing or placeholder configuration: ${missing.join(", ")}`
    );
  }
}

assertProductionConfig(process.env);

const IS_PROD =
  process.env.APP_ENV === "prod" || process.env.NODE_ENV === "production";
const PORT = Number.parseInt(process.env.PORT || "3000", 10);

const corsOrigins = (
  process.env.CORS_ORIGINS ||
  "http://localhost:3000,https://realismthriftglobal.com,https://preview.realismthriftglobal.com"
)
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

// Live Oceanpayment handler stays isolated behind explicit OCEANPAYMENT_ENABLED=true
const paymentHandlers = IS_PROD
  ? process.env.OCEANPAYMENT_ENABLED === "true"
    ? [oceanpaymentHandler]
    : []
  : [dummyPaymentHandler, oceanpaymentHandler];

const dbSslConfig =
  process.env.DATABASE_SSL === "true"
    ? {
        ssl: {
          rejectUnauthorized:
            process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== "false",
        },
      }
    : {};

export const config: VendureConfig = {
  apiOptions: {
    port: PORT,
    adminApiPath: "admin-api",
    shopApiPath: "shop-api",
    cors: {
      origin: corsOrigins,
      credentials: true,
    },
    ...(IS_PROD
      ? {
          adminApiPlayground: false,
          shopApiPlayground: false,
          adminApiDebug: false,
          shopApiDebug: false,
        }
      : {
          adminApiPlayground: true,
          shopApiPlayground: true,
          adminApiDebug: true,
          shopApiDebug: true,
        }),
  },
  authOptions: {
    tokenMethod: ["bearer", "cookie"],
    superadminCredentials: {
      identifier: process.env.SUPERADMIN_USERNAME || "superadmin",
      password: process.env.SUPERADMIN_PASSWORD || "superadmin",
    },
    cookieOptions: {
      secret: process.env.COOKIE_SECRET || "dev-only-change-in-railway",
      httpOnly: true,
      sameSite: "lax",
      secure: IS_PROD,
    },
  },
  dbConnectionOptions: {
    type: "postgres",
    url:
      process.env.DATABASE_URL ||
      "postgres://postgres:postgres@localhost:5432/realismthrift",
    synchronize: !IS_PROD && process.env.DB_SYNCHRONIZE === "true",
    migrations: [path.join(__dirname, "./migrations/*.+(js|ts)")],
    logging: false,
    ...dbSslConfig,
  },
  paymentOptions: {
    paymentMethodHandlers: paymentHandlers,
  },
  shippingOptions: {
    shippingEligibilityCheckers: [
      defaultShippingEligibilityChecker,
      zipDestinationEligibilityChecker,
    ],
    shippingCalculators: [
      defaultShippingCalculator,
      zipForwarderShippingCalculator,
    ],
    process: [defaultFulfillmentProcess, baleInspectionFulfillmentProcess],
  },
  taxOptions: {
    taxLineCalculationStrategy: new MarketAwareTaxLineCalculationStrategy(),
  },
  orderOptions: {
    process: [defaultOrderProcess, baleInspectionOrderProcess],
  },
  customFields: {
    ProductVariant: [
      {
        name: "baleCategory",
        type: "string",
        nullable: true,
        label: [{ languageCode: LanguageCode.en, value: "Pack collection" }],
      },
      {
        name: "defectNotes",
        type: "text",
        nullable: true,
        label: [{ languageCode: LanguageCode.en, value: "Public wear & defect notes" }],
      },
      {
        name: "weightKg",
        min: 15,
        max: 45,
        type: "float",
        defaultValue: 18,
        label: [{ languageCode: LanguageCode.en, value: "Bale weight (kg)" }],
      },
      {
        name: "pieceCountMin",
        min: 1,
        type: "int",
        defaultValue: 24,
        label: [{ languageCode: LanguageCode.en, value: "Min estimated pieces" }],
      },
      {
        name: "pieceCountMax",
        min: 1,
        type: "int",
        defaultValue: 30,
        label: [{ languageCode: LanguageCode.en, value: "Max estimated pieces" }],
      },
      {
        name: "grade",
        type: "string",
        defaultValue: "Grade A",
        label: [{ languageCode: LanguageCode.en, value: "Grading tier" }],
      },
      {
        name: "hsCode",
        type: "string",
        defaultValue: "6309.00",
        label: [{ languageCode: LanguageCode.en, value: "Customs HS Code" }],
      },
      {
        name: "countryOfOrigin",
        type: "string",
        defaultValue: "Mixed / Verify per lot",
        label: [{ languageCode: LanguageCode.en, value: "Origin declaration" }],
      },
      {
        name: "customsDescription",
        type: "string",
        defaultValue: "Sorted secondhand vintage garments",
        label: [{ languageCode: LanguageCode.en, value: "Customs description" }],
      },
    ],
    Order: [
      {
        name: "buyerWhatsapp",
        type: "string",
        nullable: true,
        public: true,
        label: [{ languageCode: LanguageCode.en, value: "Buyer WhatsApp" }],
      },
      {
        name: "packingNotes",
        type: "text",
        nullable: true,
        public: true,
        label: [{ languageCode: LanguageCode.en, value: "Sorting & ratio notes" }],
      },
      {
        name: "vatEoriNumber",
        type: "string",
        nullable: true,
        public: true,
        label: [{ languageCode: LanguageCode.en, value: "Business VAT / EORI (optional)" }],
      },
    ],
  },
  plugins: [
    AssetServerPlugin.init({
      route: "assets",
      assetUploadDir: path.join(__dirname, "../static/assets"),
      assetUrlPrefix: process.env.R2_PUBLIC_ASSETS_CDN_URL
        ? `${process.env.R2_PUBLIC_ASSETS_CDN_URL.replace(/\/+$/, "")}/`
        : undefined,
    }),
    // PostgreSQL-backed job queue: zero Redis required for initial Railway deployment
    DefaultJobQueuePlugin.init({ useDatabaseForBuffer: true }),
    DefaultSearchPlugin.init({ bufferUpdates: false, indexStockStatus: true }),
    AdminUiPlugin.init({
      route: "admin",
      port: PORT + 2,
      adminUiConfig: {
        brand: "RealismThrift Global",
        hideVendureBranding: true,
        hideVersion: true,
      },
    }),
    ZipFreightTaxPlugin,
    BaleInspectionPlugin,
    OceanpaymentPlugin,
    ResendEmailPlugin,
  ],
};

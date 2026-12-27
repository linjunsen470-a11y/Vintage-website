import "reflect-metadata";
import {
  ChannelService,
  CountryService,
  CurrencyCode,
  LanguageCode,
  ProductService,
  ProductVariantService,
  RequestContextService,
  TaxCategoryService,
  TaxRateService,
  ZoneService,
  bootstrapWorker,
} from "@vendure/core";
import { SUPPORTED_MARKETS } from "../plugins/zip-freight-tax/rates-and-rules";
import { config } from "../vendure-config";

/**
 * Separated base product prices (freight removed so forwarder ZIP shipping is never double-charged).
 * Markets:
 * - US channel: USD, pricesIncludeTax = false (pre-tax)
 * - UK channel: GBP, pricesIncludeTax = true (20% UK VAT included)
 * - EU channel: EUR, pricesIncludeTax = true (local EU VAT included)
 */
const INITIAL_BALES = [
  { sku: "RTG-HD-18A", slug: "heavyweight-90s-hoodies-trial-18kg", title: "90s Heavyweight Pullover Hoodies (18 kg)", weightKg: 18, minPcs: 28, maxPcs: 34, grade: "Cream / Grade A", baseUsdCents: 21000, stock: 14 },
  { sku: "RTG-TR-20DK", slug: "double-knee-work-trousers-trial-20kg", title: "Double-Knee & Work Trousers (20 kg)", weightKg: 20, minPcs: 24, maxPcs: 30, grade: "Grade A/B", baseUsdCents: 22500, stock: 11 },
  { sku: "RTG-MX-15ST", slug: "shop-starter-split-hoodies-trousers-15kg", title: "Starter Split: Hoodies + Work Trousers (15 kg)", weightKg: 15, minPcs: 21, maxPcs: 26, grade: "Grade A", baseUsdCents: 19000, stock: 18 },
  { sku: "RTG-HD-25Z", slug: "y2k-zip-up-hoodies-style-25kg", title: "Y2K & 90s Full-Zip Hoodies (25 kg)", weightKg: 25, minPcs: 38, maxPcs: 46, grade: "Grade A", baseUsdCents: 28500, stock: 9 },
  { sku: "RTG-HD-25CL", slug: "collegiate-graphic-hoodies-style-25kg", title: "Collegiate & Athletic Graphic Hoodies (25 kg)", weightKg: 25, minPcs: 38, maxPcs: 45, grade: "Cream / Grade A", baseUsdCents: 29500, stock: 8 },
  { sku: "RTG-HD-25BK", slug: "blank-boxy-heavy-hoodies-style-25kg", title: "Washed Blank Boxy 450gsm Hoodies (25 kg)", weightKg: 25, minPcs: 36, maxPcs: 44, grade: "Cream / Grade A", baseUsdCents: 27500, stock: 12 },
  { sku: "RTG-TR-25DN", slug: "90s-loose-baggy-denim-style-25kg", title: "90s Loose & Baggy Indigo Denim (25 kg)", weightKg: 25, minPcs: 32, maxPcs: 38, grade: "Grade A", baseUsdCents: 26500, stock: 10 },
  { sku: "RTG-TR-25CG", slug: "military-fatigue-cargo-trousers-style-25kg", title: "Military Fatigue & Ripstop Cargos (25 kg)", weightKg: 25, minPcs: 34, maxPcs: 42, grade: "Grade A", baseUsdCents: 27000, stock: 7 },
  { sku: "RTG-TR-25CD", slug: "wide-wale-corduroy-trousers-style-25kg", title: "Wide-Wale Pleated Corduroy Trousers (25 kg)", weightKg: 25, minPcs: 36, maxPcs: 44, grade: "Cream / Grade A", baseUsdCents: 26000, stock: 9 },
  { sku: "RTG-HD-45CL", slug: "heavyweight-hoodies-standard-45kg", title: "Heavyweight Vintage Hoodies Bale (45 kg)", weightKg: 45, minPcs: 68, maxPcs: 82, grade: "Grade A", baseUsdCents: 44500, stock: 6 },
  { sku: "RTG-TR-45WK", slug: "carhartt-style-work-trousers-standard-45kg", title: "Heavy Canvas & Duck Work Trousers (45 kg)", weightKg: 45, minPcs: 54, maxPcs: 66, grade: "Grade A/B", baseUsdCents: 46000, stock: 5 },
  { sku: "RTG-TR-45DN", slug: "relaxed-vintage-denim-standard-45kg", title: "Relaxed & Carpenter Vintage Denim (45 kg)", weightKg: 45, minPcs: 58, maxPcs: 70, grade: "Grade A", baseUsdCents: 42500, stock: 8 },
];

async function seed() {
  const isProd =
    process.env.APP_ENV === "prod" || process.env.NODE_ENV === "production";
  const allowSync =
    process.env.ALLOW_SCHEMA_SYNC === "true" &&
    (!isProd || process.env.ALLOW_PROD_SCHEMA_SYNC === "true");

  const { app } = await bootstrapWorker({
    ...config,
    dbConnectionOptions: {
      ...config.dbConnectionOptions,
      synchronize: allowSync,
    },
  });

  const ctxService = app.get(RequestContextService);
  const ctx = await ctxService.create({ apiType: "admin" });

  const countryService = app.get(CountryService);
  const zoneService = app.get(ZoneService);
  const taxCategoryService = app.get(TaxCategoryService);
  const taxRateService = app.get(TaxRateService);
  const channelService = app.get(ChannelService);
  const productService = app.get(ProductService);
  const variantService = app.get(ProductVariantService);

  // 1. Ensure all 29 US/UK/EU countries exist
  const existingCountries = await countryService.findAll(ctx, { take: 300 });
  const countryIdByCode = new Map<string, string>();
  for (const c of existingCountries.items) {
    countryIdByCode.set(c.code.toUpperCase(), String(c.id));
  }
  for (const market of SUPPORTED_MARKETS) {
    if (!countryIdByCode.has(market.code)) {
      const created = await countryService.create(ctx, {
        code: market.code,
        enabled: true,
        translations: [{ languageCode: LanguageCode.en, name: market.name }],
      });
      countryIdByCode.set(market.code, String(created.id));
    }
  }

  // 2. Ensure US, UK, and EU zones exist
  const existingZones = await zoneService.findAll(ctx);
  const ensureZone = async (name: string, codes: string[]) => {
    const found = existingZones.items.find((z) => z.name === name);
    if (found) return found;
    return zoneService.create(ctx, {
      name,
      memberIds: codes
        .map((code) => countryIdByCode.get(code))
        .filter((id): id is string => Boolean(id)),
    });
  };

  const usZone = await ensureZone("United States", ["US"]);
  const ukZone = await ensureZone("United Kingdom", ["GB"]);
  const euZone = await ensureZone(
    "European Union (27 States)",
    SUPPORTED_MARKETS.filter((m) => m.zone === "EU").map((m) => m.code)
  );

  // 3. Tax category & default zone rates (UK 20% VAT, EU 20% baseline overridden per-country by strategy, US 0% default until nexus)
  const existingTaxCats = await taxCategoryService.findAll(ctx);
  const standardTaxCat =
    existingTaxCats.items[0] ??
    (await taxCategoryService.create(ctx, {
      name: "Standard Vintage Apparel",
      isDefault: true,
    }));

  const existingRates = await taxRateService.findAll(ctx);
  const ensureTaxRate = async (name: string, zoneId: string, value: number) => {
    if (existingRates.items.some((r) => r.name === name)) return;
    await taxRateService.create(ctx, {
      name,
      enabled: true,
      value,
      categoryId: standardTaxCat.id,
      zoneId,
    });
  };

  await ensureTaxRate("US Sales Tax (Pre-Tax)", String(usZone.id), 0);
  await ensureTaxRate("UK VAT (Included)", String(ukZone.id), 20);
  await ensureTaxRate("EU VAT (Included)", String(euZone.id), 20);

  // 4. Configure Default Channel (US USD pre-tax) + UK (GBP VAT-inclusive) + EU (EUR VAT-inclusive) channels
  const defaultChannel = await channelService.getDefaultChannel(ctx);
  await channelService.update(ctx, {
    id: defaultChannel.id,
    defaultCurrencyCode: CurrencyCode.USD,
    availableCurrencyCodes: [CurrencyCode.USD, CurrencyCode.GBP, CurrencyCode.EUR],
    pricesIncludeTax: false, // US default: pre-tax
    defaultTaxZoneId: usZone.id,
    defaultShippingZoneId: usZone.id,
  });

  const existingChannels = await channelService.findAll(ctx);
  const ensureMarketChannel = async (params: {
    code: string;
    token: string;
    currency: CurrencyCode;
    zoneId: string;
    pricesIncludeTax: boolean;
  }) => {
    if (existingChannels.items.some((c) => c.code === params.code)) return;
    await channelService.create(ctx, {
      code: params.code,
      token: params.token,
      defaultLanguageCode: LanguageCode.en,
      availableLanguageCodes: [LanguageCode.en],
      defaultCurrencyCode: params.currency,
      availableCurrencyCodes: [params.currency],
      pricesIncludeTax: params.pricesIncludeTax,
      defaultTaxZoneId: params.zoneId,
      defaultShippingZoneId: params.zoneId,
    });
  };

  await ensureMarketChannel({
    code: "uk-storefront",
    token: "realismthrift-uk",
    currency: CurrencyCode.GBP,
    zoneId: String(ukZone.id),
    pricesIncludeTax: true,
  });

  await ensureMarketChannel({
    code: "eu-storefront",
    token: "realismthrift-eu",
    currency: CurrencyCode.EUR,
    zoneId: String(euZone.id),
    pricesIncludeTax: true,
  });

  // 5. Idempotently seed the 12 vintage bales
  const existingProducts = await productService.findAll(ctx, { take: 100 });
  const existingSlugs = new Set<string>(
    existingProducts.items.map((p) => String(p.slug))
  );

  for (const bale of INITIAL_BALES) {
    if (existingSlugs.has(bale.slug)) continue;
    const product = await productService.create(ctx, {
      enabled: true,
      translations: [
        {
          languageCode: LanguageCode.en,
          name: bale.title,
          slug: bale.slug,
          description: `${bale.weightKg} kg graded vintage bale (${bale.minPcs}–${bale.maxPcs} est. pieces, ${bale.grade}). Filmed at our Guangzhou warehouse for your approval before shipping.`,
        },
      ],
    });
    await variantService.create(ctx, [
      {
        productId: product.id,
        sku: bale.sku,
        price: bale.baseUsdCents,
        stockOnHand: bale.stock,
        taxCategoryId: standardTaxCat.id,
        translations: [{ languageCode: LanguageCode.en, name: bale.title }],
        customFields: {
          weightKg: bale.weightKg,
          pieceCountMin: bale.minPcs,
          pieceCountMax: bale.maxPcs,
          grade: bale.grade,
          hsCode: "6309.00",
          countryOfOrigin: "Mixed / Verified per lot",
          customsDescription: "Sorted secondhand vintage garments",
        },
      },
    ]);
  }

  console.log("Seeded RealismThrift Global markets (US pre-tax, UK/EU VAT-inclusive) and 12 vintage bales.");
  await app.close();
}

seed().catch((err) => {
  console.error("Vendure seed failed:", err);
  process.exit(1);
});

import "reflect-metadata";
import {
  dummyPaymentHandler,
  Channel,
  ChannelService,
  CountryService,
  CurrencyCode,
  LanguageCode,
  PaymentMethodService,
  ProductService,
  ProductVariant,
  ProductVariantPrice,
  ProductVariantService,
  RequestContextService,
  ShippingMethodService,
  StockLocationService,
  TaxCategoryService,
  TaxRateService,
  TransactionalConnection,
  User,
  ZoneService,
  bootstrapWorker,
  manualFulfillmentHandler,
} from "@vendure/core";
import {
  SUPPORTED_MARKETS,
  computeUnifiedVatInclusiveUnitMinor,
} from "../plugins/zip-freight-tax/rates-and-rules";
import { config } from "../vendure-config";

/**
 * Separated base product prices (freight removed so forwarder ZIP shipping is never double-charged).
 * Markets:
 * - US channel (default): USD, pricesIncludeTax = false (pre-tax)
 * - UK channel (realismthrift-uk): GBP, pricesIncludeTax = true (20% UK VAT included)
 * - EU channel (realismthrift-eu): EUR, pricesIncludeTax = true (unified EU EUR VAT-inclusive retail price)
 */
import previewBales from "./preview-bales.json";
const INITIAL_BALES = process.env.VINTAGE_PREVIEW === "true" ? previewBales : [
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
    paymentOptions: process.env.VINTAGE_PREVIEW === "true"
      ? { paymentMethodHandlers: [dummyPaymentHandler] }
      : config.paymentOptions,
    dbConnectionOptions: {
      ...config.dbConnectionOptions,
      synchronize: allowSync,
    },
  });

  const ctxService = app.get(RequestContextService);
  const connection = app.get(TransactionalConnection);
  const countryService = app.get(CountryService);
  const zoneService = app.get(ZoneService);
  const taxCategoryService = app.get(TaxCategoryService);
  const taxRateService = app.get(TaxRateService);
  const channelService = app.get(ChannelService);
  const productService = app.get(ProductService);
  const variantService = app.get(ProductVariantService);
  const shippingMethodService = app.get(ShippingMethodService);
  const paymentMethodService = app.get(PaymentMethodService);

  const superadminIdentifier =
    config.authOptions?.superadminCredentials?.identifier || "superadmin";
  const superadminUser = await connection.rawConnection
    .getRepository(User)
    .findOneOrFail({
      where: { identifier: superadminIdentifier },
      relations: ["roles", "roles.channels"],
    });

  let ctx = await ctxService.create({
    apiType: "admin",
    user: superadminUser,
  });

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
  }): Promise<Channel> => {
    const found = existingChannels.items.find((c) => c.code === params.code);
    if (found) {
      await channelService.update(ctx, {
        id: found.id,
        defaultCurrencyCode: params.currency,
        availableCurrencyCodes: [params.currency],
        pricesIncludeTax: params.pricesIncludeTax,
        defaultTaxZoneId: params.zoneId,
        defaultShippingZoneId: params.zoneId,
      });
      return channelService.getChannelFromToken(params.token);
    }
    const created = await channelService.create(ctx, {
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
    if (!("id" in created)) {
      throw new Error(`Failed to create channel ${params.code}: ${JSON.stringify(created)}`);
    }
    return channelService.getChannelFromToken(params.token);
  };

  const ukChannel = await ensureMarketChannel({
    code: "uk-storefront",
    token: "realismthrift-uk",
    currency: CurrencyCode.GBP,
    zoneId: String(ukZone.id),
    pricesIncludeTax: true,
  });

  const euChannel = await ensureMarketChannel({
    code: "eu-storefront",
    token: "realismthrift-eu",
    currency: CurrencyCode.EUR,
    zoneId: String(euZone.id),
    pricesIncludeTax: true,
  });

  // CRITICAL: Reload superadminUser (now holding roles on UK & EU channels) and refresh
  // RequestContexts AFTER updating defaultTaxZone/defaultShippingZone so
  // ProductPriceApplicator and channel assignment permissions succeed on first run!
  const refreshedSuperadmin = await connection.rawConnection
    .getRepository(User)
    .findOneOrFail({
      where: { identifier: superadminIdentifier },
      relations: ["roles", "roles.channels"],
    });
  const refreshedDefaultChannel = await channelService.getDefaultChannel();
  ctx = await ctxService.create({
    apiType: "admin",
    user: refreshedSuperadmin,
    channelOrToken: refreshedDefaultChannel,
  });
  const ukCtx = await ctxService.create({
    apiType: "admin",
    user: refreshedSuperadmin,
    channelOrToken: ukChannel,
  });
  const euCtx = await ctxService.create({
    apiType: "admin",
    user: refreshedSuperadmin,
    channelOrToken: euChannel,
  });

  // 5. Idempotently seed & repair all 12 vintage bales across US, UK, and EU channels
  const existingProducts = await productService.findAll(ctx, { take: 200 });
  const productBySlug = new Map(
    existingProducts.items.map((p) => [String(p.slug), p])
  );
  const variantRepo = connection.getRepository(ctx, ProductVariant);

  const allProductIds: Array<string | number> = [];
  const allVariantIds: Array<string | number> = [];
  const ukVariantPriceUpdates: Array<{ id: string | number; price: number }> = [];
  const euVariantPriceUpdates: Array<{ id: string | number; price: number }> = [];

  for (const bale of INITIAL_BALES) {
    let product = productBySlug.get(bale.slug);
    if (!product) {
      product = await productService.create(ctx, {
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
      productBySlug.set(bale.slug, product);
    }
    allProductIds.push(product.id);

    let variant = await variantRepo.findOne({
      where: { sku: bale.sku },
    });
    if (!variant) {
      const createdVariants = await variantService.create(ctx, [
        {
          productId: product.id,
          sku: bale.sku,
          price: bale.baseUsdCents,
          stockOnHand: bale.stock,
          taxCategoryId: standardTaxCat.id,
          translations: [{ languageCode: LanguageCode.en, name: bale.title }],
          customFields: {
            baleCategory: bale.sku.startsWith("RTG-HD-") ? "hoodies" : bale.sku.startsWith("RTG-TR-") ? "trousers" : "mixed",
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
      variant = createdVariants[0];
    }

    allVariantIds.push(variant.id);
    ukVariantPriceUpdates.push({
      id: variant.id,
      price: computeUnifiedVatInclusiveUnitMinor(bale.baseUsdCents, "GBP"),
    });
    euVariantPriceUpdates.push({
      id: variant.id,
      price: computeUnifiedVatInclusiveUnitMinor(bale.baseUsdCents, "EUR"),
    });
  }

  // Assign stock locations, products, and missing variants to UK & EU channels.
  // Only initialize GBP/EUR channel prices when a variant does not already have
  // a positive price in that channel so re-running seed never overwrites operator edits.
  const stockLocationService = app.get(StockLocationService);
  const stockLocations = await stockLocationService.findAll(ctx);
  const stockLocationIds = stockLocations.items.map((loc) => loc.id);
  const variantPriceRepo = connection.rawConnection.getRepository(
    ProductVariantPrice
  );

  for (const { marketChannel, marketCtx, priceUpdates } of [
    {
      marketChannel: ukChannel,
      marketCtx: ukCtx,
      priceUpdates: ukVariantPriceUpdates,
    },
    {
      marketChannel: euChannel,
      marketCtx: euCtx,
      priceUpdates: euVariantPriceUpdates,
    },
  ]) {
    if (stockLocationIds.length > 0) {
      await stockLocationService.assignStockLocationsToChannel(ctx, {
        stockLocationIds,
        channelId: marketChannel.id,
      });
    }

    // Snapshot existing channel prices BEFORE assigning products/variants, because
    // assignProductsToChannel copies default USD prices into new channel rows.
    const existingChannelPrices = await variantPriceRepo.find({
      where: { channelId: marketChannel.id },
      relations: ["variant"],
    });
    const pricedVariantIds = new Set(
      existingChannelPrices
        .filter((row) => Number(row.price) > 0 && row.variant)
        .map((row) => String(row.variant.id))
    );
    const assignedVariantIds = new Set(
      existingChannelPrices
        .filter((row) => row.variant)
        .map((row) => String(row.variant.id))
    );

    const missingVariantAssignments = allVariantIds.filter(
      (id) => !assignedVariantIds.has(String(id))
    );
    if (missingVariantAssignments.length > 0) {
      await productService.assignProductsToChannel(ctx, {
        productIds: allProductIds,
        channelId: marketChannel.id,
      });
      await variantService.assignProductVariantsToChannel(ctx, {
        productVariantIds: missingVariantAssignments,
        channelId: marketChannel.id,
        priceFactor: 1,
      });
    }

    const missingPriceUpdates = priceUpdates.filter(
      (update) => !pricedVariantIds.has(String(update.id))
    );
    if (missingPriceUpdates.length > 0) {
      await variantService.update(marketCtx, missingPriceUpdates);
    }
  }

  // 6. Idempotently seed Standard Delivery & Express Delivery shipping methods across all 3 channels
  const existingShippingMethods = await shippingMethodService.findAll(ctx, {
    take: 100,
  });
  const ensureShippingMethod = async (params: {
    code: string;
    name: string;
    description: string;
    speed: "standard" | "express";
  }) => {
    let method = existingShippingMethods.items.find(
      (m) => m.code === params.code
    );
    if (!method) {
      method = await shippingMethodService.create(ctx, {
        code: params.code,
        fulfillmentHandler: manualFulfillmentHandler.code,
        checker: {
          code: "zip-destination-eligibility-checker",
          arguments: [],
        },
        calculator: {
          code: "zip-forwarder-shipping-calculator",
          arguments: [{ name: "speed", value: params.speed }],
        },
        translations: [
          {
            languageCode: LanguageCode.en,
            name: params.name,
            description: params.description,
          },
        ],
      });
    }
    for (const marketChannel of [ukChannel, euChannel]) {
      await shippingMethodService.assignShippingMethodsToChannel(ctx, {
        shippingMethodIds: [method.id],
        channelId: marketChannel.id,
      });
    }
  };

  await ensureShippingMethod({
    code: "standard-delivery",
    name: "Standard Delivery",
    description: "Tracked door-to-door delivery in 20–35 days after dispatch.",
    speed: "standard",
  });

  await ensureShippingMethod({
    code: "express-delivery",
    name: "Express Delivery",
    description:
      "Tracked priority door-to-door delivery in 8–12 business days after dispatch.",
    speed: "express",
  });

  // 7. Idempotently seed Payment Methods:
  //    - Non-production: enable Dummy Payment for local verification across all 3 channels
  //    - Production: NEVER enable Dummy Payment; Oceanpayment remains disabled unless OCEANPAYMENT_ENABLED=true
  const existingPaymentMethods = await paymentMethodService.findAll(ctx, {
    take: 100,
  });
  const ensurePaymentMethod = async (params: {
    code: string;
    name: string;
    description: string;
    enabled: boolean;
    handlerCode: string;
    handlerArgs: Array<{ name: string; value: string }>;
  }) => {
    let pm = existingPaymentMethods.items.find((p) => p.code === params.code);
    if (!pm) {
      pm = await paymentMethodService.create(ctx, {
        code: params.code,
        enabled: params.enabled,
        handler: {
          code: params.handlerCode,
          arguments: params.handlerArgs,
        },
        translations: [
          {
            languageCode: LanguageCode.en,
            name: params.name,
            description: params.description,
          },
        ],
      });
    }
    for (const marketChannel of [ukChannel, euChannel]) {
      await paymentMethodService.assignPaymentMethodsToChannel(ctx, {
        paymentMethodIds: [pm.id],
        channelId: marketChannel.id,
      });
    }
  };

  if (!isProd || process.env.VINTAGE_PREVIEW === "true") {
    await ensurePaymentMethod({
      code: "dummy-payment",
      name: "Test Payment (Simulated)",
      description: "Simulated payment for local development and QA orders.",
      enabled: true,
      handlerCode: "dummy-payment-handler",
      handlerArgs: [{ name: "automaticSettle", value: "true" }],
    });
  }

  const hasOceanpaymentHandler =
    !isProd || process.env.OCEANPAYMENT_ENABLED === "true";
  if (hasOceanpaymentHandler) {
    await ensurePaymentMethod({
      code: "oceanpayment-hosted",
      name: "Oceanpayment Hosted Checkout",
      description:
        "Hosted card & express wallet checkout via Oceanpayment (disabled until live credentials verified).",
      enabled: process.env.OCEANPAYMENT_ENABLED === "true",
      handlerCode: "oceanpayment-hosted",
      handlerArgs: [
        {
          name: "methods",
          value: process.env.OCEANPAYMENT_METHODS || "Credit Card",
        },
      ],
    });
  }

  console.log(
    `[seed] Seeded 29 markets, 3 channels (US USD pre-tax, UK GBP VAT-incl, EU EUR VAT-incl), ${INITIAL_BALES.length} bales across all channels, Standard/Express delivery, and environment-appropriate payment methods.`
  );
  await app.close();
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("[seed] Failed:", err);
    process.exit(1);
  });

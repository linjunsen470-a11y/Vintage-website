import "reflect-metadata";
import { isDeepStrictEqual } from "node:util";
import { markets, withSettings } from "./preview-settings";
import {
  inspections,
  previewOrders,
  previewManual,
  previewFulfillment,
} from "./preview-inspection";
import { testShop } from "./test-shop";
import { adminProxy } from "./preview-admin";
import {
  bootstrap,
  dummyPaymentHandler,
  JobQueueService,
  RequestContextService,
  SessionService,
  TransactionalConnection,
  ProductVariantPrice,
  CurrencyCode,
} from "@vendure/core";
import { createServer } from "node:http";
import { config } from "./vendure-config";
import bales from "./seed/preview-bales.json";
import { parseBag, marketQuote } from "./preview-market";

async function start() {
  if (
    process.env.VINTAGE_PREVIEW !== "true" ||
    process.env.NODE_ENV !== "production" ||
    process.env.OCEANPAYMENT_ENABLED === "true"
  )
    throw Error("Requires isolated preview");
  const internalPort = Number(process.env.PORT || 3000) + 1;
  const app = await bootstrap({
    ...config,
    orderOptions: {
      ...config.orderOptions,
      process: [...config.orderOptions!.process!, previewOrders],
    },
    shippingOptions: {
      ...config.shippingOptions,
      fulfillmentHandlers: [previewManual],
      process: [...config.shippingOptions!.process!, previewFulfillment],
    },
    paymentOptions: { paymentMethodHandlers: [dummyPaymentHandler] },
    apiOptions: {
      ...config.apiOptions,
      hostname: "127.0.0.1",
      port: internalPort,
      cors: false,
    },
    authOptions: {
      ...config.authOptions,
      tokenMethod: "bearer",
      sessionDuration: "4h",
      requireVerification: false,
    },
  });
  const inspection = await inspections(app);
  const settings = await markets(
    app.get(TransactionalConnection),
    await app.get(RequestContextService).create({ apiType: "admin" }),
  );
  const shop = testShop(app, inspection, settings);
  const admin = adminProxy(
    app.get(TransactionalConnection),
    app.get(RequestContextService),
    app.get(SessionService),
    internalPort,
    inspection,
    settings,
  );
  const repo = app
    .get(TransactionalConnection)
    .rawConnection.getRepository(ProductVariantPrice);
  async function prices(
    currencyCode = CurrencyCode.USD,
    channelOrToken?: string,
  ) {
    const { channelId } = await app
      .get(RequestContextService)
      .create({ apiType: "shop", channelOrToken });
    const rows = await repo.find({
      where: { currencyCode, channelId },
      relations: ["variant", "variant.product", "variant.stockLevels"],
    });
    return new Map(
      rows
        .filter(
          (r) =>
            r.variant?.enabled &&
            !r.variant.deletedAt &&
            r.variant.product?.enabled &&
            !r.variant.product.deletedAt &&
            r.price > 0,
        )
        .map((r) => [r.variant.sku, r]),
    );
  }
  // Publish only the sample SKU allowlist and buyer-facing fields.
  async function catalog() {
    const live = await prices();
    return bales.flatMap(({ sku }) => {
      const row = live.get(sku);
      if (!row) return [];
      const fields = row.variant.customFields as {
        weightKg: number;
        pieceCountMin: number;
        pieceCountMax: number;
        grade: string;
        baleCategory?: string;
        defectNotes?: string;
      };
      const { weightKg, pieceCountMin, pieceCountMax, grade } = fields;
      if (!(
        weightKg >= 15 &&
        weightKg <= 45 &&
        Number(weightKg.toFixed(2)) === weightKg &&
        pieceCountMin > 0 &&
        pieceCountMax >= pieceCountMin &&
        grade?.trim()
      ))
        return [];
      return [
        {
          sku,
          price: row.price,
          stockCount: Math.max(
            0,
            row.variant.stockLevels.reduce(
              (n, level) => n + level.stockOnHand - level.stockAllocated,
              0,
            ),
          ),
          weightKg,
          pieceCountMin,
          pieceCountMax,
          grade,
          category: fields.baleCategory?.trim().toLowerCase(),
          defects: fields.defectNotes?.trim(),
        },
      ];
    });
  }
  const initial = await prices();
  if (!bales.every((b) => initial.has(b.sku)))
    throw Error("Check preview seed");
  await app.get(JobQueueService).start();
  createServer(async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    function fail(code: number) {
      res.statusCode = code;
      res.end("{}");
    }
    try {
      const { pathname, searchParams: q } = new URL(
        req.url || "/",
        "http://localhost",
      );
      if (pathname.startsWith("/admin/") || pathname === "/admin-api")
        return await admin(req, res, pathname);
      if (pathname === "/test") return await shop(req, res);
      if (req.method !== "GET") return fail(405);
      if (pathname === "/health") return res.end('{"ready":true}');
      if (pathname === "/catalog")
        return res.end(JSON.stringify(await catalog()));
      if (pathname !== "/quote") return fail(404);
      const countryCode = q.get("country") || "",
        postalCode = q.get("zip") || "",
        speed = q.get("speed");
      const lines = q.getAll("item");
      if (
        !lines.length ||
        lines.length > bales.length ||
        lines.some((line) => !/^RTG-[A-Z0-9-]+:[1-9]\d?$/.test(line)) ||
        (speed !== "standard" && speed !== "express")
      )
        return fail(400);
      let bag;
      try {
        bag = parseBag(
          lines.map((line) => {
            const [sku, quantity] = line.split(":");
            return { sku, quantity: Number(quantity) };
          }),
          countryCode,
          postalCode,
          speed,
        );
      } catch {
        return fail(400);
      }
      const config = await settings.read(countryCode);
      if (!config.enabled) return fail(409);
      const live = await catalog();
      const local = await prices(
        CurrencyCode[bag.market.currency],
        bag.channelOrToken,
      );
      const specs = bag.items.map(({ sku }) => live.find((p) => p.sku === sku));
      if (
        specs.some(
          (p, i) =>
            !p || bag.items[i].quantity > p.stockCount || !local.has(p.sku),
        )
      )
        return fail(409);
      const quote = withSettings(config, () =>
        marketQuote(
          bag,
          bag.items.map(({ sku, quantity }, i) => ({
            quantity,
            unitPrice: local.get(sku)!.price,
            weightKg: specs[i]!.weightKg,
          })),
        ),
      );
      if (!isDeepStrictEqual(config, await settings.read(countryCode)))
        return fail(409);
      if (!quote.postal.valid || !(quote.grandTotalMinor > 0)) return fail(400);
      res.end(
        JSON.stringify({
          ...quote,
          specs: specs.map((p) => ({
            ...p,
            unitPrice: local.get(p!.sku)!.price,
          })),
        }),
      );
    } catch {
      fail(503);
    }
  }).listen(Number(process.env.PORT || 3000), "0.0.0.0");
}
start().catch((error) => {
  console.error(error.message);
  process.exit(1);
});

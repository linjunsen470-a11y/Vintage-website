import { NextResponse } from "next/server";
import { getCfEnv, listProducts } from "@/db";
import {
  calculateMarketQuote,
  getMarketByCountry,
  type DeliverySpeed,
  type FxRatesConfig,
} from "@/lib/market-pricing";
import {
  fetchVendureDeliveryQuote,
  isValidVendureShopApiUrl,
  isVendureBackendSelected,
} from "@/lib/vendure/client";

interface QuoteRequestItem {
  slug: string;
  quantity?: number;
}

interface QuoteRequestBody {
  countryCode?: string;
  postalCode?: string;
  speed?: DeliverySpeed;
  items?: QuoteRequestItem[];
}

export async function POST(request: Request) {
  let body: QuoteRequestBody;
  try {
    body = (await request.json()) as QuoteRequestBody;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload for delivery quote." },
      { status: 400 }
    );
  }

  const countryCode = (body.countryCode ?? "US").trim().toUpperCase();
  const postalCode = (body.postalCode ?? "").trim();
  const speed: DeliverySpeed =
    body.speed === "express" ? "express" : "standard";
  const rawItems = Array.isArray(body.items) ? body.items : [];

  if (rawItems.length === 0 || rawItems.length > 20) {
    return NextResponse.json(
      { error: "Provide between 1 and 20 bale items to quote." },
      { status: 400 }
    );
  }

  const [{ items: catalog }, env] = await Promise.all([
    listProducts(),
    getCfEnv(),
  ]);

  const bySlug = new Map(catalog.map((p) => [p.slug, p]));
  const resolvedItems = [];

  for (const item of rawItems) {
    const product = bySlug.get(String(item.slug ?? "").trim());
    if (!product) {
      return NextResponse.json(
        { error: `Unknown bale slug: ${String(item.slug ?? "")}` },
        { status: 404 }
      );
    }
    const qty = Math.max(1, Math.min(20, Math.floor(Number(item.quantity ?? 1))));
    resolvedItems.push({
      weightKg: product.weightKg,
      baseProductPriceUsdCents: Math.round(product.exFactoryUsd * 100),
      quantity: qty,
      pieceCountMin: product.pieceCountMin,
      pieceCountMax: product.pieceCountMax,
    });
  }

  const market = getMarketByCountry(countryCode);

  const allowDevBypass = env?.ALLOW_LOCAL_DEV_BYPASS === "true";

  if (
    isVendureBackendSelected({
      commerceBackend: env?.COMMERCE_BACKEND,
      shopApiUrl: env?.VENDURE_SHOP_API_URL,
      allowInsecureHttp: allowDevBypass,
    })
  ) {
    const shopApiUrl = env?.VENDURE_SHOP_API_URL?.trim();
    if (!isValidVendureShopApiUrl(shopApiUrl, allowDevBypass)) {
      console.error(
        "[/api/quote] COMMERCE_BACKEND=vendure is enabled but VENDURE_SHOP_API_URL is missing or not a valid HTTPS URL."
      );
      if (!allowDevBypass) {
        return NextResponse.json(
          {
            error:
              "Commerce quote backend is misconfigured (missing valid HTTPS VENDURE_SHOP_API_URL).",
            source: "vendure",
          },
          { status: 503 }
        );
      }
    } else if (shopApiUrl) {
      try {
        const vendureQuote = await fetchVendureDeliveryQuote({
          shopApiUrl,
          zone: market.zone,
          countryCode: market.code,
          postalCode,
          speed,
          items: resolvedItems,
        });
        return NextResponse.json({
          source: "vendure",
          quote: vendureQuote,
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Vendure quote request failed.";
        console.error("[/api/quote] Vendure Shop API error:", message);
        if (!allowDevBypass) {
          return NextResponse.json(
            {
              error:
                "Live commerce quote service is temporarily unavailable. Please retry before placing an order.",
              source: "vendure",
            },
            { status: 502 }
          );
        }
      }
    }
  }

  const fx: FxRatesConfig = {
    gbpPerUsd: Number.parseFloat(env?.FX_RATE_GBP ?? "0.79") || 0.79,
    eurPerUsd: Number.parseFloat(env?.FX_RATE_EUR ?? "0.92") || 0.92,
    bufferPercent: Number.parseFloat(env?.FX_BUFFER_PERCENT ?? "1.5") || 1.5,
  };
  const usNexusStates = (env?.US_SALES_TAX_NEXUS_STATES ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const quote = calculateMarketQuote({
    countryCode: market.code,
    postalCode,
    speed,
    items: resolvedItems,
    usNexusStates,
    fx,
  });

  return NextResponse.json({
    source: "storefront-engine",
    quote,
  });
}

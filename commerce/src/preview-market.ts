import {
  calculateBaleDeliveryQuote,
  getMarketByCountry,
  resolvePostalCode,
  type DeliverySpeed,
} from "./plugins/zip-freight-tax/rates-and-rules";
import { getMarketOverride } from "./plugins/zip-freight-tax/market-override-store";
import bales from "./seed/preview-bales.json";

export type BagItem = { sku: string; quantity: number };

export function parseBag(
  items: BagItem[],
  countryCode: string,
  postalCode: string,
  speed: DeliverySpeed,
) {
  const market =
    typeof countryCode === "string" && getMarketByCountry(countryCode);
  if (
    !market ||
    countryCode !== market.code ||
    typeof postalCode !== "string" ||
    !/^[a-z0-9 -]{2,12}$/i.test(postalCode) ||
    (speed !== "express" && speed !== "standard") ||
    !Array.isArray(items) ||
    items.length > bales.length
  )
    throw Error();
  const postal = resolvePostalCode(countryCode, postalCode);
  if (!postal.valid) throw Error();
  const seen = new Set<string>();
  for (const { sku, quantity } of items) {
    if (
      !bales.some((b) => b.sku === sku) ||
      seen.has(sku) ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 99
    )
      throw Error();
    seen.add(sku);
  }
  const channelOrToken =
    market.zone === "US"
      ? undefined
      : market.zone === "UK"
        ? "realismthrift-uk"
        : "realismthrift-eu";
  return {
    countryCode,
    postalCode: postal.normalizedPostalCode,
    speed,
    items,
    market,
    channelOrToken,
    province: postal.stateCode,
  };
}

export type Bag = ReturnType<typeof parseBag>;

// Prices are the operator's actual channel prices, not a second conversion
// from USD. Vendure rounds tax separately for each line and shipping.
export function marketQuote(
  bag: Bag,
  lines: {
    quantity: number;
    unitPrice: number;
    weightKg: number;
    discountedTotal?: number;
  }[],
) {
  const quote = calculateBaleDeliveryQuote({
    ...bag,
    ...getMarketOverride(bag.countryCode),
    // Use the shared calculator for freight and rates only. Staging has
    // no registered US tax nexus, matching the seeded US channel's 0%.
    items: lines.map(({ quantity, weightKg }) => ({
      quantity,
      weightKg,
      baseProductPriceUsdCents: 0,
    })),
    usNexusStates: [],
  });
  const amounts = lines.map(
    (l) => l.discountedTotal ?? l.unitPrice * l.quantity,
  );
  const productSubtotalMinor = amounts.reduce((a, b) => a + b, 0);
  const tax = quote.taxRatePercent / 100;
  const gross = productSubtotalMinor + quote.selectedShippingMinor;
  const taxAmountMinor = quote.pricesIncludeTax
    ? gross -
      [...amounts, quote.selectedShippingMinor].reduce(
        (s, n) => s + Math.round(n / (1 + tax)),
        0,
      )
    : 0;
  return {
    ...quote,
    productSubtotalMinor,
    taxAmountMinor,
    grandTotalMinor: gross + (quote.pricesIncludeTax ? 0 : taxAmountMinor),
  };
}

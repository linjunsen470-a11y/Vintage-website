import {
  LanguageCode,
  ShippingCalculator,
  ShippingEligibilityChecker,
} from "@vendure/core";
import {
  calculateBaleDeliveryQuote,
  getMarketByCountry,
  resolvePostalCode,
  type DeliverySpeed,
  type SupportedCurrency,
} from "./rates-and-rules";
import {
  getMarketOverride,
  isMarketEnabled,
} from "./market-override-store";

/**
 * Checks whether the order's shipping address belongs to one of the 29 supported
 * US / UK / EU destinations and has a valid deliverable postal code.
 */
export const zipDestinationEligibilityChecker = new ShippingEligibilityChecker({
  code: "zip-destination-eligibility-checker",
  description: [
    {
      languageCode: LanguageCode.en,
      value: "Eligible for supported US, UK, and EU 27 postal destinations",
    },
  ],
  args: {},
  check: (_ctx, order) => {
    const countryCode = order.shippingAddress?.countryCode;
    if (!countryCode) return false;
    const market = getMarketByCountry(countryCode);
    if (!market) return false;
    if (!isMarketEnabled(market.code)) return false;

    const postalCode = order.shippingAddress?.postalCode;
    if (!postalCode) {
      // Allow browsing delivery methods before ZIP is entered; strict check occurs on checkout
      return true;
    }
    return resolvePostalCode(market.code, postalCode).valid;
  },
});

/**
 * Computes per-bale forwarder shipping rates + remote postal surcharges
 * in the order's active currency, respecting UK/EU VAT-inclusive vs US pre-tax mode.
 */
export const zipForwarderShippingCalculator = new ShippingCalculator({
  code: "zip-forwarder-shipping-calculator",
  description: [
    {
      languageCode: LanguageCode.en,
      value: "RealismThrift Guangzhou forwarder weight + ZIP shipping calculator",
    },
  ],
  args: {
    speed: {
      type: "string",
      defaultValue: "standard",
      ui: {
        component: "select-form-input",
        options: [
          { value: "standard", label: [{ languageCode: LanguageCode.en, value: "Standard Delivery (20–35 days)" }] },
          { value: "express", label: [{ languageCode: LanguageCode.en, value: "Express Delivery (8–12 days)" }] },
        ],
      },
    },
  },
  calculate: (_ctx, order, args) => {
    const countryCode = order.shippingAddress?.countryCode || "US";
    const postalCode = order.shippingAddress?.postalCode || "";
    const speed: DeliverySpeed =
      args.speed === "express" ? "express" : "standard";
    const currency = (
      order.currencyCode === "GBP" || order.currencyCode === "EUR"
        ? order.currencyCode
        : "USD"
    ) as SupportedCurrency;

    const items = order.lines.map((line) => {
      const customFields = (
        line.productVariant as unknown as {
          customFields?: { weightKg?: number };
        }
      )?.customFields;
      const weightKg = Number(customFields?.weightKg ?? 18);
      return {
        weightKg,
        baseProductPriceUsdCents: line.unitPrice,
        quantity: line.quantity,
      };
    });

    if (items.length === 0) {
      return {
        price: 0,
        priceIncludesTax: countryCode !== "US",
        taxRate: 0,
        metadata: { speed, empty: true },
      };
    }

    const quote = calculateBaleDeliveryQuote({
      countryCode,
      postalCode: postalCode || (countryCode === "US" ? "10001" : countryCode === "GB" ? "SW1A 1AA" : "10115"),
      speed,
      items,
      currencyOverride: currency,
      ...getMarketOverride(countryCode),
    });

    return {
      price: quote.selectedShippingMinor,
      priceIncludesTax: quote.pricesIncludeTax,
      taxRate: quote.pricesIncludeTax ? quote.taxRatePercent : 0,
      metadata: {
        speed,
        zone: quote.zone,
        isRemote: quote.postal.isRemote,
        remoteSurchargeMinor: quote.remoteSurchargeMinor,
        transitLabel:
          speed === "express"
            ? quote.expressTransitLabel
            : quote.standardTransitLabel,
      },
    };
  },
});

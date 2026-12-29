export type MarketZone = "US" | "UK" | "EU";
export type SupportedCurrency = "USD" | "GBP" | "EUR";
export type DeliverySpeed = "standard" | "express";

export interface CountryMarketConfig {
  code: string;
  name: string;
  zone: MarketZone;
  currency: SupportedCurrency;
  pricesIncludeTax: boolean;
  /** Standard VAT rate percentage for UK/EU (0 for US where state sales tax applies pre-tax) */
  standardVatRatePercent: number;
  /** Threshold note for cross-border import VAT handling */
  importThresholdNote: string;
}

export const SUPPORTED_MARKETS: CountryMarketConfig[] = [
  { code: "US", name: "United States", zone: "US", currency: "USD", pricesIncludeTax: false, standardVatRatePercent: 0, importThresholdNote: "US sales tax calculated by shipping state & ZIP." },
  { code: "GB", name: "United Kingdom", zone: "UK", currency: "GBP", pricesIncludeTax: true, standardVatRatePercent: 20, importThresholdNote: "UK 20% VAT included in displayed price; orders over £135 clear under commercial import entry." },
  { code: "AT", name: "Austria", zone: "EU", currency: "EUR", pricesIncludeTax: true, standardVatRatePercent: 20, importThresholdNote: "EU VAT included in displayed price." },
  { code: "BE", name: "Belgium", zone: "EU", currency: "EUR", pricesIncludeTax: true, standardVatRatePercent: 21, importThresholdNote: "EU VAT included in displayed price." },
  { code: "BG", name: "Bulgaria", zone: "EU", currency: "EUR", pricesIncludeTax: true, standardVatRatePercent: 20, importThresholdNote: "EU VAT included in displayed price." },
  { code: "HR", name: "Croatia", zone: "EU", currency: "EUR", pricesIncludeTax: true, standardVatRatePercent: 25, importThresholdNote: "EU VAT included in displayed price." },
  { code: "CY", name: "Cyprus", zone: "EU", currency: "EUR", pricesIncludeTax: true, standardVatRatePercent: 19, importThresholdNote: "EU VAT included in displayed price." },
  { code: "CZ", name: "Czechia", zone: "EU", currency: "EUR", pricesIncludeTax: true, standardVatRatePercent: 21, importThresholdNote: "EU VAT included in displayed price." },
  { code: "DK", name: "Denmark", zone: "EU", currency: "EUR", pricesIncludeTax: true, standardVatRatePercent: 25, importThresholdNote: "EU VAT included in displayed price." },
  { code: "EE", name: "Estonia", zone: "EU", currency: "EUR", pricesIncludeTax: true, standardVatRatePercent: 22, importThresholdNote: "EU VAT included in displayed price." },
  { code: "FI", name: "Finland", zone: "EU", currency: "EUR", pricesIncludeTax: true, standardVatRatePercent: 25.5, importThresholdNote: "EU VAT included in displayed price." },
  { code: "FR", name: "France", zone: "EU", currency: "EUR", pricesIncludeTax: true, standardVatRatePercent: 20, importThresholdNote: "EU VAT included in displayed price." },
  { code: "DE", name: "Germany", zone: "EU", currency: "EUR", pricesIncludeTax: true, standardVatRatePercent: 19, importThresholdNote: "EU VAT included in displayed price." },
  { code: "GR", name: "Greece", zone: "EU", currency: "EUR", pricesIncludeTax: true, standardVatRatePercent: 24, importThresholdNote: "EU VAT included in displayed price." },
  { code: "HU", name: "Hungary", zone: "EU", currency: "EUR", pricesIncludeTax: true, standardVatRatePercent: 27, importThresholdNote: "EU VAT included in displayed price." },
  { code: "IE", name: "Ireland", zone: "EU", currency: "EUR", pricesIncludeTax: true, standardVatRatePercent: 23, importThresholdNote: "EU VAT included in displayed price." },
  { code: "IT", name: "Italy", zone: "EU", currency: "EUR", pricesIncludeTax: true, standardVatRatePercent: 22, importThresholdNote: "EU VAT included in displayed price." },
  { code: "LV", name: "Latvia", zone: "EU", currency: "EUR", pricesIncludeTax: true, standardVatRatePercent: 21, importThresholdNote: "EU VAT included in displayed price." },
  { code: "LT", name: "Lithuania", zone: "EU", currency: "EUR", pricesIncludeTax: true, standardVatRatePercent: 21, importThresholdNote: "EU VAT included in displayed price." },
  { code: "LU", name: "Luxembourg", zone: "EU", currency: "EUR", pricesIncludeTax: true, standardVatRatePercent: 17, importThresholdNote: "EU VAT included in displayed price." },
  { code: "MT", name: "Malta", zone: "EU", currency: "EUR", pricesIncludeTax: true, standardVatRatePercent: 18, importThresholdNote: "EU VAT included in displayed price." },
  { code: "NL", name: "Netherlands", zone: "EU", currency: "EUR", pricesIncludeTax: true, standardVatRatePercent: 21, importThresholdNote: "EU VAT included in displayed price." },
  { code: "PL", name: "Poland", zone: "EU", currency: "EUR", pricesIncludeTax: true, standardVatRatePercent: 23, importThresholdNote: "EU VAT included in displayed price." },
  { code: "PT", name: "Portugal", zone: "EU", currency: "EUR", pricesIncludeTax: true, standardVatRatePercent: 23, importThresholdNote: "EU VAT included in displayed price." },
  { code: "RO", name: "Romania", zone: "EU", currency: "EUR", pricesIncludeTax: true, standardVatRatePercent: 19, importThresholdNote: "EU VAT included in displayed price." },
  { code: "SK", name: "Slovakia", zone: "EU", currency: "EUR", pricesIncludeTax: true, standardVatRatePercent: 23, importThresholdNote: "EU VAT included in displayed price." },
  { code: "SI", name: "Slovenia", zone: "EU", currency: "EUR", pricesIncludeTax: true, standardVatRatePercent: 22, importThresholdNote: "EU VAT included in displayed price." },
  { code: "ES", name: "Spain", zone: "EU", currency: "EUR", pricesIncludeTax: true, standardVatRatePercent: 21, importThresholdNote: "EU VAT included in displayed price." },
  { code: "SE", name: "Sweden", zone: "EU", currency: "EUR", pricesIncludeTax: true, standardVatRatePercent: 25, importThresholdNote: "EU VAT included in displayed price." },
];

export interface ForwarderRateRow {
  zone: MarketZone;
  minWeightKg: number;
  maxWeightKg: number;
  standardUsdCents: number;
  expressUsdCents: number;
  remoteSurchargeUsdCents: number;
  standardTransitLabel: string;
  expressTransitLabel: string;
}

/**
 * Editable forwarder contract rate table (per individual bale parcel).
 * Keeping product base prices separate from freight prevents double-charging.
 */
export const FORWARDER_RATE_TABLE: ForwarderRateRow[] = [
  // 15–20 kg starter / trial bales
  { zone: "US", minWeightKg: 0, maxWeightKg: 20, standardUsdCents: 6800, expressUsdCents: 18800, remoteSurchargeUsdCents: 3500, standardTransitLabel: "20–35 days after dispatch", expressTransitLabel: "8–12 business days after dispatch" },
  { zone: "UK", minWeightKg: 0, maxWeightKg: 20, standardUsdCents: 8300, expressUsdCents: 20300, remoteSurchargeUsdCents: 3000, standardTransitLabel: "20–35 days after dispatch", expressTransitLabel: "8–12 business days after dispatch" },
  { zone: "EU", minWeightKg: 0, maxWeightKg: 20, standardUsdCents: 8000, expressUsdCents: 20000, remoteSurchargeUsdCents: 3200, standardTransitLabel: "20–35 days after dispatch", expressTransitLabel: "8–12 business days after dispatch" },
  // 21–30 kg style bales (25 kg)
  { zone: "US", minWeightKg: 20.01, maxWeightKg: 30, standardUsdCents: 9200, expressUsdCents: 24500, remoteSurchargeUsdCents: 4200, standardTransitLabel: "20–35 days after dispatch", expressTransitLabel: "8–12 business days after dispatch" },
  { zone: "UK", minWeightKg: 20.01, maxWeightKg: 30, standardUsdCents: 10700, expressUsdCents: 26000, remoteSurchargeUsdCents: 3600, standardTransitLabel: "20–35 days after dispatch", expressTransitLabel: "8–12 business days after dispatch" },
  { zone: "EU", minWeightKg: 20.01, maxWeightKg: 30, standardUsdCents: 10400, expressUsdCents: 25700, remoteSurchargeUsdCents: 3800, standardTransitLabel: "20–35 days after dispatch", expressTransitLabel: "8–12 business days after dispatch" },
  // 31–50 kg standard bales (45 kg)
  { zone: "US", minWeightKg: 30.01, maxWeightKg: 50, standardUsdCents: 14500, expressUsdCents: 41500, remoteSurchargeUsdCents: 5500, standardTransitLabel: "20–35 days after dispatch", expressTransitLabel: "8–12 business days after dispatch" },
  { zone: "UK", minWeightKg: 30.01, maxWeightKg: 50, standardUsdCents: 16000, expressUsdCents: 43000, remoteSurchargeUsdCents: 4800, standardTransitLabel: "20–35 days after dispatch", expressTransitLabel: "8–12 business days after dispatch" },
  { zone: "EU", minWeightKg: 30.01, maxWeightKg: 50, standardUsdCents: 15700, expressUsdCents: 42700, remoteSurchargeUsdCents: 5000, standardTransitLabel: "20–35 days after dispatch", expressTransitLabel: "8–12 business days after dispatch" },
];

/** Built-in US combined average state sales tax estimates for pre-tax preview & fallback */
const US_STATE_SALES_TAX_PERCENT: Record<string, number> = {
  AL: 4.0, AK: 0.0, AZ: 5.6, AR: 6.5, CA: 7.25, CO: 2.9, CT: 6.35,
  DE: 0.0, DC: 6.0, FL: 6.0, GA: 4.0, HI: 4.0, ID: 6.0, IL: 6.25,
  IN: 7.0, IA: 6.0, KS: 6.5, KY: 6.0, LA: 4.45, ME: 5.5, MD: 6.0,
  MA: 6.25, MI: 6.0, MN: 6.875, MS: 7.0, MO: 4.225, MT: 0.0, NE: 5.5,
  NV: 6.85, NH: 0.0, NJ: 6.625, NM: 4.875, NY: 8.875, NC: 4.75, ND: 5.0,
  OH: 5.75, OK: 4.5, OR: 0.0, PA: 6.0, PR: 11.5, RI: 7.0, SC: 6.0,
  SD: 4.2, TN: 7.0, TX: 6.25, UT: 6.1, VT: 6.0, VA: 5.3, WA: 6.5,
  WV: 6.0, WI: 5.0, WY: 4.0,
};

/** Maps US 3-digit ZIP prefix ranges to 2-letter state codes (preserving leading zeros). */
export function resolveUsStateFromZip(zipRaw: string): string | null {
  const digits = zipRaw.trim().replace(/\D/g, "");
  if (digits.length < 5) return null;
  const zip5 = digits.slice(0, 5);
  if (zip5 === "06390") return "NY"; // Fishers Island, NY
  const prefix = Number.parseInt(zip5.slice(0, 3), 10);
  if (!Number.isFinite(prefix)) return null;

  if (prefix >= 6 && prefix <= 9) return "PR";
  if (prefix >= 10 && prefix <= 27) return "MA";
  if (prefix >= 28 && prefix <= 29) return "RI";
  if (prefix >= 30 && prefix <= 38) return "NH";
  if (prefix >= 39 && prefix <= 49) return "ME";
  if (prefix >= 50 && prefix <= 59) return "VT";
  if (prefix >= 60 && prefix <= 69) return "CT";
  if (prefix >= 70 && prefix <= 89) return "NJ";
  if (prefix >= 100 && prefix <= 149) return "NY";
  if (prefix >= 150 && prefix <= 196) return "PA";
  if (prefix >= 197 && prefix <= 199) return "DE";
  if (prefix === 201) return "VA"; // Northern Virginia (Reston/Dulles)
  if (prefix === 200 || (prefix >= 202 && prefix <= 205)) return "DC";
  if (prefix >= 206 && prefix <= 219) return "MD";
  if (prefix >= 220 && prefix <= 246) return "VA";
  if (prefix >= 247 && prefix <= 268) return "WV";
  if (prefix >= 270 && prefix <= 289) return "NC";
  if (prefix >= 290 && prefix <= 299) return "SC";
  if (prefix >= 300 && prefix <= 319) return "GA";
  if (prefix >= 320 && prefix <= 349) return "FL";
  if (prefix >= 350 && prefix <= 369) return "AL";
  if (prefix >= 370 && prefix <= 385) return "TN";
  if (prefix >= 386 && prefix <= 397) return "MS";
  if (prefix >= 400 && prefix <= 427) return "KY";
  if (prefix >= 430 && prefix <= 459) return "OH";
  if (prefix >= 460 && prefix <= 479) return "IN";
  if (prefix >= 480 && prefix <= 499) return "MI";
  if (prefix >= 500 && prefix <= 528) return "IA";
  if (prefix >= 530 && prefix <= 549) return "WI";
  if (prefix >= 550 && prefix <= 567) return "MN";
  if (prefix >= 570 && prefix <= 577) return "SD";
  if (prefix >= 580 && prefix <= 588) return "ND";
  if (prefix >= 590 && prefix <= 599) return "MT";
  if (prefix >= 600 && prefix <= 629) return "IL";
  if (prefix >= 630 && prefix <= 658) return "MO";
  if (prefix >= 660 && prefix <= 679) return "KS";
  if (prefix >= 680 && prefix <= 693) return "NE";
  if (prefix >= 700 && prefix <= 714) return "LA";
  if (prefix >= 716 && prefix <= 729) return "AR";
  if (prefix === 733) return "TX"; // Austin, TX IRS/special range
  if (prefix >= 730 && prefix <= 749) return "OK";
  if (prefix >= 750 && prefix <= 799) return "TX";
  if (prefix >= 800 && prefix <= 816) return "CO";
  if (prefix >= 820 && prefix <= 831) return "WY";
  if (prefix >= 832 && prefix <= 838) return "ID";
  if (prefix >= 840 && prefix <= 847) return "UT";
  if (prefix >= 850 && prefix <= 865) return "AZ";
  if (prefix >= 870 && prefix <= 884) return "NM";
  if (prefix >= 889 && prefix <= 898) return "NV";
  if (prefix >= 900 && prefix <= 961) return "CA";
  if (prefix >= 967 && prefix <= 968) return "HI";
  if (prefix >= 970 && prefix <= 979) return "OR";
  if (prefix >= 980 && prefix <= 994) return "WA";
  if (prefix >= 995 && prefix <= 999) return "AK";
  return null;
}

export interface PostalResolution {
  valid: boolean;
  normalizedPostalCode: string;
  stateCode?: string;
  isRemote: boolean;
  remoteReason?: string;
  error?: string;
}

export function resolvePostalCode(
  countryCode: string,
  postalCodeRaw: string
): PostalResolution {
  const country = countryCode.trim().toUpperCase();
  const trimmed = postalCodeRaw.trim().toUpperCase();

  if (!trimmed) {
    return {
      valid: false,
      normalizedPostalCode: "",
      isRemote: false,
      error: "Enter your postal or ZIP code to calculate delivery and tax.",
    };
  }

  if (country === "US") {
    const match = /^(\d{5})(?:[-\s]?(\d{4}))?$/.exec(trimmed);
    if (!match) {
      return {
        valid: false,
        normalizedPostalCode: trimmed,
        isRemote: false,
        error: "Enter a valid 5-digit US ZIP code (e.g. 02108 or 11249).",
      };
    }
    const zip5 = match[1];
    const stateCode = resolveUsStateFromZip(zip5);
    if (!stateCode) {
      return {
        valid: false,
        normalizedPostalCode: zip5,
        isRemote: false,
        error: "Unrecognized US ZIP code range.",
      };
    }
    const isRemote = stateCode === "AK" || stateCode === "HI" || stateCode === "PR";
    return {
      valid: true,
      normalizedPostalCode: match[2] ? `${zip5}-${match[2]}` : zip5,
      stateCode,
      isRemote,
      remoteReason: isRemote ? `Extended delivery area (${stateCode})` : undefined,
    };
  }

  if (country === "GB") {
    const clean = trimmed.replace(/\s+/g, "");
    if (!/^[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}$/.test(clean)) {
      return {
        valid: false,
        normalizedPostalCode: trimmed,
        isRemote: false,
        error: "Enter a valid UK postcode (e.g. SW1A 1AA or E1 6RU).",
      };
    }
    const formatted = `${clean.slice(0, -3)} ${clean.slice(-3)}`;
    const isRemote = /^(BT|HS|IV|KW|ZE|GY|JE|IM|KA27|KA28|PA2\d|PA3\d|PA4\d|PA6\d|PA7\d|PH1[7-9]|PH2\d|PH3\d|PH4\d)/.test(
      clean
    );
    return {
      valid: true,
      normalizedPostalCode: formatted,
      isRemote,
      remoteReason: isRemote
        ? "UK Highlands, Islands, or Northern Ireland extended delivery area"
        : undefined,
    };
  }

  // EU 27 postal codes (3–10 alphanumeric chars)
  if (!/^[A-Z0-9][A-Z0-9\s-]{2,9}$/.test(trimmed)) {
    return {
      valid: false,
      normalizedPostalCode: trimmed,
      isRemote: false,
      error: "Enter a valid postal code for your destination country.",
    };
  }

  const digitsOnly = trimmed.replace(/\D/g, "");
  let isRemote = false;
  let remoteReason: string | undefined;

  if (country === "ES" && /^(07|35|38|51|52)/.test(digitsOnly)) {
    isRemote = true;
    remoteReason = "Spanish island / autonomous city extended delivery zone";
  } else if (country === "PT" && /^9/.test(digitsOnly)) {
    isRemote = true;
    remoteReason = "Azores / Madeira island extended delivery zone";
  } else if (country === "FR" && /^20/.test(digitsOnly)) {
    isRemote = true;
    remoteReason = "Corsica extended delivery zone";
  }

  return {
    valid: true,
    normalizedPostalCode: trimmed,
    isRemote,
    remoteReason,
  };
}

export interface FxRatesConfig {
  gbpPerUsd: number;
  eurPerUsd: number;
  bufferPercent: number;
}

export function getFxRatesFromEnv(
  env: Record<string, string | undefined> = process.env
): FxRatesConfig {
  const gbp = Number.parseFloat(env.FX_RATE_GBP ?? "0.79");
  const eur = Number.parseFloat(env.FX_RATE_EUR ?? "0.92");
  const buf = Number.parseFloat(env.FX_BUFFER_PERCENT ?? "1.5");
  return {
    gbpPerUsd: Number.isFinite(gbp) && gbp > 0 ? gbp : 0.79,
    eurPerUsd: Number.isFinite(eur) && eur > 0 ? eur : 0.92,
    bufferPercent: Number.isFinite(buf) && buf >= 0 ? buf : 1.5,
  };
}

/**
 * Converts USD integer cents to target currency minor units with FX buffer.
 * Rounds cleanly to whole minor units (or nearest whole currency unit when requested).
 */
export function convertUsdCents(
  usdCents: number,
  currency: SupportedCurrency,
  fx: FxRatesConfig,
  roundToWholeUnit = false
): number {
  if (currency === "USD") return Math.round(usdCents);
  const rawRate = currency === "GBP" ? fx.gbpPerUsd : fx.eurPerUsd;
  const effectiveRate = rawRate * (1 + fx.bufferPercent / 100);
  const converted = Math.round(usdCents * effectiveRate);
  if (roundToWholeUnit) {
    return Math.round(converted / 100) * 100;
  }
  return converted;
}

export interface BaleQuoteItemInput {
  weightKg: number;
  baseProductPriceUsdCents: number;
  quantity: number;
}

export interface DeliveryQuoteResult {
  countryCode: string;
  countryName: string;
  zone: MarketZone;
  currency: SupportedCurrency;
  pricesIncludeTax: boolean;
  postal: PostalResolution;
  productSubtotalMinor: number;
  shippingStandardMinor: number;
  shippingExpressMinor: number;
  selectedSpeed: DeliverySpeed;
  selectedShippingMinor: number;
  remoteSurchargeMinor: number;
  taxRatePercent: number;
  taxAmountMinor: number;
  taxLabel: string;
  grandTotalMinor: number;
  standardTransitLabel: string;
  expressTransitLabel: string;
  fxRateApplied: number;
}

export function getMarketByCountry(
  countryCode: string
): CountryMarketConfig | undefined {
  const normalized = countryCode.trim().toUpperCase();
  return SUPPORTED_MARKETS.find((m) => m.code === normalized);
}

/**
 * Calculates authoritative consumer-friendly quote by country, ZIP, bale parcels,
 * and market tax model:
 *   - UK (GBP) & EU 27 (EUR): VAT-inclusive displayed pricing (`pricesIncludeTax: true`)
 *   - US (USD): Pre-tax displayed pricing (`pricesIncludeTax: false`), sales tax estimated by ZIP/State
 */
export const UNIFIED_VAT_RETAIL_BASELINE_PERCENT = 20;

export function computeUnifiedVatInclusiveUnitMinor(
  baseUsdCents: number,
  currency: "GBP" | "EUR",
  fx: FxRatesConfig = getFxRatesFromEnv()
): number {
  const baseMinor = convertUsdCents(baseUsdCents, currency, fx, true);
  const multiplier = 1 + UNIFIED_VAT_RETAIL_BASELINE_PERCENT / 100;
  return Math.round((baseMinor * multiplier) / 100) * 100;
}

export function calculateBaleDeliveryQuote(params: {
  countryCode: string;
  postalCode: string;
  speed: DeliverySpeed;
  items: BaleQuoteItemInput[];
  currencyOverride?: SupportedCurrency;
  usNexusStates?: string[];
  fx?: FxRatesConfig;
  rates?: ForwarderRateRow[];
  vat?: number;
}): DeliveryQuoteResult {
  const market = getMarketByCountry(params.countryCode);
  if (!market) {
    throw new Error(`Unsupported delivery country: ${params.countryCode}`);
  }

  const fx = params.fx ?? getFxRatesFromEnv();
  const currency = params.currencyOverride ?? market.currency;
  const postal = resolvePostalCode(market.code, params.postalCode);

  let productUsdCents = 0;
  let productUnifiedVatInclMinor = 0;
  let standardShippingUsdCents = 0;
  let expressShippingUsdCents = 0;
  let remoteUsdCents = 0;
  let standardTransitLabel = "20–35 days after dispatch";
  let expressTransitLabel = "8–12 business days after dispatch";

  // Price each bale parcel individually per forwarder contract rules
  for (const item of params.items) {
    const qty = Math.max(1, Math.floor(item.quantity));
    productUsdCents += item.baseProductPriceUsdCents * qty;
    if (market.pricesIncludeTax && (currency === "GBP" || currency === "EUR")) {
      productUnifiedVatInclMinor +=
        computeUnifiedVatInclusiveUnitMinor(
          item.baseProductPriceUsdCents,
          currency,
          fx
        ) * qty;
    }

    const rateRow =
      (params.rates ?? FORWARDER_RATE_TABLE).find(
        (r) =>
          r.zone === market.zone &&
          item.weightKg >= r.minWeightKg &&
          item.weightKg <= r.maxWeightKg
      ) ??
      (params.rates ?? FORWARDER_RATE_TABLE).find(
        (r) => r.zone === market.zone && r.maxWeightKg === 50
      )!;

    standardShippingUsdCents += rateRow.standardUsdCents * qty;
    expressShippingUsdCents += rateRow.expressUsdCents * qty;
    if (postal.valid && postal.isRemote) {
      remoteUsdCents += rateRow.remoteSurchargeUsdCents * qty;
    }
    standardTransitLabel = rateRow.standardTransitLabel;
    expressTransitLabel = rateRow.expressTransitLabel;
  }

  const fxRateApplied =
    currency === "USD"
      ? 1
      : Number(
          (
            (currency === "GBP" ? fx.gbpPerUsd : fx.eurPerUsd) *
            (1 + fx.bufferPercent / 100)
          ).toFixed(4)
        );

  const productBaseMinor = convertUsdCents(productUsdCents, currency, fx, true);
  const remoteSurchargeMinor = convertUsdCents(remoteUsdCents, currency, fx, true);
  const shippingStandardMinor =
    convertUsdCents(standardShippingUsdCents, currency, fx, true) +
    remoteSurchargeMinor;
  const shippingExpressMinor =
    convertUsdCents(expressShippingUsdCents, currency, fx, true) +
    remoteSurchargeMinor;
  const selectedShippingMinor =
    params.speed === "express" ? shippingExpressMinor : shippingStandardMinor;

  if (market.pricesIncludeTax) {
    // UK & EU: Unified VAT-inclusive retail pricing matches the seeded Vendure
    // GBP / EUR channels across all EU member states; embedded VAT is then
    // extracted using the destination country's standard VAT rate.
    const vatRate = params.vat ?? market.standardVatRatePercent;
    const vatMultiplier = 1 + vatRate / 100;
    const productInclVatMinor =
      currency === "GBP" || currency === "EUR"
        ? productUnifiedVatInclMinor
        : Math.round(
            (productBaseMinor * (1 + UNIFIED_VAT_RETAIL_BASELINE_PERCENT / 100)) /
              100
          ) * 100;
    const grossTotalMinor = productInclVatMinor + selectedShippingMinor;
    const embeddedVatMinor = Math.round(
      grossTotalMinor - grossTotalMinor / vatMultiplier
    );

    return {
      countryCode: market.code,
      countryName: market.name,
      zone: market.zone,
      currency,
      pricesIncludeTax: true,
      postal,
      productSubtotalMinor: productInclVatMinor,
      shippingStandardMinor,
      shippingExpressMinor,
      selectedSpeed: params.speed,
      selectedShippingMinor,
      remoteSurchargeMinor,
      taxRatePercent: vatRate,
      taxAmountMinor: embeddedVatMinor,
      taxLabel: `Includes ${vatRate}% ${market.zone === "UK" ? "UK VAT" : `${market.name} VAT`}`,
      grandTotalMinor: grossTotalMinor,
      standardTransitLabel,
      expressTransitLabel,
      fxRateApplied,
    };
  }

  // US: Tax-exclusive displayed pricing; collect sales tax ONLY in registered nexus states
  const stateCode = postal.valid ? postal.stateCode : undefined;
  const nexusSet = new Set(
    (params.usNexusStates ?? []).map((s) => s.trim().toUpperCase()).filter(Boolean)
  );
  const stateRate = stateCode ? (US_STATE_SALES_TAX_PERCENT[stateCode] ?? 0) : 0;
  const collectTax = Boolean(stateCode) && nexusSet.has(stateCode!);
  const appliedRate = collectTax ? stateRate : 0;
  const taxAmountMinor = Math.round((productBaseMinor * appliedRate) / 100);
  const grandTotalMinor =
    productBaseMinor + selectedShippingMinor + taxAmountMinor;

  const taxLabel = !postal.valid
    ? "Enter ZIP for US tax check"
    : !collectTax
      ? stateCode
        ? `Estimated tax (${stateCode} · $0 collected)`
        : "Estimated tax ($0 collected)"
      : `Estimated ${stateCode} sales tax (${appliedRate}%)`;

  return {
    countryCode: market.code,
    countryName: market.name,
    zone: market.zone,
    currency,
    pricesIncludeTax: false,
    postal,
    productSubtotalMinor: productBaseMinor,
    shippingStandardMinor,
    shippingExpressMinor,
    selectedSpeed: params.speed,
    selectedShippingMinor,
    remoteSurchargeMinor,
    taxRatePercent: appliedRate,
    taxAmountMinor,
    taxLabel,
    grandTotalMinor,
    standardTransitLabel,
    expressTransitLabel,
    fxRateApplied,
  };
}

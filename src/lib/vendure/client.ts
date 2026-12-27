import type {
  DeliverySpeed,
  MarketQuoteItemInput,
  MarketZone,
} from "@/lib/market-pricing";

export interface VendureClientConfig {
  shopApiUrl?: string;
  commerceBackend?: string;
  allowInsecureHttp?: boolean;
}

export function isVendureBackendSelected(config?: VendureClientConfig): boolean {
  return (config?.commerceBackend ?? "").trim().toLowerCase() === "vendure";
}

export function isValidVendureShopApiUrl(
  rawUrl: string | undefined,
  allowInsecureHttp = false
): boolean {
  const url = (rawUrl ?? "").trim();
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:") return true;
    return allowInsecureHttp && parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function isVendureBackendEnabled(config?: VendureClientConfig): boolean {
  return (
    isVendureBackendSelected(config) &&
    isValidVendureShopApiUrl(config?.shopApiUrl, config?.allowInsecureHttp)
  );
}

export function getVendureChannelToken(zone: MarketZone): string | undefined {
  switch (zone) {
    case "UK":
      return "realismthrift-uk";
    case "EU":
      return "realismthrift-eu";
    default:
      return undefined; // Default channel serves US pre-tax USD
  }
}

interface GraphQlResponse<T> {
  data?: T;
  errors?: Array<{ message: string }>;
}

async function vendureShopQuery<T>(
  shopApiUrl: string,
  query: string,
  variables: Record<string, unknown>,
  channelToken?: string
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (channelToken) {
    headers["vendure-token"] = channelToken;
  }

  const response = await fetch(shopApiUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({ query, variables }),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Vendure Shop API responded with HTTP ${response.status}`);
  }

  const json = (await response.json()) as GraphQlResponse<T>;
  if (json.errors && json.errors.length > 0) {
    throw new Error(json.errors.map((e) => e.message).join("; "));
  }
  if (!json.data) {
    throw new Error("Vendure Shop API returned an empty data payload");
  }
  return json.data;
}

export const QUOTE_BALE_DELIVERY_QUERY = /* GraphQL */ `
  query QuoteBaleDelivery($input: BaleQuoteInput!) {
    quoteBaleDelivery(input: $input) {
      countryCode
      countryName
      zone
      currency
      pricesIncludeTax
      postalValid
      normalizedPostalCode
      stateCode
      isRemote
      remoteReason
      postalError
      productSubtotalMinor
      shippingStandardMinor
      shippingExpressMinor
      selectedSpeed
      selectedShippingMinor
      remoteSurchargeMinor
      taxRatePercent
      taxAmountMinor
      taxLabel
      grandTotalMinor
      standardTransitLabel
      expressTransitLabel
      fxRateApplied
    }
  }
`;

export interface VendureDeliveryQuoteResponse {
  countryCode: string;
  countryName: string;
  zone: MarketZone;
  currency: "USD" | "GBP" | "EUR";
  pricesIncludeTax: boolean;
  postalValid: boolean;
  normalizedPostalCode: string;
  stateCode?: string | null;
  isRemote: boolean;
  remoteReason?: string | null;
  postalError?: string | null;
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

/**
 * Fetches an authoritative ZIP-based delivery + VAT/sales-tax quote from the
 * Railway Vendure Shop API when `COMMERCE_BACKEND=vendure` is enabled.
 */
export async function fetchVendureDeliveryQuote(params: {
  shopApiUrl: string;
  zone: MarketZone;
  countryCode: string;
  postalCode: string;
  speed: DeliverySpeed;
  items: MarketQuoteItemInput[];
}): Promise<VendureDeliveryQuoteResponse> {
  const data = await vendureShopQuery<{
    quoteBaleDelivery: VendureDeliveryQuoteResponse;
  }>(
    params.shopApiUrl,
    QUOTE_BALE_DELIVERY_QUERY,
    {
      input: {
        countryCode: params.countryCode,
        postalCode: params.postalCode,
        speed: params.speed,
        items: params.items.map((item) => ({
          weightKg: item.weightKg,
          baseProductPriceUsdCents: item.baseProductPriceUsdCents,
          quantity: item.quantity,
        })),
      },
    },
    getVendureChannelToken(params.zone)
  );
  return data.quoteBaleDelivery;
}

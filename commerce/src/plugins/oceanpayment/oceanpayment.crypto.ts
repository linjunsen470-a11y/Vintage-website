import crypto from "node:crypto";

export type OceanpaymentEnvMode = "sandbox" | "production";

export const OCEANPAYMENT_SANDBOX_URL =
  "https://test-secure.oceanpayment.com/gateway/service/test";
export const OCEANPAYMENT_PRODUCTION_URL =
  "https://secure.oceanpayment.com/gateway/service/pay";

export function isOceanpaymentEndpointConsistent(
  envMode: OceanpaymentEnvMode,
  apiUrl: string
): boolean {
  let parsed: URL;
  try {
    parsed = new URL(apiUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;

  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname.toLowerCase();
  const isKnownSandbox = host.startsWith("test-") || path.includes("/test");
  const isKnownProd =
    host === "secure.oceanpayment.com" && !path.includes("/test");

  if (envMode === "sandbox" && isKnownProd) return false;
  if (envMode === "production" && isKnownSandbox) return false;
  return true;
}

export function resolveOceanpaymentEndpoint(
  env: Record<string, string | undefined> = process.env
): {
  ok: true;
  envMode: OceanpaymentEnvMode;
  apiUrl: string;
} | {
  ok: false;
  reason: string;
} {
  const envMode: OceanpaymentEnvMode =
    env.OCEANPAYMENT_ENV === "production" ? "production" : "sandbox";
  const defaultUrl =
    envMode === "production"
      ? OCEANPAYMENT_PRODUCTION_URL
      : OCEANPAYMENT_SANDBOX_URL;
  const apiUrl = env.OCEANPAYMENT_API_URL?.trim() || defaultUrl;

  if (!isOceanpaymentEndpointConsistent(envMode, apiUrl)) {
    return {
      ok: false,
      reason: `OCEANPAYMENT_ENV=${envMode} conflicts with OCEANPAYMENT_API_URL=${apiUrl}. Refusing to build payment request.`,
    };
  }

  return { ok: true, envMode, apiUrl };
}

export function resolveOceanpaymentTerminal(
  currency: string,
  env: Record<string, string | undefined> = process.env
): string {
  const upper = currency.trim().toUpperCase();
  if (upper === "GBP" && env.OCEANPAYMENT_TERMINAL_GBP?.trim()) {
    return env.OCEANPAYMENT_TERMINAL_GBP.trim();
  }
  if (upper === "EUR" && env.OCEANPAYMENT_TERMINAL_EUR?.trim()) {
    return env.OCEANPAYMENT_TERMINAL_EUR.trim();
  }
  if (upper === "USD" && env.OCEANPAYMENT_TERMINAL_USD?.trim()) {
    return env.OCEANPAYMENT_TERMINAL_USD.trim();
  }
  return env.OCEANPAYMENT_TERMINAL?.trim() ?? "";
}

export function computeOceanpaymentRequestSign(params: {
  account: string;
  terminal: string;
  backUrl: string;
  orderNumber: string;
  orderCurrency: string;
  orderAmount: string;
  billingFirstName: string;
  billingLastName: string;
  billingEmail: string;
  secureCode: string;
}): string {
  const raw =
    params.account +
    params.terminal +
    params.backUrl +
    params.orderNumber +
    params.orderCurrency +
    params.orderAmount +
    params.billingFirstName +
    params.billingLastName +
    params.billingEmail +
    params.secureCode;
  return crypto.createHash("sha256").update(raw, "utf8").digest("hex").toUpperCase();
}

export function computeOceanpaymentWebhookSign(params: {
  account: string;
  terminal: string;
  orderNumber: string;
  orderCurrency: string;
  orderAmount: string;
  orderNotes: string;
  cardNumber: string;
  paymentId: string;
  paymentAuthType: string;
  paymentStatus: string;
  paymentDetails: string;
  paymentRisk: string;
  secureCode: string;
}): string {
  const raw =
    params.account +
    params.terminal +
    params.orderNumber +
    params.orderCurrency +
    params.orderAmount +
    params.orderNotes +
    params.cardNumber +
    params.paymentId +
    params.paymentAuthType +
    params.paymentStatus +
    params.paymentDetails +
    params.paymentRisk +
    params.secureCode;
  return crypto.createHash("sha256").update(raw, "utf8").digest("hex").toUpperCase();
}

export function constantTimeEqualHex(a: string, b: string): boolean {
  const aBuf = Buffer.from(a.trim().toUpperCase(), "utf8");
  const bBuf = Buffer.from(b.trim().toUpperCase(), "utf8");
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

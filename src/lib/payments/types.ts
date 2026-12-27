import type { OrderStatus } from "@/lib/api-types";
import type { DestinationRegion } from "@/lib/catalog";

export type PaymentProviderName = "mock" | "oceanpayment";

export interface CheckoutSessionInput {
  orderId: string;
  orderNumber: string;
  amountUsd: number;
  currency: "USD";
  productSku: string;
  productTitle: string;
  quantity: number;
  buyerName: string;
  buyerEmail: string;
  buyerWhatsapp: string;
  shippingAddress: string;
  destinationRegion: DestinationRegion;
  destinationCountry?: string;
  approvalToken: string;
  siteUrl: string;
}

export interface CheckoutSessionResult {
  provider: PaymentProviderName;
  paymentReference: string;
  paymentRedirectUrl: string;
  initialStatus: OrderStatus;
  /** Optional hosted POST form fields for Oceanpayment redirect / iframe handoff */
  gatewayFormFields?: Record<string, string>;
  gatewayActionUrl?: string;
}

export interface PaymentWebhookVerificationResult {
  valid: boolean;
  provider: PaymentProviderName;
  orderNumber?: string;
  orderId?: string;
  paymentReference?: string;
  amountUsd?: number;
  currency?: string;
  paid?: boolean;
  statusCode?: string;
  reason?: string;
}

export interface PaymentProvider {
  readonly name: PaymentProviderName;
  createCheckoutSession(
    input: CheckoutSessionInput
  ): Promise<CheckoutSessionResult>;
  verifyWebhook(
    request: Request
  ): Promise<PaymentWebhookVerificationResult>;
}

/**
 * Workers-safe SHA-256 hex digest using Web Crypto API.
 */
export async function sha256Hex(
  input: string,
  uppercase = true
): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hex = Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0")
  ).join("");
  return uppercase ? hex.toUpperCase() : hex;
}

/**
 * Constant-time string comparison (Workers-safe, no Node crypto.timingSafeEqual required).
 */
export function constantTimeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  const maxLen = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < maxLen; i += 1) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }
  return diff === 0;
}

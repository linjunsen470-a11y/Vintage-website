import {
  constantTimeEqual,
  sha256Hex,
  type CheckoutSessionInput,
  type CheckoutSessionResult,
  type PaymentProvider,
  type PaymentWebhookVerificationResult,
} from "./types";

interface MockWebhookPayload {
  orderId?: string;
  orderNumber?: string;
  paymentReference?: string;
  status?: string;
  signature?: string;
}

export async function computeMockWebhookSignature(params: {
  orderKey: string;
  status: string;
  secret: string;
}): Promise<string> {
  return sha256Hex(`${params.orderKey}:${params.status}:${params.secret}`, true);
}

/**
 * Local/test mock checkout provider.
 * Isolated behind PaymentProvider so Oceanpayment drops in cleanly via PAYMENT_PROVIDER=oceanpayment.
 * Webhooks strictly require an explicit MOCK_WEBHOOK_SECRET, a valid signature, and an explicit status.
 */
export class MockPaymentProvider implements PaymentProvider {
  readonly name = "mock" as const;
  private readonly webhookSecret?: string;

  constructor(webhookSecret?: string) {
    this.webhookSecret = webhookSecret?.trim() || undefined;
  }

  async createCheckoutSession(
    input: CheckoutSessionInput
  ): Promise<CheckoutSessionResult> {
    const shortHash = (
      await sha256Hex(`${input.orderNumber}:${input.amountUsd}:${input.orderId}`)
    ).slice(0, 10);
    const paymentReference = `MOCK-${shortHash}`;
    const baseUrl = input.siteUrl.replace(/\/+$/, "");

    return {
      provider: "mock",
      paymentReference,
      paymentRedirectUrl: `${baseUrl}/approve/${encodeURIComponent(
        input.approvalToken
      )}?checkout=mock&order=${encodeURIComponent(input.orderNumber)}`,
      initialStatus: "pending_payment",
    };
  }

  async verifyWebhook(
    request: Request
  ): Promise<PaymentWebhookVerificationResult> {
    if (!this.webhookSecret) {
      return {
        valid: false,
        provider: "mock",
        reason:
          "Mock payment webhook is disabled because MOCK_WEBHOOK_SECRET is not configured.",
      };
    }

    let payload: MockWebhookPayload;
    try {
      payload = (await request.json()) as MockWebhookPayload;
    } catch {
      return {
        valid: false,
        provider: "mock",
        reason: "Mock webhook expects a JSON body.",
      };
    }

    const orderId = payload.orderId?.trim() || undefined;
    const orderNumber = payload.orderNumber?.trim() || undefined;
    if (!orderId && !orderNumber) {
      return {
        valid: false,
        provider: "mock",
        reason: "Missing orderId or orderNumber in mock webhook payload.",
      };
    }

    const status = payload.status?.trim().toLowerCase();
    if (status !== "paid" && status !== "failed") {
      return {
        valid: false,
        provider: "mock",
        reason: 'Mock webhook requires an explicit status of "paid" or "failed".',
      };
    }

    const signature = payload.signature?.trim();
    if (!signature) {
      return {
        valid: false,
        provider: "mock",
        reason: "Missing required signature in mock webhook payload.",
      };
    }

    const orderKey = orderNumber ?? orderId!;
    const expected = await computeMockWebhookSignature({
      orderKey,
      status,
      secret: this.webhookSecret,
    });
    if (!constantTimeEqual(signature.toUpperCase(), expected)) {
      return {
        valid: false,
        provider: "mock",
        reason: "Invalid mock webhook signature.",
      };
    }

    const paid = status === "paid";
    return {
      valid: true,
      provider: "mock",
      orderId,
      orderNumber,
      paymentReference:
        payload.paymentReference?.trim() || `MOCK-WH-${orderKey}`,
      paid,
      statusCode: paid ? "1" : "0",
    };
  }
}

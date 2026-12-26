import {
  constantTimeEqual,
  sha256Hex,
  type CheckoutSessionInput,
  type CheckoutSessionResult,
  type PaymentProvider,
  type PaymentWebhookVerificationResult,
} from "./types";

const MOCK_WEBHOOK_SECRET = "realism-thrift-mock-webhook-v1";

interface MockWebhookPayload {
  orderId?: string;
  orderNumber?: string;
  paymentReference?: string;
  status?: string;
  signature?: string;
}

/**
 * Active local/staging mock checkout provider.
 * Isolated behind PaymentProvider so Oceanpayment drops in cleanly via PAYMENT_PROVIDER=oceanpayment.
 */
export class MockPaymentProvider implements PaymentProvider {
  readonly name = "mock" as const;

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

    if (!payload.orderId && !payload.orderNumber) {
      return {
        valid: false,
        provider: "mock",
        reason: "Missing orderId or orderNumber in mock webhook payload.",
      };
    }

    if (payload.signature) {
      const expected = await sha256Hex(
        `${payload.orderNumber ?? payload.orderId}:${payload.status ?? "paid"}:${MOCK_WEBHOOK_SECRET}`
      );
      if (!constantTimeEqual(payload.signature.toUpperCase(), expected)) {
        return {
          valid: false,
          provider: "mock",
          reason: "Invalid mock webhook signature.",
        };
      }
    }

    const paid = (payload.status ?? "paid").toLowerCase() === "paid";
    return {
      valid: true,
      provider: "mock",
      orderId: payload.orderId,
      orderNumber: payload.orderNumber,
      paymentReference:
        payload.paymentReference ?? `MOCK-WH-${Date.now()}`,
      paid,
      statusCode: paid ? "1" : "0",
    };
  }
}

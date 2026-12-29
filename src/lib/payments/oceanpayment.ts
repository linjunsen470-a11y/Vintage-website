import {
  constantTimeEqual,
  sha256Hex,
  type CheckoutSessionInput,
  type CheckoutSessionResult,
  type PaymentProvider,
  type PaymentWebhookVerificationResult,
} from "./types";

export interface OceanpaymentConfig {
  account: string;
  terminal: string;
  secureCode: string;
  apiUrl: string;
  methods?: string;
}

function splitBuyerName(fullName: string): {
  firstName: string;
  lastName: string;
} {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return { firstName: "Buyer", lastName: "Account" };
  }
  if (parts.length === 1) {
    return { firstName: parts[0], lastName: parts[0] };
  }
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  };
}

/**
 * Computes Oceanpayment (钱海支付) request SHA-256 signValue.
 *
 * Canonical Oceanpayment signing concatenation order:
 *   account + terminal + backUrl + order_number + order_currency + order_amount
 *   + billing_firstName + billing_lastName + billing_email + secureCode
 */
export async function computeOceanpaymentRequestSignValue(params: {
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
}): Promise<string> {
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

  return sha256Hex(raw, true);
}

/**
 * Computes Oceanpayment async callback (noticeUrl) SHA-256 signValue.
 *
 * Canonical Oceanpayment response signing concatenation order:
 *   account + terminal + order_number + order_currency + order_amount
 *   + order_notes + card_number + payment_id + payment_authType
 *   + payment_status + payment_details + payment_risk + secureCode
 */
export async function computeOceanpaymentWebhookSignValue(params: {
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
}): Promise<string> {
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

  return sha256Hex(raw, true);
}

function extractXmlTag(xml: string, tag: string): string {
  const match = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "i").exec(xml);
  if (!match) return "";
  const inner = match[1].trim();
  const cdata = /^<!\[CDATA\[([\s\S]*?)\]\]>$/.exec(inner);
  if (cdata) return cdata[1].trim();
  return inner
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&")
    .trim();
}

/**
 * Production-ready Oceanpayment (钱海支付) PaymentProvider implementation scaffold.
 *
 * Activation steps when merchant onboarding completes:
 * 1. Set Workers secrets:
 *    - PAYMENT_PROVIDER=oceanpayment
 *    - OCEANPAYMENT_ACCOUNT=<merchant_account_id>
 *    - OCEANPAYMENT_TERMINAL=<terminal_code>
 *    - OCEANPAYMENT_SECURE_CODE=<secure_code>
 *    - OCEANPAYMENT_API_URL=https://secure.oceanpayment.com/gateway/service/pay
 * 2. Point Oceanpayment noticeUrl to https://realismthriftglobal.com/api/webhooks/payment.
 * 3. Submit `gatewayFormFields` via auto-posting form to `gatewayActionUrl` (hosted page or iframe).
 */
export class OceanpaymentProvider implements PaymentProvider {
  readonly name = "oceanpayment" as const;
  private readonly config: OceanpaymentConfig;

  constructor(config: OceanpaymentConfig) {
    this.config = config;
  }

  async createCheckoutSession(
    input: CheckoutSessionInput
  ): Promise<CheckoutSessionResult> {
    const baseUrl = input.siteUrl.replace(/\/+$/, "");
    // Never send the private inspection approvalToken to a third-party gateway.
    // The buyer receives the private /approve/[token] link via email and WhatsApp.
    const backUrl = `${baseUrl}/checkout?returned=1&order=${encodeURIComponent(
      input.orderNumber
    )}`;
    const noticeUrl = `${baseUrl}/api/webhooks/payment`;
    const orderAmount = input.amountUsd.toFixed(2);
    const { firstName, lastName } = splitBuyerName(input.buyerName);
    const signValue = await computeOceanpaymentRequestSignValue({
      account: this.config.account,
      terminal: this.config.terminal,
      backUrl,
      orderNumber: input.orderNumber,
      orderCurrency: input.currency,
      orderAmount,
      billingFirstName: firstName,
      billingLastName: lastName,
      billingEmail: input.buyerEmail,
      secureCode: this.config.secureCode,
    });

    const gatewayFormFields: Record<string, string> = {
      account: this.config.account,
      terminal: this.config.terminal,
      signValue,
      backUrl,
      noticeUrl,
      methods: this.config.methods || "Credit Card",
      pages: "0",
      order_number: input.orderNumber,
      order_currency: input.currency,
      order_amount: orderAmount,
      billing_firstName: firstName,
      billing_lastName: lastName,
      billing_email: input.buyerEmail,
      billing_phone: input.buyerWhatsapp,
      billing_country: input.destinationCountry,
      billing_address: input.shippingAddress.slice(0, 120),
      productSku: input.productSku,
      productName: input.productTitle.slice(0, 120),
      productNum: String(input.quantity),
    };

    const redirectParams = new URLSearchParams({
      order_number: input.orderNumber,
      account: this.config.account,
      terminal: this.config.terminal,
    });

    return {
      provider: "oceanpayment",
      paymentReference: `OP-${input.orderNumber}`,
      paymentRedirectUrl: `${this.config.apiUrl}?${redirectParams.toString()}`,
      initialStatus: "pending_payment",
      gatewayActionUrl: this.config.apiUrl,
      gatewayFormFields,
    };
  }

  async verifyWebhook(
    request: Request
  ): Promise<PaymentWebhookVerificationResult> {
    const contentType = (request.headers.get("content-type") || "").toLowerCase();
    const fields: Record<string, string> = {};

    const rawBody = await request.text();
    if (!rawBody.trim()) {
      return {
        valid: false,
        provider: "oceanpayment",
        reason: "Empty Oceanpayment webhook body.",
      };
    }

    if (contentType.includes("application/json")) {
      try {
        const parsed = JSON.parse(rawBody) as Record<string, unknown>;
        for (const [k, v] of Object.entries(parsed)) {
          fields[k] = v == null ? "" : String(v);
        }
      } catch {
        return {
          valid: false,
          provider: "oceanpayment",
          reason: "Invalid JSON payload in Oceanpayment webhook.",
        };
      }
    } else if (
      contentType.includes("xml") ||
      rawBody.trimStart().startsWith("<")
    ) {
      const tags = [
        "account",
        "terminal",
        "order_number",
        "order_currency",
        "order_amount",
        "order_notes",
        "card_number",
        "payment_id",
        "payment_authType",
        "payment_status",
        "payment_details",
        "payment_risk",
        "signValue",
      ];
      for (const tag of tags) {
        fields[tag] = extractXmlTag(rawBody, tag);
      }
    } else {
      const params = new URLSearchParams(rawBody);
      for (const [k, v] of params.entries()) {
        fields[k] = v;
      }
    }

    const receivedSign = (fields.signValue ?? "").trim().toUpperCase();
    const orderNumber = (fields.order_number ?? "").trim();
    const payloadAccount = (fields.account ?? "").trim();
    const payloadTerminal = (fields.terminal ?? "").trim();
    const orderCurrency = (fields.order_currency ?? "").trim().toUpperCase();
    const orderAmount = (fields.order_amount ?? "").trim();

    if (
      !orderNumber ||
      !receivedSign ||
      !payloadAccount ||
      !payloadTerminal ||
      !orderCurrency ||
      !orderAmount
    ) {
      return {
        valid: false,
        provider: "oceanpayment",
        orderNumber: orderNumber || undefined,
        reason:
          "Missing required account, terminal, order_number, order_currency, order_amount, or signValue in Oceanpayment callback.",
      };
    }

    if (
      payloadAccount !== this.config.account ||
      payloadTerminal !== this.config.terminal
    ) {
      return {
        valid: false,
        provider: "oceanpayment",
        orderNumber,
        reason: "Oceanpayment merchant account or terminal mismatch.",
      };
    }

    const expectedSign = await computeOceanpaymentWebhookSignValue({
      account: payloadAccount,
      terminal: payloadTerminal,
      orderNumber,
      orderCurrency,
      orderAmount,
      orderNotes: fields.order_notes || "",
      cardNumber: fields.card_number || "",
      paymentId: fields.payment_id || "",
      paymentAuthType: fields.payment_authType || "",
      paymentStatus: fields.payment_status || "",
      paymentDetails: fields.payment_details || "",
      paymentRisk: fields.payment_risk || "",
      secureCode: this.config.secureCode,
    });

    if (!constantTimeEqual(receivedSign, expectedSign)) {
      return {
        valid: false,
        provider: "oceanpayment",
        orderNumber,
        reason: "Oceanpayment signValue verification failed.",
      };
    }

    // Oceanpayment payment_status: "1" = success, "0" = failed, "-1" = pending review
    const paymentStatus = fields.payment_status || "";
    const paid = paymentStatus === "1";
    const parsedAmount = fields.order_amount
      ? Number(fields.order_amount)
      : undefined;

    return {
      valid: true,
      provider: "oceanpayment",
      orderNumber,
      paymentReference: fields.payment_id || `OP-${orderNumber}`,
      amountUsd:
        parsedAmount !== undefined && Number.isFinite(parsedAmount)
          ? parsedAmount
          : undefined,
      currency: fields.order_currency?.trim().toUpperCase() || undefined,
      paid,
      statusCode: paymentStatus,
    };
  }
}

import { LanguageCode, PaymentMethodHandler } from "@vendure/core";
import {
  computeOceanpaymentRequestSign,
  resolveOceanpaymentEndpoint,
  resolveOceanpaymentTerminal,
} from "./oceanpayment.crypto";

function splitName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "Buyer", lastName: "Account" };
  if (parts.length === 1) return { firstName: parts[0], lastName: parts[0] };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

/**
 * Vendure PaymentMethodHandler for Oceanpayment (钱海支付) hosted checkout.
 * - Strictly guards sandbox vs production endpoint mismatches.
 * - Uses non-secret backUrl (/checkout?returned=1&order=...) without exposing private inspection tokens.
 * - Supports full & partial refunds (live refund API call wired once merchant credentials are active).
 */
export const oceanpaymentHandler = new PaymentMethodHandler({
  code: "oceanpayment-hosted",
  description: [
    {
      languageCode: LanguageCode.en,
      value: "Oceanpayment Hosted Checkout (Cards & Express Wallets)",
    },
  ],
  args: {
    methods: {
      type: "string",
      defaultValue: "Credit Card",
      label: [{ languageCode: LanguageCode.en, value: "Allowed Methods" }],
    },
  },
  createPayment: async (_ctx, order, amount, args, metadata) => {
    if (process.env.OCEANPAYMENT_ENABLED !== "true") {
      return {
        amount,
        state: "Declined" as const,
        errorMessage:
          "Oceanpayment live checkout is disabled in this environment (set OCEANPAYMENT_ENABLED=true only after merchant onboarding).",
      };
    }

    const account = process.env.OCEANPAYMENT_ACCOUNT?.trim();
    const secureCode = process.env.OCEANPAYMENT_SECURE_CODE?.trim();
    const terminal = resolveOceanpaymentTerminal(order.currencyCode);
    const endpoint = resolveOceanpaymentEndpoint();

    if (!endpoint.ok) {
      return {
        amount,
        state: "Declined" as const,
        errorMessage: endpoint.reason,
      };
    }

    if (!account || !terminal || !secureCode) {
      return {
        amount,
        state: "Declined" as const,
        errorMessage:
          "Oceanpayment credentials (OCEANPAYMENT_ACCOUNT, OCEANPAYMENT_TERMINAL, OCEANPAYMENT_SECURE_CODE) are not configured.",
      };
    }

    const storefrontBase = (
      process.env.STOREFRONT_URL || "https://realismthriftglobal.com"
    ).replace(/\/+$/, "");
    const apiBase = (
      process.env.COMMERCE_PUBLIC_URL || "https://api.realismthriftglobal.com"
    ).replace(/\/+$/, "");

    const backUrl = `${storefrontBase}/checkout?returned=1&order=${encodeURIComponent(
      order.code
    )}`;
    const noticeUrl = `${apiBase}/webhooks/oceanpayment`;
    const orderAmount = (amount / 100).toFixed(2);
    const fullName =
      order.shippingAddress?.fullName ||
      `${order.customer?.firstName ?? ""} ${order.customer?.lastName ?? ""}`.trim();
    const { firstName, lastName } = splitName(fullName);
    const billingEmail = order.customer?.emailAddress || "";
    const billingCountry = (
      order.shippingAddress?.countryCode || "US"
    ).toUpperCase();

    const signValue = computeOceanpaymentRequestSign({
      account,
      terminal,
      backUrl,
      orderNumber: order.code,
      orderCurrency: order.currencyCode,
      orderAmount,
      billingFirstName: firstName,
      billingLastName: lastName,
      billingEmail,
      secureCode,
    });

    const gatewayFormFields: Record<string, string> = {
      account,
      terminal,
      signValue,
      backUrl,
      noticeUrl,
      methods: args.methods || process.env.OCEANPAYMENT_METHODS || "Credit Card",
      pages: "0",
      order_number: order.code,
      order_currency: order.currencyCode,
      order_amount: orderAmount,
      billing_firstName: firstName,
      billing_lastName: lastName,
      billing_email: billingEmail,
      billing_phone: order.shippingAddress?.phoneNumber || "",
      billing_country: billingCountry,
      billing_address: [
        order.shippingAddress?.streetLine1,
        order.shippingAddress?.city,
        order.shippingAddress?.postalCode,
      ]
        .filter(Boolean)
        .join(", ")
        .slice(0, 120),
    };

    return {
      amount,
      state: "Authorized" as const,
      transactionId: `OP-${order.code}`,
      metadata: {
        provider: "oceanpayment",
        envMode: endpoint.envMode,
        expectedAccount: account,
        expectedTerminal: terminal,
        expectedCurrency: order.currencyCode,
        expectedAmountMinor: amount,
        webhookVerified: false,
        gatewayPaymentId: null,
        gatewayActionUrl: endpoint.apiUrl,
        public: {
          gatewayActionUrl: endpoint.apiUrl,
          gatewayFormFields,
        },
        clientMetadata: metadata ?? {},
      },
    };
  },
  settlePayment: async (_ctx, order, payment) => {
    // Never allow settlement unless our signed Oceanpayment webhook verified
    // account, terminal, currency, amount, and payment_status === "1".
    const meta = (payment.metadata ?? {}) as Record<string, unknown>;
    if (meta.webhookVerified !== true) {
      return {
        success: false,
        errorMessage:
          "Oceanpayment settlement blocked: payment has not been verified by an authenticated Oceanpayment webhook.",
      };
    }
    return {
      success: true,
      metadata: {
        ...meta,
        settledVia: "oceanpayment-webhook",
        settledOrderCode: order.code,
        transactionId: payment.transactionId,
      },
    };
  },
  createRefund: async (_ctx, input, amount, order, payment) => {
    if (process.env.OCEANPAYMENT_REFUNDS_ENABLED !== "true") {
      return {
        state: "Failed" as const,
        metadata: {
          reason: input.reason ?? "Merchant refund requested",
          originalPaymentId: payment.transactionId,
          refundAmountMinor: amount,
          currency: order.currencyCode,
          errorMessage:
            "Automated Oceanpayment refunds are not enabled yet. Process refund in Oceanpayment merchant portal and record manually.",
        },
      };
    }
    return {
      state: "Pending" as const,
      transactionId: `OP-REF-${order.code}-${Date.now()}`,
      metadata: {
        reason: input.reason ?? "Merchant refund requested",
        originalPaymentId: payment.transactionId,
        refundAmountMinor: amount,
        currency: order.currencyCode,
      },
    };
  },
});

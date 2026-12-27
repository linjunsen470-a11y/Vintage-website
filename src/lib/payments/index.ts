import type { RuntimeEnv } from "@/db";
import { MockPaymentProvider } from "./mock";
import { OceanpaymentProvider } from "./oceanpayment";
import type { PaymentProvider } from "./types";

export * from "./types";
export {
  MockPaymentProvider,
  computeMockWebhookSignature,
} from "./mock";
export {
  OceanpaymentProvider,
  computeOceanpaymentRequestSignValue,
  computeOceanpaymentWebhookSignValue,
} from "./oceanpayment";

export function isOceanpaymentConfigured(env: RuntimeEnv): boolean {
  return Boolean(
    env.OCEANPAYMENT_ACCOUNT &&
      env.OCEANPAYMENT_TERMINAL &&
      env.OCEANPAYMENT_SECURE_CODE
  );
}

export function isMockPaymentsAllowed(env: RuntimeEnv): boolean {
  return (
    env.ALLOW_MOCK_PAYMENTS === "true" || process.env.NODE_ENV === "development"
  );
}

export function isMockWebhookEnabled(env: RuntimeEnv): boolean {
  return (
    env.ALLOW_MOCK_PAYMENTS === "true" &&
    Boolean(env.MOCK_WEBHOOK_SECRET) &&
    env.PAYMENT_PROVIDER !== "oceanpayment"
  );
}

/**
 * Selects the active PaymentProvider from runtime env without silent downgrade.
 * - PAYMENT_PROVIDER=oceanpayment requires complete Oceanpayment credentials; never falls back to Mock.
 * - Mock checkout is only active when explicitly enabled via ALLOW_MOCK_PAYMENTS=true or local development.
 */
export function getPaymentProvider(env: RuntimeEnv): PaymentProvider | null {
  if (env.PAYMENT_PROVIDER === "oceanpayment") {
    if (!isOceanpaymentConfigured(env)) {
      return null;
    }
    return new OceanpaymentProvider({
      account: env.OCEANPAYMENT_ACCOUNT!,
      terminal: env.OCEANPAYMENT_TERMINAL!,
      secureCode: env.OCEANPAYMENT_SECURE_CODE!,
      apiUrl: env.OCEANPAYMENT_API_URL,
    });
  }

  if (env.PAYMENT_PROVIDER === "mock") {
    if (!isMockPaymentsAllowed(env)) {
      return null;
    }
    return new MockPaymentProvider(env.MOCK_WEBHOOK_SECRET);
  }

  // Unset PAYMENT_PROVIDER: only allow mock in explicit local/test environment
  if (isMockPaymentsAllowed(env)) {
    return new MockPaymentProvider(env.MOCK_WEBHOOK_SECRET);
  }

  return null;
}

/**
 * Resolves the provider allowed to process inbound async payment webhooks.
 * In production without Oceanpayment configured, webhooks are closed unless
 * mock webhooks are explicitly enabled for testing with a configured secret.
 */
export function getWebhookPaymentProvider(
  env: RuntimeEnv
): PaymentProvider | null {
  if (env.PAYMENT_PROVIDER === "oceanpayment") {
    if (!isOceanpaymentConfigured(env)) {
      return null;
    }
    return new OceanpaymentProvider({
      account: env.OCEANPAYMENT_ACCOUNT!,
      terminal: env.OCEANPAYMENT_TERMINAL!,
      secureCode: env.OCEANPAYMENT_SECURE_CODE!,
      apiUrl: env.OCEANPAYMENT_API_URL,
    });
  }

  if (isMockWebhookEnabled(env)) {
    return new MockPaymentProvider(env.MOCK_WEBHOOK_SECRET);
  }

  return null;
}

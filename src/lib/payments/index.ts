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

export function isOceanpaymentUrlConsistent(env: RuntimeEnv): boolean {
  let parsed: URL;
  try {
    parsed = new URL(env.OCEANPAYMENT_API_URL);
  } catch {
    return false;
  }

  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname.toLowerCase();
  const isKnownSandboxUrl =
    host.startsWith("test-") || path.includes("/test");
  const isKnownProductionUrl =
    host === "secure.oceanpayment.com" && !path.includes("/test");

  if (env.OCEANPAYMENT_ENV === "sandbox" && isKnownProductionUrl) {
    return false;
  }
  if (env.OCEANPAYMENT_ENV === "production" && isKnownSandboxUrl) {
    return false;
  }
  return parsed.protocol === "https:";
}

export function isOceanpaymentConfigured(env: RuntimeEnv): boolean {
  return Boolean(
    env.OCEANPAYMENT_ACCOUNT &&
      env.OCEANPAYMENT_TERMINAL &&
      env.OCEANPAYMENT_SECURE_CODE &&
      isOceanpaymentUrlConsistent(env)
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

export interface CheckoutGatewayStatus {
  mode: "oceanpayment" | "mock" | "unconfigured";
  oceanpaymentReady: boolean;
  oceanpaymentEnv: "sandbox" | "production";
  configMismatch: boolean;
}

export function getCheckoutGatewayStatus(
  env: RuntimeEnv
): CheckoutGatewayStatus {
  const hasCredentials = Boolean(
    env.OCEANPAYMENT_ACCOUNT &&
      env.OCEANPAYMENT_TERMINAL &&
      env.OCEANPAYMENT_SECURE_CODE
  );
  const configMismatch = hasCredentials && !isOceanpaymentUrlConsistent(env);
  const provider = getPaymentProvider(env);
  return {
    mode: provider ? provider.name : "unconfigured",
    oceanpaymentReady: isOceanpaymentConfigured(env),
    oceanpaymentEnv: env.OCEANPAYMENT_ENV ?? "sandbox",
    configMismatch,
  };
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
      methods: env.OCEANPAYMENT_METHODS,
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
      methods: env.OCEANPAYMENT_METHODS,
    });
  }

  if (isMockWebhookEnabled(env)) {
    return new MockPaymentProvider(env.MOCK_WEBHOOK_SECRET);
  }

  return null;
}

import type { RuntimeEnv } from "@/db";
import { MockPaymentProvider } from "./mock";
import { OceanpaymentProvider } from "./oceanpayment";
import type { PaymentProvider } from "./types";

export * from "./types";
export { MockPaymentProvider } from "./mock";
export {
  OceanpaymentProvider,
  computeOceanpaymentRequestSignValue,
  computeOceanpaymentWebhookSignValue,
} from "./oceanpayment";

/**
 * Selects the active PaymentProvider from runtime env.
 * Falls back to MockPaymentProvider when Oceanpayment credentials are not yet provisioned.
 */
export function getPaymentProvider(env: RuntimeEnv): PaymentProvider {
  if (
    env.PAYMENT_PROVIDER === "oceanpayment" &&
    env.OCEANPAYMENT_ACCOUNT &&
    env.OCEANPAYMENT_TERMINAL &&
    env.OCEANPAYMENT_SECURE_CODE
  ) {
    return new OceanpaymentProvider({
      account: env.OCEANPAYMENT_ACCOUNT,
      terminal: env.OCEANPAYMENT_TERMINAL,
      secureCode: env.OCEANPAYMENT_SECURE_CODE,
      apiUrl: env.OCEANPAYMENT_API_URL,
    });
  }

  return new MockPaymentProvider();
}

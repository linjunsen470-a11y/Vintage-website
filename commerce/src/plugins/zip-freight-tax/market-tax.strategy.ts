import {
  CalculateTaxLinesArgs,
  TaxLineCalculationStrategy,
} from "@vendure/core";
import {
  getMarketByCountry,
  resolvePostalCode,
} from "./rates-and-rules";
import { getMarketOverride } from "./market-override-store";

/**
 * Pluggable tax calculation strategy for RealismThrift Global:
 * - UK (GB) & EU 27: VAT-inclusive pricing (extracts local VAT rate per member state)
 * - US: Pre-tax pricing; computes state sales tax from ZIP when state has registered nexus
 *       (with clean adapter point for TaxJar / Stripe Tax / Avalara once US volume triggers nexus).
 */
export class MarketAwareTaxLineCalculationStrategy
  implements TaxLineCalculationStrategy
{
  private readonly usNexusStates: Set<string>;

  constructor() {
    const raw = process.env.US_SALES_TAX_NEXUS_STATES ?? "";
    this.usNexusStates = new Set(
      raw
        .split(",")
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean)
    );
  }

  calculate(
    args: CalculateTaxLinesArgs
  ): Array<{ description: string; taxRate: number }> {
    const countryCode = args.order.shippingAddress?.countryCode;
    const postalCode = args.order.shippingAddress?.postalCode ?? "";

    if (!countryCode) {
      return [
        {
          description: args.applicableTaxRate.name,
          taxRate: args.applicableTaxRate.value,
        },
      ];
    }

    const market = getMarketByCountry(countryCode);
    if (!market) {
      return [{ description: "Tax", taxRate: 0 }];
    }

    if (market.pricesIncludeTax) {
      return [
        {
          description:
            market.zone === "UK"
              ? "UK VAT (Included)"
              : `${market.name} VAT (Included)`,
          taxRate: getMarketOverride(countryCode).vat ?? market.standardVatRatePercent,
        },
      ];
    }

    // US pre-tax model: resolve state from ZIP and apply tax only for configured nexus states
    const postal = resolvePostalCode("US", postalCode);
    if (!postal.valid || !postal.stateCode) {
      return [{ description: "US Sales Tax (Pending ZIP)", taxRate: 0 }];
    }

    if (
      this.usNexusStates.size > 0 &&
      !this.usNexusStates.has(postal.stateCode)
    ) {
      return [
        {
          description: `US Sales Tax (${postal.stateCode} · No Nexus)`,
          taxRate: 0,
        },
      ];
    }

    return [
      {
        description: `US Sales Tax (${postal.stateCode})`,
        taxRate: args.applicableTaxRate.value,
      },
    ];
  }
}

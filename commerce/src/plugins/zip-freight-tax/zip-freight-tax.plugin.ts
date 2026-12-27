import { Args, Query, Resolver } from "@nestjs/graphql";
import { PluginCommonModule, VendurePlugin } from "@vendure/core";
import gql from "graphql-tag";
import {
  calculateBaleDeliveryQuote,
  type DeliverySpeed,
  type SupportedCurrency,
} from "./rates-and-rules";

export const zipFreightTaxShopSchemaSdl = `
  input BaleQuoteItemInput {
    weightKg: Float!
    baseProductPriceUsdCents: Int!
    quantity: Int!
  }

  input BaleQuoteInput {
    countryCode: String!
    postalCode: String!
    speed: String!
    currencyOverride: String
    items: [BaleQuoteItemInput!]!
  }

  type BaleDeliveryQuote {
    countryCode: String!
    countryName: String!
    zone: String!
    currency: String!
    pricesIncludeTax: Boolean!
    postalValid: Boolean!
    normalizedPostalCode: String!
    stateCode: String
    postalError: String
    isRemote: Boolean!
    remoteReason: String
    productSubtotalMinor: Int!
    shippingStandardMinor: Int!
    shippingExpressMinor: Int!
    selectedSpeed: String!
    selectedShippingMinor: Int!
    remoteSurchargeMinor: Int!
    taxRatePercent: Float!
    taxAmountMinor: Int!
    taxLabel: String!
    grandTotalMinor: Int!
    standardTransitLabel: String!
    expressTransitLabel: String!
    fxRateApplied: Float!
  }

  extend type Query {
    quoteBaleDelivery(input: BaleQuoteInput!): BaleDeliveryQuote!
  }
`;

const shopSchemaExtension = gql(zipFreightTaxShopSchemaSdl);

@Resolver()
class ZipFreightTaxShopResolver {
  @Query()
  quoteBaleDelivery(
    @Args("input")
    input: {
      countryCode: string;
      postalCode: string;
      speed: string;
      currencyOverride?: string;
      items: Array<{
        weightKg: number;
        baseProductPriceUsdCents: number;
        quantity: number;
      }>;
    }
  ) {
    const speed: DeliverySpeed =
      input.speed === "express" ? "express" : "standard";
    const currencyOverride =
      input.currencyOverride === "USD" ||
      input.currencyOverride === "GBP" ||
      input.currencyOverride === "EUR"
        ? (input.currencyOverride as SupportedCurrency)
        : undefined;
    const nexusStates = (process.env.US_SALES_TAX_NEXUS_STATES ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const quote = calculateBaleDeliveryQuote({
      countryCode: input.countryCode,
      postalCode: input.postalCode,
      speed,
      items: input.items,
      currencyOverride,
      usNexusStates: nexusStates,
    });

    return {
      countryCode: quote.countryCode,
      countryName: quote.countryName,
      zone: quote.zone,
      currency: quote.currency,
      pricesIncludeTax: quote.pricesIncludeTax,
      postalValid: quote.postal.valid,
      normalizedPostalCode: quote.postal.normalizedPostalCode,
      stateCode: quote.postal.stateCode ?? null,
      postalError: quote.postal.error ?? null,
      isRemote: quote.postal.isRemote,
      remoteReason: quote.postal.remoteReason ?? null,
      productSubtotalMinor: quote.productSubtotalMinor,
      shippingStandardMinor: quote.shippingStandardMinor,
      shippingExpressMinor: quote.shippingExpressMinor,
      selectedSpeed: quote.selectedSpeed,
      selectedShippingMinor: quote.selectedShippingMinor,
      remoteSurchargeMinor: quote.remoteSurchargeMinor,
      taxRatePercent: quote.taxRatePercent,
      taxAmountMinor: quote.taxAmountMinor,
      taxLabel: quote.taxLabel,
      grandTotalMinor: quote.grandTotalMinor,
      standardTransitLabel: quote.standardTransitLabel,
      expressTransitLabel: quote.expressTransitLabel,
      fxRateApplied: quote.fxRateApplied,
    };
  }
}

@VendurePlugin({
  imports: [PluginCommonModule],
  shopApiExtensions: {
    schema: shopSchemaExtension,
    resolvers: [ZipFreightTaxShopResolver],
  },
  compatibility: "^3.0.0",
})
export class ZipFreightTaxPlugin {}

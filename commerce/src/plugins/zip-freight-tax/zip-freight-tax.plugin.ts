import { Args, Mutation, Query, Resolver } from "@nestjs/graphql";
import {
  Allow,
  Ctx,
  Permission,
  PluginCommonModule,
  RequestContext,
  VendurePlugin,
} from "@vendure/core";
import gql from "graphql-tag";
import {
  getMarketOverride,
  isMarketEnabled,
} from "./market-override-store";
import { MarketShippingRule } from "./market-rule.entity";
import {
  MarketRulesService,
  type UpdateMarketShippingRuleInput,
} from "./market-rules.service";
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

export const zipFreightTaxAdminSchemaSdl = `
  type MarketForwarderRateBand {
    zone: String!
    minWeightKg: Float!
    maxWeightKg: Float!
    standardUsdCents: Int!
    expressUsdCents: Int!
    remoteSurchargeUsdCents: Int!
    standardTransitLabel: String!
    expressTransitLabel: String!
  }

  type MarketShippingRuleView {
    code: String!
    name: String!
    zone: String!
    currency: String!
    enabled: Boolean!
    vatRatePercent: Float!
    fxRatePerUsd: Float!
    fxBufferPercent: Float!
    rates: [MarketForwarderRateBand!]!
  }

  input MarketRateBandInput {
    minWeightKg: Float!
    maxWeightKg: Float!
    standardUsdCents: Int!
    expressUsdCents: Int!
    remoteSurchargeUsdCents: Int!
  }

  input UpdateMarketShippingRuleInput {
    code: String!
    enabled: Boolean!
    vatRatePercent: Float!
    fxRatePerUsd: Float!
    fxBufferPercent: Float!
    rates: [MarketRateBandInput!]!
  }

  extend type Query {
    marketShippingRules: [MarketShippingRuleView!]!
  }

  extend type Mutation {
    updateMarketShippingRule(input: UpdateMarketShippingRuleInput!): MarketShippingRuleView!
  }
`;

const shopSchemaExtension = gql(zipFreightTaxShopSchemaSdl);
const adminSchemaExtension = gql(zipFreightTaxAdminSchemaSdl);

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
    const normalizedCountry = input.countryCode.trim().toUpperCase();
    if (!isMarketEnabled(normalizedCountry)) {
      throw new Error(`Shipping quotes are currently disabled for ${normalizedCountry}.`);
    }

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
      countryCode: normalizedCountry,
      postalCode: input.postalCode,
      speed,
      items: input.items,
      currencyOverride,
      usNexusStates: nexusStates,
      ...getMarketOverride(normalizedCountry),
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

@Resolver()
class ZipFreightTaxAdminResolver {
  constructor(private readonly marketRulesService: MarketRulesService) {}

  @Allow(Permission.ReadSettings)
  @Query()
  async marketShippingRules(@Ctx() ctx: RequestContext) {
    return this.marketRulesService.listRules(ctx);
  }

  @Allow(Permission.UpdateSettings)
  @Mutation()
  async updateMarketShippingRule(
    @Ctx() ctx: RequestContext,
    @Args("input") input: UpdateMarketShippingRuleInput
  ) {
    return this.marketRulesService.upsertRule(ctx, input);
  }
}

@VendurePlugin({
  imports: [PluginCommonModule],
  entities: [MarketShippingRule],
  providers: [MarketRulesService],
  exports: [MarketRulesService],
  shopApiExtensions: {
    schema: shopSchemaExtension,
    resolvers: [ZipFreightTaxShopResolver],
  },
  adminApiExtensions: {
    schema: adminSchemaExtension,
    resolvers: [ZipFreightTaxAdminResolver],
  },
  compatibility: "^3.0.0",
})
export class ZipFreightTaxPlugin {}

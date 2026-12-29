import { Injectable, OnApplicationBootstrap } from "@nestjs/common";
import {
  Logger,
  RequestContext,
  TransactionalConnection,
} from "@vendure/core";
import {
  replaceCachedMarketOverrides,
  setCachedMarketOverride,
  type MarketOverrideConfig,
} from "./market-override-store";
import { MarketShippingRule } from "./market-rule.entity";
import {
  FORWARDER_RATE_TABLE,
  SUPPORTED_MARKETS,
  getFxRatesFromEnv,
  type CountryMarketConfig,
  type ForwarderRateRow,
  type SupportedCurrency,
} from "./rates-and-rules";

export interface MarketShippingRuleView {
  code: string;
  name: string;
  zone: CountryMarketConfig["zone"];
  currency: SupportedCurrency;
  enabled: boolean;
  vatRatePercent: number;
  fxRatePerUsd: number;
  fxBufferPercent: number;
  rates: ForwarderRateRow[];
}

export interface MarketRateBandInput {
  minWeightKg: number;
  maxWeightKg: number;
  standardUsdCents: number;
  expressUsdCents: number;
  remoteSurchargeUsdCents: number;
}

export interface UpdateMarketShippingRuleInput {
  code: string;
  enabled: boolean;
  vatRatePercent: number;
  fxRatePerUsd: number;
  fxBufferPercent: number;
  rates: MarketRateBandInput[];
}

function buildDefaultConfig(market: CountryMarketConfig): MarketOverrideConfig {
  const fx = getFxRatesFromEnv();
  return {
    code: market.code,
    enabled: true,
    vat: market.standardVatRatePercent,
    fx:
      market.currency === "USD"
        ? 1
        : market.currency === "GBP"
          ? fx.gbpPerUsd
          : fx.eurPerUsd,
    buffer: market.currency === "USD" ? 0 : fx.bufferPercent,
    rates: FORWARDER_RATE_TABLE.filter((r) => r.zone === market.zone).map(
      (r) => ({ ...r })
    ),
  };
}

function assertNumberInRange(
  value: number,
  field: string,
  min: number,
  max: number,
  precision = 0
): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < min ||
    value > max ||
    Number(value.toFixed(precision)) !== value
  ) {
    throw new Error(
      `Invalid ${field}: expected a finite number between ${min} and ${max} (max ${precision} decimal places).`
    );
  }
  return value;
}

function rowToOverride(row: MarketShippingRule): MarketOverrideConfig | null {
  const market = SUPPORTED_MARKETS.find((m) => m.code === row.code);
  if (!market) return null;
  try {
    const parsed = JSON.parse(row.ratesJson) as ForwarderRateRow[];
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    return {
      code: row.code,
      enabled: Boolean(row.enabled),
      vat: row.vatRatePercent,
      fx: row.fxRatePerUsd,
      buffer: row.fxBufferPercent,
      rates: parsed,
    };
  } catch {
    return null;
  }
}

function toView(
  market: CountryMarketConfig,
  config: MarketOverrideConfig
): MarketShippingRuleView {
  return {
    code: market.code,
    name: market.name,
    zone: market.zone,
    currency: market.currency,
    enabled: config.enabled,
    vatRatePercent: config.vat,
    fxRatePerUsd: config.fx,
    fxBufferPercent: config.buffer,
    rates: config.rates,
  };
}

@Injectable()
export class MarketRulesService implements OnApplicationBootstrap {
  constructor(private readonly connection: TransactionalConnection) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      const rows = await this.connection.rawConnection
        .getRepository(MarketShippingRule)
        .find();
      const loaded = rows
        .map((row) => rowToOverride(row))
        .filter((item): item is MarketOverrideConfig => item !== null);
      replaceCachedMarketOverrides(loaded);
    } catch (err) {
      // Allow pre-migration boots and minimal test harnesses without crashing
      Logger.warn(
        `Unable to load market_shipping_rule overrides at startup: ${
          err instanceof Error ? err.message : String(err)
        }`,
        "ZipFreightTaxPlugin"
      );
    }
  }

  async listRules(ctx: RequestContext): Promise<MarketShippingRuleView[]> {
    const rows = await this.connection
      .getRepository(ctx, MarketShippingRule)
      .find();
    const byCode = new Map<string, MarketOverrideConfig>();
    for (const row of rows) {
      const parsed = rowToOverride(row);
      if (parsed) byCode.set(parsed.code, parsed);
    }
    return SUPPORTED_MARKETS.map((market) =>
      toView(market, byCode.get(market.code) ?? buildDefaultConfig(market))
    );
  }

  async upsertRule(
    ctx: RequestContext,
    input: UpdateMarketShippingRuleInput
  ): Promise<MarketShippingRuleView> {
    const code = input.code.trim().toUpperCase();
    const market = SUPPORTED_MARKETS.find((m) => m.code === code);
    if (!market) {
      throw new Error(`Unsupported market country code: ${input.code}`);
    }
    if (typeof input.enabled !== "boolean") {
      throw new Error("enabled must be a boolean.");
    }

    const isUsd = market.currency === "USD";
    const vat = isUsd
      ? 0
      : assertNumberInRange(input.vatRatePercent, "vatRatePercent", 0, 100, 2);
    const fx = isUsd
      ? 1
      : assertNumberInRange(input.fxRatePerUsd, "fxRatePerUsd", 0.01, 5, 6);
    const buffer = isUsd
      ? 0
      : assertNumberInRange(input.fxBufferPercent, "fxBufferPercent", 0, 100, 2);

    const defaults = buildDefaultConfig(market);
    if (
      !Array.isArray(input.rates) ||
      input.rates.length !== defaults.rates.length
    ) {
      throw new Error(
        `Expected exactly ${defaults.rates.length} forwarder weight bands for ${code}.`
      );
    }

    const rates: ForwarderRateRow[] = defaults.rates.map((baseRow, idx) => {
      const candidate = input.rates[idx];
      if (
        candidate.minWeightKg !== baseRow.minWeightKg ||
        candidate.maxWeightKg !== baseRow.maxWeightKg
      ) {
        throw new Error(
          `Weight band mismatch at index ${idx} for ${code}: expected ${baseRow.minWeightKg}–${baseRow.maxWeightKg} kg.`
        );
      }
      return {
        ...baseRow,
        standardUsdCents: assertNumberInRange(
          candidate.standardUsdCents,
          "standardUsdCents",
          0,
          1_000_000,
          0
        ),
        expressUsdCents: assertNumberInRange(
          candidate.expressUsdCents,
          "expressUsdCents",
          0,
          1_000_000,
          0
        ),
        remoteSurchargeUsdCents: assertNumberInRange(
          candidate.remoteSurchargeUsdCents,
          "remoteSurchargeUsdCents",
          0,
          1_000_000,
          0
        ),
      };
    });

    const override: MarketOverrideConfig = {
      code: market.code,
      enabled: input.enabled,
      vat,
      fx,
      buffer,
      rates,
    };

    await this.connection.withTransaction(ctx, async (txCtx) => {
      const repo = this.connection.getRepository(txCtx, MarketShippingRule);
      const existing = await repo.findOne({ where: { code: market.code } });
      if (existing) {
        existing.enabled = override.enabled;
        existing.vatRatePercent = override.vat;
        existing.fxRatePerUsd = override.fx;
        existing.fxBufferPercent = override.buffer;
        existing.ratesJson = JSON.stringify(override.rates);
        await repo.save(existing);
      } else {
        await repo.save(
          repo.create({
            code: market.code,
            enabled: override.enabled,
            vatRatePercent: override.vat,
            fxRatePerUsd: override.fx,
            fxBufferPercent: override.buffer,
            ratesJson: JSON.stringify(override.rates),
          })
        );
      }
    });

    setCachedMarketOverride(override);
    return toView(market, override);
  }
}

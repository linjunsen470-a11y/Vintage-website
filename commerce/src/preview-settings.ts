import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import {
  Channel,
  ProductVariantPrice,
  TransactionalConnection,
  type RequestContext,
} from "@vendure/core";
import {
  FORWARDER_RATE_TABLE,
  SUPPORTED_MARKETS,
  getFxRatesFromEnv,
  type CountryMarketConfig,
} from "./plugins/zip-freight-tax/rates-and-rules";
import bales from "./seed/preview-bales.json";

function defaults(m: CountryMarketConfig) {
  const fx = getFxRatesFromEnv();
  return {
    code: m.code,
    name: m.name,
    currency: m.currency,
    enabled: true,
    vat: m.standardVatRatePercent,
    fx:
      m.currency === "USD"
        ? 1
        : m.currency === "GBP"
          ? fx.gbpPerUsd
          : fx.eurPerUsd,
    buffer: m.currency === "USD" ? 0 : fx.bufferPercent,
    rates: FORWARDER_RATE_TABLE.filter((r) => r.zone === m.zone),
  };
}
type Settings = ReturnType<typeof defaults>;
type Rule = Settings & { revision: string; prices: Record<string, number> };
const scope = new AsyncLocalStorage<Settings>();
export function withSettings<T>(settings: Settings, fn: () => T) {
  if (!settings.enabled) throw Error();
  return scope.run(settings, fn);
}
export function overrides(code: string) {
  const rule = scope.getStore();
  if (!rule || rule.code !== code) return {};
  return {
    rates: rule.rates,
    vat: rule.vat,
    fx: { gbpPerUsd: rule.fx, eurPerUsd: rule.fx, bufferPercent: rule.buffer },
  };
}

function numberIn(n: number, min: number, max: number, precision = 0) {
  if (
    !Number.isFinite(n) ||
    n < min ||
    n > max ||
    Number(n.toFixed(precision)) !== n
  )
    throw Error();
  return n;
}

export async function markets(
  db: TransactionalConnection,
  ctx: RequestContext,
) {
  await db.rawConnection.query(
    "CREATE TABLE IF NOT EXISTS preview_market (code text PRIMARY KEY, settings jsonb NOT NULL)",
  );
  for (const m of SUPPORTED_MARKETS)
    await db.rawConnection.query(
      "INSERT INTO preview_market VALUES ($1,$2) ON CONFLICT DO NOTHING",
      [m.code, defaults(m)],
    );
  async function read(code: string, tx?: RequestContext): Promise<Settings> {
    const [row] = await db
      .getRepository(tx, ProductVariantPrice)
      .query("SELECT settings FROM preview_market WHERE code=$1", [code]);
    if (row.settings.code !== code) throw Error();
    return row.settings;
  }
  async function run({ action, rule }: { action: string; rule: Rule }) {
    return db.withTransaction(ctx, async (tx) => {
      const repo = db.getRepository(tx, ProductVariantPrice);
      await repo.query("SELECT pg_advisory_xact_lock(873204)");
      const rows = await repo
        .createQueryBuilder("price")
        .innerJoinAndSelect("price.variant", "variant")
        .where("variant.sku IN (:...skus)", { skus: bales.map((b) => b.sku) })
        .orderBy("variant.sku")
        .setLock("pessimistic_write", undefined, ["price"])
        .getMany();
      const channels = await db.getRepository(tx, Channel).find();
      function matches(r: ProductVariantPrice, currency: string) {
        const token =
          currency === "USD"
            ? ctx.channel.token
            : currency === "GBP"
              ? "realismthrift-uk"
              : "realismthrift-eu";
        return (
          r.currencyCode === currency &&
          r.channelId === channels.find((c) => c.token === token)?.id
        );
      }
      async function list() {
        const configs: { settings: Settings }[] = await repo.query(
          "SELECT settings FROM preview_market ORDER BY code",
        );
        return configs.map(({ settings: s }) => {
          const prices = Object.fromEntries(
            rows
              .filter((r) => matches(r, s.currency))
              .map((r) => [r.variant.sku, r.price]),
          );
          if (Object.keys(prices).length !== bales.length) throw Error();
          const revision = createHash("sha256")
            .update(JSON.stringify([s, prices]))
            .digest("hex");
          return { ...s, prices, revision };
        });
      }
      const rules = await list();
      if (action === "list") return { rules };
      const old = rules.find((r) => r.code === rule.code);
      if (
        action !== "save" ||
        !old ||
        rule.revision !== old.revision ||
        typeof rule.enabled !== "boolean"
      )
        throw Error();
      const usd = old.currency === "USD";
      const settings: Settings = {
        code: old.code,
        name: old.name,
        currency: old.currency,
        enabled: rule.enabled,
        vat: usd ? 0 : numberIn(rule.vat, 0, 100, 2),
        fx: usd ? 1 : numberIn(rule.fx, 0.01, 5, 6),
        buffer: usd ? 0 : numberIn(rule.buffer, 0, 100, 2),
        rates: old.rates.map((r, i) => ({
          ...r,
          standardUsdCents: numberIn(
            rule.rates[i].standardUsdCents,
            0,
            1000000,
          ),
          expressUsdCents: numberIn(rule.rates[i].expressUsdCents, 0, 1000000),
          remoteSurchargeUsdCents: numberIn(
            rule.rates[i].remoteSurchargeUsdCents,
            0,
            1000000,
          ),
        })),
      };
      const prices = Object.fromEntries(
        bales.map(({ sku }) => [sku, numberIn(rule.prices[sku], 1, 1000000)]),
      );
      if (
        !isDeepStrictEqual(rule, {
          ...settings,
          prices,
          revision: old.revision,
        })
      )
        throw Error();
      for (const row of rows) {
        const sku = row.variant.sku;
        if (matches(row, old.currency) && prices[sku] !== row.price) {
          row.price = prices[sku];
          await repo.update(row.id, { price: row.price });
        }
      }
      await repo.query("UPDATE preview_market SET settings=$1 WHERE code=$2", [
        settings,
        old.code,
      ]);
      return { rules: await list() };
    });
  }
  return { read, run };
}
export type Markets = Awaited<ReturnType<typeof markets>>;

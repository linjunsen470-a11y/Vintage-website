import { AsyncLocalStorage } from "node:async_hooks";
import type { ForwarderRateRow, FxRatesConfig } from "./rates-and-rules";

export interface MarketOverrideConfig {
  code: string;
  enabled: boolean;
  vat: number;
  fx: number;
  buffer: number;
  rates: ForwarderRateRow[];
}

export interface ResolvedMarketOverride {
  rates?: ForwarderRateRow[];
  vat?: number;
  fx?: FxRatesConfig;
}

const requestScope = new AsyncLocalStorage<MarketOverrideConfig>();
const ruleCache = new Map<string, MarketOverrideConfig>();

function normalizeCode(code: string): string {
  return code.trim().toUpperCase();
}

export function withMarketOverride<T>(
  config: MarketOverrideConfig,
  fn: () => T
): T {
  return requestScope.run(
    { ...config, code: normalizeCode(config.code) },
    fn
  );
}

export function setCachedMarketOverride(config: MarketOverrideConfig): void {
  const normalized = normalizeCode(config.code);
  ruleCache.set(normalized, { ...config, code: normalized });
}

export function replaceCachedMarketOverrides(
  configs: MarketOverrideConfig[]
): void {
  ruleCache.clear();
  for (const config of configs) {
    setCachedMarketOverride(config);
  }
}

export function clearCachedMarketOverrides(): void {
  ruleCache.clear();
}

function getActiveRule(code: string): MarketOverrideConfig | undefined {
  const normalized = normalizeCode(code);
  const scoped = requestScope.getStore();
  if (scoped && scoped.code === normalized) {
    return scoped;
  }
  return ruleCache.get(normalized);
}

export function isMarketEnabled(code: string): boolean {
  const rule = getActiveRule(code);
  return rule ? rule.enabled : true;
}

export function getMarketOverride(code: string): ResolvedMarketOverride {
  const rule = getActiveRule(code);
  if (!rule) return {};
  return {
    rates: rule.rates,
    vat: rule.vat,
    fx: {
      gbpPerUsd: rule.fx,
      eurPerUsd: rule.fx,
      bufferPercent: rule.buffer,
    },
  };
}

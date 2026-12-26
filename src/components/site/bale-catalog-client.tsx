"use client";

import * as React from "react";
import Link from "next/link";
import { Plane, RotateCcw, Ship } from "lucide-react";
import { BaleCard } from "@/components/site/bale-card";
import {
  type BaleCategory,
  type BaleProduct,
  type BaleTier,
  type DestinationRegion,
  type ShippingMethod,
} from "@/lib/catalog";
import { cn } from "@/lib/utils";

type CategoryFilter = "all" | BaleCategory;
type TierFilter = "all" | BaleTier;

export interface BaleCatalogClientProps {
  bales: BaleProduct[];
  initialCategory?: string;
  initialTier?: string;
}

function normalizeCategory(value?: string): CategoryFilter {
  if (value === "hoodies" || value === "trousers" || value === "mixed") {
    return value;
  }
  return "all";
}

function normalizeTier(value?: string): TierFilter {
  if (value === "trial" || value === "style" || value === "standard") {
    return value;
  }
  return "all";
}

const CATEGORY_OPTIONS: Array<{ value: CategoryFilter; label: string }> = [
  { value: "all", label: "All categories" },
  { value: "hoodies", label: "Hoodies" },
  { value: "trousers", label: "Trousers" },
  { value: "mixed", label: "Mixed Starter" },
];

const TIER_OPTIONS: Array<{ value: TierFilter; label: string }> = [
  { value: "all", label: "All weights" },
  { value: "trial", label: "Trial (15–20 kg)" },
  { value: "style", label: "Style (25 kg)" },
  { value: "standard", label: "Standard (45 kg)" },
];

const REGION_OPTIONS: Array<{ value: DestinationRegion; label: string }> = [
  { value: "US", label: "United States" },
  { value: "EU", label: "European Union" },
  { value: "UK", label: "United Kingdom" },
];

export function BaleCatalogClient({
  bales,
  initialCategory,
  initialTier,
}: BaleCatalogClientProps) {
  const [category, setCategory] = React.useState<CategoryFilter>(() =>
    normalizeCategory(initialCategory)
  );
  const [tier, setTier] = React.useState<TierFilter>(() =>
    normalizeTier(initialTier)
  );
  const [shippingMethod, setShippingMethod] =
    React.useState<ShippingMethod>("sea_truck_ddp");
  const [region, setRegion] = React.useState<DestinationRegion>("US");

  const filteredBales = React.useMemo(() => {
    return bales.filter((bale) => {
      const matchesCategory = category === "all" || bale.category === category;
      const matchesTier = tier === "all" || bale.tier === tier;
      return matchesCategory && matchesTier;
    });
  }, [bales, category, tier]);

  const categoryCounts = React.useMemo(() => {
    const counts: Record<CategoryFilter, number> = {
      all: bales.length,
      hoodies: 0,
      trousers: 0,
      mixed: 0,
    };
    for (const bale of bales) {
      counts[bale.category] += 1;
    }
    return counts;
  }, [bales]);

  const hasActiveFilter = category !== "all" || tier !== "all";

  const resetFilters = () => {
    setCategory("all");
    setTier("all");
  };

  return (
    <div className="space-y-8">
      <search
        aria-label="Filter vintage bale catalog and preview DDP freight rates"
        className="border border-rule bg-paper-ledger p-4 sm:p-6"
      >
        <div className="grid gap-6 lg:grid-cols-12">
          <fieldset className="lg:col-span-5">
            <legend className="text-xs font-semibold text-ink">
              Garment category
            </legend>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {CATEGORY_OPTIONS.map((option) => {
                const active = category === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCategory(option.value)}
                    className={cn(
                      "inline-flex min-h-10 items-center gap-1.5 rounded-[2px] border px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer",
                      active
                        ? "border-forest bg-forest text-paper"
                        : "border-rule bg-paper text-ink hover:border-ink"
                    )}
                  >
                    <span>{option.label}</span>
                    <span
                      className={cn(
                        "font-measurement text-[11px]",
                        active ? "text-paper/80" : "text-ink-muted"
                      )}
                    >
                      {categoryCounts[option.value]}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="lg:col-span-4">
            <legend className="text-xs font-semibold text-ink">
              Bale weight tier
            </legend>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {TIER_OPTIONS.map((option) => {
                const active = tier === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTier(option.value)}
                    className={cn(
                      "inline-flex min-h-10 items-center rounded-[2px] border px-3 py-2 text-xs font-medium transition-colors cursor-pointer",
                      active
                        ? "border-ink bg-ink text-paper"
                        : "border-rule bg-paper text-ink hover:border-ink"
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="lg:col-span-3">
            <legend className="text-xs font-semibold text-ink">
              Destination market
            </legend>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {REGION_OPTIONS.map((option) => {
                const active = region === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setRegion(option.value)}
                    className={cn(
                      "inline-flex min-h-10 items-center rounded-[2px] border px-3 py-2 font-measurement text-xs font-medium transition-colors cursor-pointer",
                      active
                        ? "border-forest bg-forest-soft text-forest"
                        : "border-rule bg-paper text-ink hover:border-ink"
                    )}
                    title={option.label}
                  >
                    {option.value}
                  </button>
                );
              })}
            </div>
          </fieldset>
        </div>

        <div className="mt-5 flex flex-col gap-4 border-t border-rule pt-5 sm:flex-row sm:items-center sm:justify-between">
          <fieldset>
            <legend className="sr-only">
              Preview landed cost by DDP freight method
            </legend>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-ink mr-1">
                DDP freight preview:
              </span>
              <button
                type="button"
                aria-pressed={shippingMethod === "sea_truck_ddp"}
                onClick={() => setShippingMethod("sea_truck_ddp")}
                className={cn(
                  "inline-flex min-h-10 items-center gap-2 rounded-[2px] border px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer",
                  shippingMethod === "sea_truck_ddp"
                    ? "border-forest bg-forest text-paper"
                    : "border-rule bg-paper text-ink hover:border-ink"
                )}
              >
                <Ship className="size-3.5" aria-hidden="true" />
                <span>Sea-Truck DDP · 20–35d</span>
              </button>
              <button
                type="button"
                aria-pressed={shippingMethod === "air_ddp"}
                onClick={() => setShippingMethod("air_ddp")}
                className={cn(
                  "inline-flex min-h-10 items-center gap-2 rounded-[2px] border px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer",
                  shippingMethod === "air_ddp"
                    ? "border-forest bg-forest text-paper"
                    : "border-rule bg-paper text-ink hover:border-ink"
                )}
              >
                <Plane className="size-3.5" aria-hidden="true" />
                <span>Air DDP · 8–12d</span>
              </button>
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center gap-3">
            <p
              role="status"
              aria-live="polite"
              className="font-measurement text-xs text-ink-muted"
            >
              Showing <span className="font-medium text-ink">{filteredBales.length}</span>{" "}
              of {bales.length} bales ·{" "}
              {shippingMethod === "air_ddp" ? "Air DDP" : "Sea-Truck DDP"} ({region})
            </p>
            {hasActiveFilter ? (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-[2px] border border-rule bg-paper px-3 py-1.5 text-xs font-medium text-ink hover:border-ink cursor-pointer"
              >
                <RotateCcw className="size-3" aria-hidden="true" />
                <span>Reset filters</span>
              </button>
            ) : null}
          </div>
        </div>
      </search>

      {filteredBales.length > 0 ? (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredBales.map((bale, index) => (
            <BaleCard
              key={bale.id}
              bale={bale}
              shippingMethod={shippingMethod}
              region={region}
              priorityImage={index < 3}
            />
          ))}
        </div>
      ) : (
        <div className="border border-rule bg-paper-ledger p-8 text-center">
          <h2 className="font-serif text-2xl font-medium text-ink">
            No bales match this filter combination
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
            Mixed starter splits are currently packed in the 15 kg trial format.
            Reset your filters or request a custom 200 kg+ split directly from
            our sorting floor.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex min-h-11 items-center justify-center rounded-[2px] border border-forest bg-forest px-5 py-2.5 text-sm font-medium text-paper hover:bg-forest-hover cursor-pointer"
            >
              Show all 12 bales
            </button>
            <Link
              href="/bulk"
              className="inline-flex min-h-11 items-center justify-center rounded-[2px] border border-ink bg-transparent px-5 py-2.5 text-sm font-medium text-ink hover:bg-paper-raised"
            >
              Request custom 200 kg+ mix
            </Link>
          </div>
        </div>
      )}

      <div className="flex flex-col justify-between gap-4 border border-rule bg-paper-raised p-5 sm:flex-row sm:items-center sm:p-6">
        <div>
          <h2 className="font-serif text-xl font-medium text-ink">
            Ordering 200 kg or more?
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-ink-muted">
            Unlock lower per-kg factory rates, custom size-curve splits, and
            apply 100% of your trial bale value (up to $350) directly to your
            first bulk shipment invoice.
          </p>
        </div>
        <Link
          href="/bulk"
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-[2px] border border-ink bg-paper-ledger px-5 py-2.5 text-sm font-medium text-ink transition-colors hover:border-forest hover:bg-forest hover:text-paper"
        >
          View 200 kg+ bulk rates
        </Link>
      </div>
    </div>
  );
}

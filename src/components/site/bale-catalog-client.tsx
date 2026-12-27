"use client";

import * as React from "react";
import Link from "next/link";
import { Heart, Plane, RotateCcw, Search, Ship } from "lucide-react";
import { BaleCard } from "@/components/site/bale-card";
import {
  calculateDdpPricing,
  type BaleCategory,
  type BaleProduct,
  type BaleTier,
  type DestinationRegion,
  type ShippingMethod,
} from "@/lib/catalog";
import { useSavedBales } from "@/lib/saved-bales";
import { cn } from "@/lib/utils";

type CategoryFilter = "all" | BaleCategory;
type TierFilter = "all" | BaleTier;
type SortOption = "featured" | "per_piece_low" | "price_low" | "price_high";

export interface BaleCatalogClientProps {
  bales: BaleProduct[];
  initialCategory?: string;
  initialTier?: string;
  initialQuery?: string;
  initialSavedOnly?: boolean;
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
  initialQuery = "",
  initialSavedOnly = false,
}: BaleCatalogClientProps) {
  const savedSlugs = useSavedBales();
  const [category, setCategory] = React.useState<CategoryFilter>(() =>
    normalizeCategory(initialCategory)
  );
  const [tier, setTier] = React.useState<TierFilter>(() =>
    normalizeTier(initialTier)
  );
  const [searchQuery, setSearchQuery] = React.useState<string>(initialQuery);
  const [savedOnly, setSavedOnly] = React.useState<boolean>(initialSavedOnly);
  const [shippingMethod, setShippingMethod] =
    React.useState<ShippingMethod>("sea_truck_ddp");
  const [region, setRegion] = React.useState<DestinationRegion>("US");
  const [sortBy, setSortBy] = React.useState<SortOption>("featured");

  const filteredBales = React.useMemo(() => {
    const terms = searchQuery
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    const matched = bales.filter((bale) => {
      if (savedOnly && !savedSlugs.includes(bale.slug)) return false;
      if (category !== "all" && bale.category !== category) return false;
      if (tier !== "all" && bale.tier !== tier) return false;
      if (terms.length > 0) {
        const haystack = [
          bale.title,
          bale.subtitle,
          bale.skuCode,
          bale.category,
          bale.tier,
          `${bale.weightKg}kg`,
          bale.grade,
          bale.fabricSpec,
        ]
          .join(" ")
          .toLowerCase();
        if (!terms.every((term) => haystack.includes(term))) {
          return false;
        }
      }
      return true;
    });

    const sorted = [...matched];
    sorted.sort((a, b) => {
      if (sortBy === "featured") {
        return Number(b.featured) - Number(a.featured);
      }
      const aQuote = calculateDdpPricing(a, shippingMethod, region, 1);
      const bQuote = calculateDdpPricing(b, shippingMethod, region, 1);
      if (sortBy === "per_piece_low") {
        return aQuote.landedPerPieceAvgUsd - bQuote.landedPerPieceAvgUsd;
      }
      if (sortBy === "price_low") {
        return aQuote.unitTotalUsd - bQuote.unitTotalUsd;
      }
      return bQuote.unitTotalUsd - aQuote.unitTotalUsd;
    });

    return sorted;
  }, [bales, category, tier, searchQuery, savedOnly, savedSlugs, sortBy, shippingMethod, region]);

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

  const hasActiveFilter =
    category !== "all" ||
    tier !== "all" ||
    searchQuery.trim().length > 0 ||
    savedOnly;

  const resetFilters = () => {
    setCategory("all");
    setTier("all");
    setSearchQuery("");
    setSavedOnly(false);
    setSortBy("featured");
  };

  return (
    <div className="space-y-8">
      <search
        aria-label="Filter vintage bale catalog and preview DDP freight rates"
        className="border border-rule bg-paper-ledger p-4 sm:p-6"
      >
        {/* Row 1: Search + Saved + Sort */}
        <div className="grid gap-4 border-b border-rule pb-5 md:grid-cols-12 md:items-end">
          <div className="md:col-span-6">
            <label
              htmlFor="catalog-search-input"
              className="block text-xs font-semibold text-ink"
            >
              Search bales by style, weight, or SKU
            </label>
            <div className="relative mt-1.5">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                id="catalog-search-input"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Heavyweight hoodie, double-knee, denim, 18kg, RTG-HD…"
                className="h-10 w-full rounded-[2px] border border-rule bg-paper pr-3 pl-9 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-forest"
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <label
              htmlFor="catalog-sort-select"
              className="block text-xs font-semibold text-ink"
            >
              Sort catalog
            </label>
            <select
              id="catalog-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="mt-1.5 h-10 w-full rounded-[2px] border border-rule bg-paper px-3 text-xs font-medium text-ink focus-visible:outline-2 focus-visible:outline-forest"
            >
              <option value="featured">Featured picks</option>
              <option value="per_piece_low">Lowest landed $/pc</option>
              <option value="price_low">Bale total: Low to high</option>
              <option value="price_high">Bale total: High to low</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <button
              type="button"
              aria-pressed={savedOnly}
              onClick={() => setSavedOnly((prev) => !prev)}
              className={cn(
                "inline-flex h-10 w-full items-center justify-center gap-2 rounded-[2px] border px-3 text-xs font-medium transition-colors cursor-pointer",
                savedOnly
                  ? "border-stamp bg-stamp-soft text-stamp"
                  : "border-rule bg-paper text-ink hover:border-ink"
              )}
            >
              <Heart
                className="size-3.5"
                fill={savedOnly ? "currentColor" : "none"}
                aria-hidden="true"
              />
              <span>Saved bales ({savedSlugs.length})</span>
            </button>
          </div>
        </div>

        {/* Row 2: Category, Weight Tier, Destination Market */}
        <div className="mt-5 grid gap-6 lg:grid-cols-12">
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

        {/* Row 3: DDP Freight Preview Toggle + Result Count */}
        <div className="mt-5 flex flex-col gap-4 border-t border-rule pt-5 sm:flex-row sm:items-center sm:justify-between">
          <fieldset>
            <legend className="sr-only">
              Preview landed cost by DDP freight method
            </legend>
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 text-xs font-semibold text-ink">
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
              Showing{" "}
              <span className="font-medium text-ink">
                {filteredBales.length}
              </span>{" "}
              of {bales.length} bales ·{" "}
              {shippingMethod === "air_ddp" ? "Air DDP" : "Sea-Truck DDP"} (
              {region})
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
            {savedOnly && savedSlugs.length === 0
              ? "No bales saved on this device yet"
              : "No bales match this filter combination"}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
            {savedOnly && savedSlugs.length === 0
              ? "Tap the heart button on any hoodie or trouser bale to bookmark it while comparing DDP landed costs."
              : "Reset your filters or request a custom 200 kg+ split directly from our sorting floor."}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex min-h-11 items-center justify-center rounded-[2px] border border-forest bg-forest px-5 py-2.5 text-sm font-medium text-paper hover:bg-forest-hover cursor-pointer"
            >
              Show all {bales.length} bales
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
            request up to $350 in verified trial credit on your first bulk
            shipment invoice.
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

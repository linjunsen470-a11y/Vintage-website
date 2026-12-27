"use client";

import Link from "next/link";
import { useState } from "react";
import { BaleCard } from "./bale-card";
import { useSaved } from "./saved";
import type {
  BaleProduct,
  DestinationRegion,
  ShippingMethod,
} from "@/lib/catalog";

const categories = {
  all: "All bales",
  hoodies: "Hoodies",
  trousers: "Trousers",
  mixed: "Mixed",
};
export function BaleCatalogClient({
  bales,
  initialCategory,
  initialTier,
  query,
  savedOnly,
}: {
  bales: BaleProduct[];
  initialCategory: string;
  initialTier: string;
  query: string;
  savedOnly: boolean;
}) {
  const [category, setCategory] = useState(
    Object.hasOwn(categories, initialCategory) ? initialCategory : "all",
  );
  const [tier, setTier] = useState(
    ["trial", "style", "standard"].includes(initialTier) ? initialTier : "all",
  );
  const [shipping, setShipping] = useState<ShippingMethod>("sea_truck_ddp");
  const [region, setRegion] = useState<DestinationRegion>("US");
  const [sort, setSort] = useState("featured");
  const saved = useSaved();
  const matches = bales.filter(
    (b) =>
      (!savedOnly || saved.includes(b.slug)) &&
      (category === "all" || b.category === category) &&
      (tier === "all" || b.tier === tier) &&
      query
        .toLowerCase()
        .trim()
        .split(/\s+/)
        .every((term) =>
          [
            b.title,
            b.category,
            b.tier,
            b.subtitle,
            b.skuCode,
            b.weightKg + "kg",
            b.fabricSpec,
          ]
            .join(" ")
            .toLowerCase()
            .includes(term),
        ),
  );
  const price = (b: BaleProduct) =>
    shipping === "air_ddp" ? b.airDdpUsd : b.seaDdpUsd;
  matches.sort((a, b) =>
    sort === "featured"
      ? Number(b.featured) - Number(a.featured)
      : (price(a) - price(b)) * (sort === "low" ? 1 : -1),
  );
  return (
    <>
      <div className="section-title">
        <h1>
          {savedOnly
            ? "Saved bales"
            : query
              ? `Results for “${query}”`
              : tier === "trial"
                ? "Starter bales"
                : "Shop vintage bales"}
        </h1>
        <Link href="/guide">Size &amp; grade guide</Link>
      </div>
      <p>
        Transparent pricing per bale — UK &amp; EU prices include VAT, US prices
        are pre-tax with sales tax calculated by ZIP. Piece counts are
        estimates.
      </p>
      <div className="filter-bar">
        <div>
          {Object.entries(categories).map(([id, label]) => (
            <button
              key={id}
              aria-pressed={category === id}
              onClick={() => setCategory(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <div>
          <select
            aria-label="Weight"
            value={tier}
            onChange={(e) => setTier(e.target.value)}
          >
            <option value="all">All weights</option>
            <option value="trial">15–20 kg</option>
            <option value="style">25 kg</option>
            <option value="standard">45 kg</option>
          </select>
          <select
            aria-label="Ship to"
            value={region}
            onChange={(e) => setRegion(e.target.value as DestinationRegion)}
          >
            <option value="US">United States (USD · Pre-tax)</option>
            <option value="UK">United Kingdom (GBP · VAT incl.)</option>
            <option value="EU">European Union (EUR · VAT incl.)</option>
          </select>
          <select
            aria-label="Delivery"
            value={shipping}
            onChange={(e) => setShipping(e.target.value as ShippingMethod)}
          >
            <option value="sea_truck_ddp">Standard Delivery</option>
            <option value="air_ddp">Express Delivery</option>
          </select>
          <select
            aria-label="Sort by"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="featured">Featured</option>
            <option value="low">Low to high</option>
            <option value="high">High to low</option>
          </select>
        </div>
      </div>
      <div className="results" aria-live="polite">
        {matches.length} {matches.length === 1 ? "result" : "results"} ·{" "}
        {region === "UK"
          ? "GBP (UK VAT incl.)"
          : region === "EU"
            ? "EUR (EU VAT incl.)"
            : "USD (pre-tax)"}
        {(category !== "all" || tier !== "all" || query || savedOnly) && (
          <Link
            href="/bales"
            onClick={() => {
              setTier("all");
              setCategory("all");
            }}
          >
            View all bales
          </Link>
        )}
      </div>
      {matches.length ? (
        <div className="products">
          {matches.map((bale, i) => (
            <BaleCard
              key={bale.id}
              bale={bale}
              region={region}
              shippingMethod={shipping}
              priorityImage={i < 2}
            />
          ))}
        </div>
      ) : (
        <p className="py-12">
          {savedOnly && !saved.length
            ? "Tap the heart on any bale to save it on this device."
            : "No bales match. Try another style or weight."}
        </p>
      )}
    </>
  );
}

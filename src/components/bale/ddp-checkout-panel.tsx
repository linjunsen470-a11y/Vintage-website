"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Lock,
  MapPin,
  MessageCircle,
  Minus,
  Plane,
  Plus,
  ShieldCheck,
  Truck,
  Video,
} from "lucide-react";
import type {
  BaleProduct,
  DestinationRegion,
  ShippingMethod,
} from "@/lib/catalog";
import {
  REGION_FREIGHT_ADJUSTMENT_USD,
  buildWhatsAppUrl,
  calculateDdpPricing,
  formatUsd,
} from "@/lib/catalog";
import {
  SUPPORTED_MARKETS,
  calculateMarketQuote,
  formatCurrencyMinor,
  getDefaultCountryForRegion,
  getMarketByCountry,
  resolvePostalCode,
  shippingMethodToSpeed,
} from "@/lib/market-pricing";
import {
  buildCheckoutHref,
  saveCheckoutDraft,
} from "@/lib/checkout-draft";
import { PaymentBadges } from "@/components/site/payment-badges";
import { cn } from "@/lib/utils";

export interface DdpCheckoutPanelProps {
  product: BaleProduct;
  initialRegion: DestinationRegion;
  initialShipping: ShippingMethod;
}

export function DdpCheckoutPanel({
  product,
  initialRegion,
  initialShipping,
}: DdpCheckoutPanelProps) {
  const router = useRouter();
  const preview = process.env.NEXT_PUBLIC_READ_ONLY_PREVIEW === "true";

  const [shippingMethod, setShippingMethod] =
    React.useState<ShippingMethod>(initialShipping);
  const [countryCode, setCountryCode] = React.useState<string>(
    getDefaultCountryForRegion(initialRegion)
  );
  const [postalCode, setPostalCode] = React.useState<string>("");
  const [quantity, setQuantity] = React.useState<number>(1);

  const market = getMarketByCountry(countryCode);
  const destinationRegion: DestinationRegion = market.zone;
  const maxOrderableQuantity = Math.min(10, Math.max(1, product.stockCount));
  const effectiveQuantity = Math.min(quantity, maxOrderableQuantity);
  const isOutOfStock = product.stockCount <= 0;
  const isPaused = product.active === false;

  // Single authoritative USD pricing matching /checkout and POST /api/checkout
  const calc = calculateDdpPricing(
    product,
    shippingMethod,
    destinationRegion,
    effectiveQuantity
  );
  const standardCalc = calculateDdpPricing(
    product,
    "sea_truck_ddp",
    destinationRegion,
    effectiveQuantity
  );
  const expressCalc = calculateDdpPricing(
    product,
    "air_ddp",
    destinationRegion,
    effectiveQuantity
  );
  const regionAdjustmentTotal =
    REGION_FREIGHT_ADJUSTMENT_USD[destinationRegion] * effectiveQuantity;
  const baseSubtotalUsd = calc.subtotalUsd - regionAdjustmentTotal;

  const selectedSpeed = shippingMethodToSpeed(shippingMethod);
  const postalCheck = resolvePostalCode(market.code, postalCode);
  // Read-only preview reference for upcoming Vendure multi-currency VAT/ZIP model
  const previewMarketQuote = preview
    ? calculateMarketQuote({
        countryCode: market.code,
        postalCode,
        speed: selectedSpeed,
        items: [
          {
            weightKg: product.weightKg,
            baseProductPriceUsdCents: Math.round(product.exFactoryUsd * 100),
            quantity: effectiveQuantity,
            pieceCountMin: product.pieceCountMin,
            pieceCountMax: product.pieceCountMax,
          },
        ],
      })
    : null;

  const checkoutHref = buildCheckoutHref({
    slug: product.slug,
    quantity: effectiveQuantity,
    shippingMethod,
    destinationRegion,
    countryCode: market.code,
    postalCode: postalCheck.valid ? postalCheck.normalizedPostalCode : postalCode,
  });

  const handleProceedToCheckout = () => {
    if (isOutOfStock || isPaused) return;
    saveCheckoutDraft({
      slug: product.slug,
      quantity: effectiveQuantity,
      shippingMethod,
      destinationRegion,
      countryCode: market.code,
      postalCode: postalCheck.valid
        ? postalCheck.normalizedPostalCode
        : postalCode.trim() || undefined,
    });
    router.push(checkoutHref);
  };

  const whatsappUrl = buildWhatsAppUrl(
    `Hi RealismThrift Global, I'm looking at ${product.title} (${product.skuCode}, ${effectiveQuantity}x ${product.weightKg} kg, ${selectedSpeed === "express" ? "Express Delivery" : "Standard Delivery"} to ${market.name}${postalCode.trim() ? ` ${postalCode.trim()}` : ""}).`
  );

  return (
    <div className="space-y-5">
      {/* Live Authoritative USD Price Hero (identical to /checkout & POST /api/checkout) */}
      <div className="total">
        <strong>{formatUsd(calc.subtotalUsd)}</strong>
        <span>
          USD · ≈ {formatUsd(calc.landedPerPieceAvgUsd, 2)}/pc delivered (
          {calc.estimatedPiecesMin}–{calc.estimatedPiecesMax} pcs)
        </span>
        <p>
          {isPaused
            ? "Currently paused"
            : isOutOfStock
              ? "Sold out — restocking"
              : `${product.stockCount} in stock · Private video approval before dispatch`}
        </p>
      </div>

      {/* Deliver To: 29-Country Selector + ZIP/Postcode Checker */}
      <div className="space-y-3 rounded-[2px] border border-rule bg-paper-ledger p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
            <MapPin className="size-3.5 text-forest" aria-hidden="true" />
            <span>Deliver to</span>
          </span>
          <span className="font-measurement text-[11px] text-ink-muted">
            Settled in USD · {market.zone} zone
          </span>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-12">
          <div className="sm:col-span-7">
            <label htmlFor="pdp-country" className="sr-only">
              Delivery country
            </label>
            <select
              id="pdp-country"
              value={market.code}
              onChange={(e) => {
                setCountryCode(e.target.value);
                setPostalCode("");
              }}
              className="h-10 w-full rounded-[2px] border border-rule bg-paper-raised px-2.5 text-xs font-medium text-ink focus-visible:outline-2 focus-visible:outline-forest"
            >
              <optgroup label="United States">
                {SUPPORTED_MARKETS.filter((m) => m.zone === "US").map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.name} ({m.code})
                  </option>
                ))}
              </optgroup>
              <optgroup label="United Kingdom">
                {SUPPORTED_MARKETS.filter((m) => m.zone === "UK").map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.name} ({m.code})
                  </option>
                ))}
              </optgroup>
              <optgroup label="European Union">
                {SUPPORTED_MARKETS.filter((m) => m.zone === "EU").map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.name} ({m.code})
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <div className="sm:col-span-5">
            <label htmlFor="pdp-zip" className="sr-only">
              ZIP or postal code
            </label>
            <input
              id="pdp-zip"
              type="text"
              inputMode={market.code === "US" ? "numeric" : "text"}
              autoComplete="postal-code"
              value={postalCode}
              onChange={(e) => setPostalCode(e.target.value)}
              placeholder={
                market.code === "US"
                  ? "ZIP (e.g. 11249)"
                  : `Postcode (${market.postalPlaceholder})`
              }
              className="h-10 w-full rounded-[2px] border border-rule bg-paper-raised px-2.5 font-measurement text-xs text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-forest"
            />
          </div>
        </div>

        {postalCode.trim() && postalCheck.error ? (
          <p className="text-[11px] text-stamp" role="alert">
            {postalCheck.error}
          </p>
        ) : postalCheck.valid ? (
          <p className="font-measurement text-[11px] text-forest">
            {postalCheck.stateCode
              ? `${postalCheck.normalizedPostalCode} (${postalCheck.stateCode})`
              : `${postalCheck.normalizedPostalCode} · ${market.name}`}
            {postalCheck.isRemote && postalCheck.remoteReason
              ? ` · ${postalCheck.remoteReason} (confirm extended routing via WhatsApp if needed)`
              : " · Standard service area"}
          </p>
        ) : (
          <p className="text-[11px] text-ink-muted">
            Enter your {market.code === "US" ? "ZIP code" : "postcode"} to
            verify your delivery area before checkout.
          </p>
        )}

        {preview && previewMarketQuote ? (
          <p className="rounded-[2px] border border-rule bg-paper px-2.5 py-1.5 font-measurement text-[11px] text-ink-muted">
            Read-only preview (Phase 2 multi-currency engine):{" "}
            <strong className="text-ink">
              {formatCurrencyMinor(
                previewMarketQuote.grandTotalMinor,
                previewMarketQuote.currency
              )}{" "}
              {previewMarketQuote.currency}
            </strong>{" "}
            ({previewMarketQuote.taxLabel})
          </p>
        ) : null}
      </div>

      {/* Delivery Speed Selector (De-jargonized, Authoritative USD) */}
      <fieldset className="space-y-2.5">
        <legend className="text-xs font-semibold text-ink">
          Choose delivery
        </legend>

        <div className="grid gap-2.5">
          <label
            htmlFor="pdp-ship-sea"
            className={cn(
              "flex min-h-14 cursor-pointer items-start gap-3 rounded-[2px] border p-3.5 transition-colors",
              shippingMethod === "sea_truck_ddp"
                ? "border-forest bg-forest-soft/60"
                : "border-rule bg-paper-ledger hover:border-ink-muted"
            )}
          >
            <input
              id="pdp-ship-sea"
              type="radio"
              name="pdpShippingMethod"
              value="sea_truck_ddp"
              checked={shippingMethod === "sea_truck_ddp"}
              onChange={() => setShippingMethod("sea_truck_ddp")}
              className="mt-1 size-4 shrink-0 accent-forest"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-ink">
                  <Truck className="size-3.5 text-forest" aria-hidden="true" />
                  <span>Standard Delivery</span>
                </span>
                <span className="font-measurement text-sm font-semibold text-ink">
                  {formatUsd(standardCalc.subtotalUsd)}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2 font-measurement text-xs text-ink-muted">
                <span>20–35 days after dispatch · Tracked door-to-door</span>
                {calc.airSavingsWithSeaUsd > 0 ? (
                  <span className="font-medium text-forest">
                    Save {formatUsd(calc.airSavingsWithSeaUsd)} vs Express
                  </span>
                ) : null}
              </div>
            </div>
          </label>

          <label
            htmlFor="pdp-ship-air"
            className={cn(
              "flex min-h-14 cursor-pointer items-start gap-3 rounded-[2px] border p-3.5 transition-colors",
              shippingMethod === "air_ddp"
                ? "border-forest bg-forest-soft/60"
                : "border-rule bg-paper-ledger hover:border-ink-muted"
            )}
          >
            <input
              id="pdp-ship-air"
              type="radio"
              name="pdpShippingMethod"
              value="air_ddp"
              checked={shippingMethod === "air_ddp"}
              onChange={() => setShippingMethod("air_ddp")}
              className="mt-1 size-4 shrink-0 accent-forest"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-ink">
                  <Plane className="size-3.5 text-forest" aria-hidden="true" />
                  <span>Express Delivery</span>
                </span>
                <span className="font-measurement text-sm font-semibold text-ink">
                  {formatUsd(expressCalc.subtotalUsd)}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2 font-measurement text-xs text-ink-muted">
                <span>8–12 business days after dispatch · Fastest restock</span>
                <span>{formatUsd(expressCalc.landedPerPieceAvgUsd, 2)}/pc</span>
              </div>
            </div>
          </label>
        </div>
      </fieldset>

      {/* Quantity & Authoritative Order Breakdown */}
      <div className="space-y-3 rounded-[2px] border border-rule bg-paper-raised p-3.5">
        <div className="flex items-center justify-between gap-4 border-b border-rule pb-3">
          <span
            id="pdp-qty-label"
            className="text-xs font-semibold text-ink"
          >
            Bales ({calc.totalWeightKg} kg total)
          </span>
          <div
            role="group"
            aria-labelledby="pdp-qty-label"
            className="flex items-center justify-between rounded-[2px] border border-rule bg-paper-ledger"
          >
            <button
              type="button"
              aria-label="Decrease bale quantity"
              disabled={effectiveQuantity <= 1}
              onClick={() => setQuantity(Math.max(1, effectiveQuantity - 1))}
              className="inline-flex h-9 w-9 items-center justify-center border-r border-rule text-ink transition-colors hover:bg-paper disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            >
              <Minus className="size-3.5" aria-hidden="true" />
            </button>
            <span className="w-10 text-center font-measurement text-xs font-semibold text-ink">
              {effectiveQuantity}
            </span>
            <button
              type="button"
              aria-label="Increase bale quantity"
              disabled={
                isOutOfStock ||
                isPaused ||
                effectiveQuantity >= maxOrderableQuantity
              }
              onClick={() =>
                setQuantity(
                  Math.min(maxOrderableQuantity, effectiveQuantity + 1)
                )
              }
              className="inline-flex h-9 w-9 items-center justify-center border-l border-rule text-ink transition-colors hover:bg-paper disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            >
              <Plus className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <dl className="space-y-1.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <dt className="text-ink-muted">
              Bale &amp;{" "}
              {selectedSpeed === "express"
                ? "Express Delivery"
                : "Standard Delivery"}
            </dt>
            <dd className="font-measurement font-medium text-ink">
              {formatUsd(baseSubtotalUsd)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-ink-muted">
              Destination routing ({market.name})
            </dt>
            <dd className="font-measurement font-medium text-ink">
              {regionAdjustmentTotal === 0
                ? "Included ($0)"
                : `+${formatUsd(regionAdjustmentTotal)}`}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-2 border-t border-rule pt-2 text-sm">
            <dt className="font-semibold text-ink">Total</dt>
            <dd className="font-measurement font-semibold text-ink">
              {formatUsd(calc.subtotalUsd)}{" "}
              <span className="text-[11px] font-normal text-ink-muted">
                USD
              </span>
            </dd>
          </div>
        </dl>
      </div>

      {/* 200 kg+ Notice */}
      {calc.totalWeightKg >= 200 ? (
        <div className="rounded-[2px] border border-forest bg-forest-soft px-3.5 py-2.5 text-xs text-forest">
          Your selection reaches{" "}
          <span className="font-measurement font-semibold">
            {calc.totalWeightKg} kg
          </span>{" "}
          — eligible for custom wholesale pallet pricing on{" "}
          <Link
            href="/bulk"
            className="font-semibold underline underline-offset-2"
          >
            /bulk
          </Link>
          .
        </div>
      ) : null}

      {/* Primary Checkout CTA */}
      <div className="space-y-2.5">
        <button
          type="button"
          className="buy w-full justify-between"
          disabled={isOutOfStock || isPaused}
          onClick={handleProceedToCheckout}
        >
          <span className="inline-flex items-center gap-2">
            <Lock size={16} aria-hidden="true" />
            <span>
              {isPaused
                ? "Bale currently paused"
                : isOutOfStock
                  ? "Sold out"
                  : preview
                    ? `Preview checkout · ${formatUsd(calc.subtotalUsd)} USD`
                    : `Buy now · ${formatUsd(calc.subtotalUsd)} USD`}
            </span>
          </span>
          {!isPaused && !isOutOfStock ? (
            <ArrowRight size={18} aria-hidden="true" />
          ) : null}
        </button>

        {!preview ? (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[2px] border border-rule bg-paper-ledger px-4 py-2 text-xs font-medium text-ink transition-colors hover:border-ink"
          >
            <MessageCircle
              className="size-3.5 text-forest"
              aria-hidden="true"
            />
            <span>Ask our Guangzhou team on WhatsApp</span>
          </a>
        ) : null}
      </div>

      {/* Payment Badges + Pre-Shipment Video Guarantee */}
      <div className="space-y-3 border-t border-rule pt-4">
        <PaymentBadges
          size="sm"
          showOceanpaymentNote
          caption={
            preview
              ? "Planned payment methods via Oceanpayment (preview mode)"
              : "Oceanpayment hosted checkout · Total matches checkout in USD"
          }
        />

        <ul className="space-y-1.5 text-xs text-ink-muted">
          <li className="flex items-start gap-2">
            <Video
              className="mt-0.5 size-3.5 shrink-0 text-forest"
              aria-hidden="true"
            />
            <span>
              See your actual bale before it ships — review your private video
              and approve before dispatch.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <ShieldCheck
              className="mt-0.5 size-3.5 shrink-0 text-forest"
              aria-hidden="true"
            />
            <span>
              Tracked door-to-door delivery with transparent pricing confirmed
              before payment.
            </span>
          </li>
        </ul>
      </div>

      <Link href="/bulk" className="inline-block text-sm underline">
        Buying 200 kg or more?
      </Link>
    </div>
  );
}

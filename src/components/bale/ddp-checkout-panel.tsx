"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Lock,
  MessageCircle,
  Minus,
  Plane,
  Plus,
  ShieldCheck,
  Ship,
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

const REGIONS: { code: DestinationRegion; label: string }[] = [
  { code: "US", label: "United States" },
  { code: "EU", label: "European Union" },
  { code: "UK", label: "United Kingdom" },
];

export function DdpCheckoutPanel({
  product,
  initialRegion,
  initialShipping,
}: DdpCheckoutPanelProps) {
  const router = useRouter();
  const preview = process.env.NEXT_PUBLIC_READ_ONLY_PREVIEW === "true";

  const [shippingMethod, setShippingMethod] =
    React.useState<ShippingMethod>(initialShipping);
  const [destinationRegion, setDestinationRegion] =
    React.useState<DestinationRegion>(initialRegion);
  const [quantity, setQuantity] = React.useState<number>(1);

  const maxOrderableQuantity = Math.min(10, Math.max(1, product.stockCount));
  const effectiveQuantity = Math.min(quantity, maxOrderableQuantity);
  const isOutOfStock = product.stockCount <= 0;
  const isPaused = product.active === false;

  const calc = React.useMemo(
    () =>
      calculateDdpPricing(
        product,
        shippingMethod,
        destinationRegion,
        effectiveQuantity
      ),
    [product, shippingMethod, destinationRegion, effectiveQuantity]
  );

  const airCalc = React.useMemo(
    () =>
      calculateDdpPricing(
        product,
        "air_ddp",
        destinationRegion,
        effectiveQuantity
      ),
    [product, destinationRegion, effectiveQuantity]
  );

  const seaCalc = React.useMemo(
    () =>
      calculateDdpPricing(
        product,
        "sea_truck_ddp",
        destinationRegion,
        effectiveQuantity
      ),
    [product, destinationRegion, effectiveQuantity]
  );

  const checkoutHref = buildCheckoutHref({
    slug: product.slug,
    quantity: effectiveQuantity,
    shippingMethod,
    destinationRegion,
  });

  const handleProceedToCheckout = () => {
    if (isOutOfStock || isPaused) return;
    saveCheckoutDraft({
      slug: product.slug,
      quantity: effectiveQuantity,
      shippingMethod,
      destinationRegion,
    });
    router.push(checkoutHref);
  };

  const whatsappUrl = buildWhatsAppUrl(
    `Hi RealismThrift Global, I'm looking at ${product.title} (${product.skuCode}, ${effectiveQuantity}x ${product.weightKg} kg, ${shippingMethod === "air_ddp" ? "Air DDP" : "Sea-Truck DDP"} to ${destinationRegion}).`
  );

  return (
    <div className="space-y-5">
      {/* Live Price Hero (PR #3 .total rhythm) */}
      <div className="total">
        <strong>{formatUsd(calc.subtotalUsd)}</strong>
        <span>
          USD · ≈ {formatUsd(calc.landedPerPieceAvgUsd, 2)}/pc (
          {calc.estimatedPiecesMin}–{calc.estimatedPiecesMax} pcs)
        </span>
        <p>
          {isPaused
            ? "Currently paused"
            : isOutOfStock
              ? "Sold out — restocking"
              : `${product.stockCount} in stock · Delivery & duties included (${destinationRegion})`}
        </p>
      </div>

      {/* DDP Shipping Lane Selector */}
      <fieldset className="space-y-2.5">
        <legend className="text-xs font-semibold text-ink">
          Delivery speed (duties &amp; customs included)
        </legend>

        <div className="grid gap-2.5">
          {/* Sea-Truck DDP */}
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
                  <Ship className="size-3.5 text-forest" aria-hidden="true" />
                  <span>Sea-Truck DDP</span>
                </span>
                <span className="font-measurement text-sm font-semibold text-ink">
                  {formatUsd(seaCalc.subtotalUsd)}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2 font-measurement text-xs text-ink-muted">
                <span>20–35 calendar days · Lowest $/pc</span>
                <span className="font-medium text-forest">
                  {formatUsd(seaCalc.landedPerPieceAvgUsd, 2)}/pc · Save{" "}
                  {formatUsd(calc.airSavingsWithSeaUsd)}
                </span>
              </div>
            </div>
          </label>

          {/* Air DDP */}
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
                  <span>Air DDP Express</span>
                </span>
                <span className="font-measurement text-sm font-semibold text-ink">
                  {formatUsd(airCalc.subtotalUsd)}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2 font-measurement text-xs text-ink-muted">
                <span>8–12 business days · Fast restock</span>
                <span>{formatUsd(airCalc.landedPerPieceAvgUsd, 2)}/pc</span>
              </div>
            </div>
          </label>
        </div>
      </fieldset>

      {/* Ship-to Zone + Bale Quantity Row */}
      <div className="grid gap-4 sm:grid-cols-12">
        <fieldset className="space-y-2 sm:col-span-7">
          <legend className="text-xs font-semibold text-ink">Ship to</legend>
          <div className="grid grid-cols-3 gap-1.5">
            {REGIONS.map((reg) => {
              const adj = REGION_FREIGHT_ADJUSTMENT_USD[reg.code];
              const active = destinationRegion === reg.code;
              return (
                <label
                  key={reg.code}
                  htmlFor={`pdp-region-${reg.code.toLowerCase()}`}
                  className={cn(
                    "flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-[2px] border px-2 py-1.5 text-center transition-colors",
                    active
                      ? "border-forest bg-forest text-paper"
                      : "border-rule bg-paper-raised text-ink hover:border-ink-muted"
                  )}
                >
                  <input
                    id={`pdp-region-${reg.code.toLowerCase()}`}
                    type="radio"
                    name="pdpDestinationRegion"
                    value={reg.code}
                    checked={active}
                    onChange={() => setDestinationRegion(reg.code)}
                    className="sr-only"
                  />
                  <span className="font-measurement text-xs font-semibold">
                    {reg.code}
                  </span>
                  <span
                    className={cn(
                      "font-measurement text-[10px]",
                      active ? "text-paper/85" : "text-ink-muted"
                    )}
                  >
                    {adj === 0 ? "Base" : `+${formatUsd(adj)}`}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="space-y-2 sm:col-span-5">
          <span
            id="pdp-qty-label"
            className="block text-xs font-semibold text-ink"
          >
            Bales
          </span>
          <div
            role="group"
            aria-labelledby="pdp-qty-label"
            className="flex items-center justify-between rounded-[2px] border border-rule bg-paper-raised"
          >
            <button
              type="button"
              aria-label="Decrease bale quantity"
              disabled={effectiveQuantity <= 1}
              onClick={() => setQuantity(Math.max(1, effectiveQuantity - 1))}
              className="inline-flex h-11 w-11 items-center justify-center border-r border-rule text-ink transition-colors hover:bg-paper disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            >
              <Minus className="size-4" aria-hidden="true" />
            </button>
            <span className="font-measurement text-sm font-semibold text-ink">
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
              className="inline-flex h-11 w-11 items-center justify-center border-l border-rule text-ink transition-colors hover:bg-paper disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            >
              <Plus className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* 200 kg+ Notice */}
      {calc.totalWeightKg >= 200 ? (
        <div className="rounded-[2px] border border-forest bg-forest-soft px-3.5 py-2.5 text-xs text-forest">
          Your selection reaches{" "}
          <span className="font-measurement font-semibold">
            {calc.totalWeightKg} kg
          </span>{" "}
          — eligible for custom factory bulk pricing on{" "}
          <Link
            href="/bulk"
            className="font-semibold underline underline-offset-2"
          >
            /bulk
          </Link>
          .
        </div>
      ) : null}

      {/* Primary Checkout CTA (PR #3 .buy styling -> dedicated /checkout) */}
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
                    ? `Preview checkout · ${formatUsd(calc.subtotalUsd)}`
                    : `Proceed to checkout · ${formatUsd(calc.subtotalUsd)}`}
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
              : "Oceanpayment hosted checkout ready · Exact country selected at checkout"
          }
        />

        <ul className="space-y-1.5 text-xs text-ink-muted">
          <li className="flex items-start gap-2">
            <Video
              className="mt-0.5 size-3.5 shrink-0 text-forest"
              aria-hidden="true"
            />
            <span>
              We send a private pre-shipment video of your actual bale via
              WhatsApp and email before dispatch.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <ShieldCheck
              className="mt-0.5 size-3.5 shrink-0 text-forest"
              aria-hidden="true"
            />
            <span>
              Door-to-door delivery and customs duties included. Select your
              exact delivery country on the next step.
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

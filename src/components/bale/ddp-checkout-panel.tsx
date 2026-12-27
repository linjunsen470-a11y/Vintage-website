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
  Ticket,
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
import { SaveBaleButton } from "@/components/site/save-bale-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface DdpCheckoutPanelProps {
  product: BaleProduct;
  initialRegion?: DestinationRegion;
  initialShipping?: ShippingMethod;
}

const REGIONS: { code: DestinationRegion; label: string }[] = [
  { code: "US", label: "United States" },
  { code: "EU", label: "European Union" },
  { code: "UK", label: "United Kingdom" },
];

export function DdpCheckoutPanel({
  product,
  initialRegion = "US",
  initialShipping,
}: DdpCheckoutPanelProps) {
  const router = useRouter();
  const preview = process.env.NEXT_PUBLIC_READ_ONLY_PREVIEW === "true";

  const [shippingMethod, setShippingMethod] = React.useState<ShippingMethod>(
    initialShipping ??
      (product.tier === "standard" ? "sea_truck_ddp" : "sea_truck_ddp")
  );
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
    `Hi Realism Thrift Global, I'm inspecting ${product.title} (${product.skuCode}, ${effectiveQuantity}x ${product.weightKg} kg, ${shippingMethod === "air_ddp" ? "Air DDP" : "Sea-Truck DDP"} to ${destinationRegion}). Can you share current lot photos or ratio availability?`
  );

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-[2px] border border-rule-strong bg-paper-ledger">
        {/* Panel Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule bg-paper-raised px-5 py-3.5">
          <div>
            <p className="font-measurement text-[11px] font-medium text-ink-muted">
              DDP LANDED CALCULATOR · {product.skuCode}
            </p>
            <h2 className="mt-0.5 font-serif text-xl font-medium text-ink">
              Configure Bale &amp; Checkout
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {isPaused ? (
              <Badge variant="stamp">Paused</Badge>
            ) : isOutOfStock ? (
              <Badge variant="stamp">Sold Out</Badge>
            ) : product.stockCount <= 4 ? (
              <Badge variant="stamp">{product.stockCount} left in stock</Badge>
            ) : (
              <Badge variant="forest">{product.stockCount} staged</Badge>
            )}
            <SaveBaleButton slug={product.slug} title={product.title} />
          </div>
        </div>

        <div className="space-y-5 p-5">
          {/* Live Landed Price Hero */}
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-rule pb-4">
            <div>
              <p className="text-xs text-ink-muted">
                All-in door-to-door DDP total ({destinationRegion})
              </p>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-measurement text-3xl font-semibold text-ink">
                  {formatUsd(calc.subtotalUsd)}
                </span>
                <span className="font-measurement text-xs text-ink-muted">
                  USD
                </span>
              </div>
            </div>

            <div className="rounded-[2px] border border-forest/35 bg-forest-soft px-3 py-1.5 text-right">
              <p className="font-measurement text-sm font-semibold text-forest">
                ≈ {formatUsd(calc.landedPerPieceAvgUsd, 2)} / pc
              </p>
              <p className="font-measurement text-[10px] text-ink-muted">
                {calc.estimatedPiecesMin}–{calc.estimatedPiecesMax} pcs ·{" "}
                {calc.totalWeightKg} kg
              </p>
            </div>
          </div>

          {/* DDP Shipping Lane Selector */}
          <fieldset className="space-y-2.5">
            <legend className="text-xs font-semibold text-ink">
              1. Select DDP freight lane (customs &amp; duties included)
            </legend>

            <div className="grid gap-2.5">
              {/* Sea-Truck DDP */}
              <label
                htmlFor="pdp-ship-sea"
                className={cn(
                  "flex min-h-14 cursor-pointer items-start gap-3 rounded-[2px] border p-3.5 transition-colors",
                  shippingMethod === "sea_truck_ddp"
                    ? "border-forest bg-forest-soft/65"
                    : "border-rule bg-paper hover:border-ink-muted"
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
                      <Ship
                        className="size-3.5 text-forest"
                        aria-hidden="true"
                      />
                      <span>Sea-Truck DDP</span>
                      <span className="rounded-[2px] border border-forest/40 bg-paper-ledger px-1.5 py-0.5 font-measurement text-[10px] font-semibold text-forest">
                        Save {formatUsd(calc.airSavingsWithSeaUsd)}
                      </span>
                    </span>
                    <span className="font-measurement text-sm font-semibold text-ink">
                      {formatUsd(seaCalc.subtotalUsd)}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2 font-measurement text-xs text-ink-muted">
                    <span>20–35 calendar days · Lowest $/pc</span>
                    <span className="font-medium text-forest">
                      {formatUsd(seaCalc.landedPerPieceAvgUsd, 2)}/pc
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
                    ? "border-forest bg-forest-soft/65"
                    : "border-rule bg-paper hover:border-ink-muted"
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
                      <Plane
                        className="size-3.5 text-forest"
                        aria-hidden="true"
                      />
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

          {/* Region + Quantity Row */}
          <div className="grid gap-4 sm:grid-cols-12">
            <fieldset className="space-y-2 sm:col-span-7">
              <legend className="text-xs font-semibold text-ink">
                2. Destination zone
              </legend>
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
                3. Quantity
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
                200 kg+ Wholesale
              </Link>
              .
            </div>
          ) : null}

          {/* Primary Checkout CTA -> Dedicated Shopify-style /checkout */}
          <div className="space-y-2.5 pt-1">
            <Button
              type="button"
              size="lg"
              disabled={isOutOfStock || isPaused}
              onClick={handleProceedToCheckout}
              className="min-h-12 w-full justify-between px-5 text-sm font-medium"
            >
              <span className="inline-flex items-center gap-2">
                <Lock className="size-4" aria-hidden="true" />
                <span>
                  {isPaused
                    ? "Bale currently paused"
                    : isOutOfStock
                      ? "Sold out — restocking"
                      : preview
                        ? `Preview Checkout · ${formatUsd(calc.subtotalUsd)}`
                        : `Proceed to Checkout · ${formatUsd(calc.subtotalUsd)}`}
                </span>
              </span>
              {!isPaused && !isOutOfStock ? (
                <ArrowRight className="size-4" aria-hidden="true" />
              ) : null}
            </Button>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[2px] border border-ink bg-paper px-4 py-2 text-xs font-medium text-ink transition-colors hover:bg-paper-raised"
            >
              <MessageCircle className="size-3.5 text-forest" aria-hidden="true" />
              <span>Ask Guangzhou Floor Desk on WhatsApp</span>
            </a>
          </div>

          {/* Payment Badges + Guarantee */}
          <div className="space-y-3 border-t border-rule pt-4">
            <PaymentBadges size="sm" showOceanpaymentNote />

            <ul className="space-y-1.5 text-xs text-ink-muted">
              <li className="flex items-start gap-2">
                <Video
                  className="mt-0.5 size-3.5 shrink-0 text-forest"
                  aria-hidden="true"
                />
                <span>
                  Uncut pre-shipment inspection video &amp; floor-scale check
                  sent via WhatsApp before dispatch.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <ShieldCheck
                  className="mt-0.5 size-3.5 shrink-0 text-forest"
                  aria-hidden="true"
                />
                <span>
                  DDP customs, import tax, and door-to-door final-mile delivery
                  included in {formatUsd(calc.subtotalUsd)}.
                </span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* 200 kg+ Trial Credit Upgrade Strip */}
      <div className="rounded-[2px] border border-rule bg-paper-raised p-4">
        <div className="flex items-start gap-3">
          <Ticket
            className="mt-0.5 size-4 shrink-0 text-forest"
            aria-hidden="true"
          />
          <div className="space-y-1 text-xs">
            <p className="font-semibold text-ink">
              Scaling to 200 kg+? Request up to $350 trial credit
            </p>
            <p className="leading-relaxed text-ink-muted">
              Order a 15–20 kg trial bale first to verify our flat-laid US/EU
              grading, then reference your order number on a 200 kg+ bulk quote
              within 90 days.
            </p>
            <Link
              href="/bulk"
              className="inline-block pt-1 font-medium text-forest underline underline-offset-4 hover:text-forest-hover"
            >
              Explore 200 kg+ bulk tiers &amp; credit →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

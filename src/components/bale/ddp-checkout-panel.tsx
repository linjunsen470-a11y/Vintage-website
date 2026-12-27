"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  MessageCircle,
  Minus,
  Plane,
  Plus,
  ShieldCheck,
  Ship,
  Ticket,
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
import type {
  CheckoutConflictBody,
  CheckoutRequestBody,
  CheckoutResponseBody,
} from "@/lib/api-types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export interface DdpCheckoutPanelProps {
  product: BaleProduct;
}

interface FormValues {
  buyerName: string;
  buyerEmail: string;
  buyerWhatsapp: string;
  companyName: string;
  shippingAddress: string;
  notes: string;
}

type RequiredFieldKey =
  | "buyerName"
  | "buyerEmail"
  | "buyerWhatsapp"
  | "shippingAddress";

type FieldErrors = Partial<Record<RequiredFieldKey, string>>;

const REGIONS: { code: DestinationRegion; label: string }[] = [
  { code: "US", label: "United States" },
  { code: "EU", label: "European Union" },
  { code: "UK", label: "United Kingdom" },
];

const INITIAL_VALUES: FormValues = {
  buyerName: "",
  buyerEmail: "",
  buyerWhatsapp: "",
  companyName: "",
  shippingAddress: "",
  notes: "",
};

function validateField(name: RequiredFieldKey, value: string): string | null {
  const trimmed = value.trim();
  switch (name) {
    case "buyerName":
      if (trimmed.length < 2) {
        return "Enter your full name for customs and invoice documentation.";
      }
      return null;
    case "buyerEmail":
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
        return "Enter a valid email address to receive your order receipt and video link.";
      }
      return null;
    case "buyerWhatsapp": {
      const digits = trimmed.replace(/\D/g, "");
      if (digits.length < 7) {
        return "Enter a valid WhatsApp number with country code (e.g. +1 917 555 0148).";
      }
      return null;
    }
    case "shippingAddress":
      if (trimmed.length < 10) {
        return "Enter your full street address, city, postal code, and country for door-to-door DDP delivery.";
      }
      return null;
  }
}

export function DdpCheckoutPanel({ product }: DdpCheckoutPanelProps) {
  const preview = process.env.NEXT_PUBLIC_READ_ONLY_PREVIEW === "true";
  const [productOverride, setProductOverride] =
    React.useState<BaleProduct | null>(null);
  const liveProduct =
    productOverride && productOverride.slug === product.slug
      ? productOverride
      : product;

  const [shippingMethod, setShippingMethod] = React.useState<ShippingMethod>(
    product.tier === "standard" ? "sea_truck_ddp" : "air_ddp"
  );
  const [destinationRegion, setDestinationRegion] =
    React.useState<DestinationRegion>("US");
  const [quantity, setQuantity] = React.useState<number>(1);
  const [priceUpdatedNotice, setPriceUpdatedNotice] = React.useState<
    string | null
  >(null);

  const maxOrderableQuantity = Math.min(
    10,
    Math.max(1, liveProduct.stockCount)
  );
  const effectiveQuantity = Math.min(quantity, maxOrderableQuantity);
  const isOutOfStock = liveProduct.stockCount <= 0;
  const isPaused = liveProduct.active === false;

  const [values, setValues] = React.useState<FormValues>(INITIAL_VALUES);
  const [touched, setTouched] = React.useState<
    Partial<Record<RequiredFieldKey, boolean>>
  >({});
  const [fieldErrors, setFieldErrors] = React.useState<FieldErrors>({});
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState<boolean>(false);
  const [confirmation, setConfirmation] =
    React.useState<CheckoutResponseBody | null>(null);

  const confirmationRef = React.useRef<HTMLDivElement>(null);
  const nameInputRef = React.useRef<HTMLInputElement>(null);
  const emailInputRef = React.useRef<HTMLInputElement>(null);
  const whatsappInputRef = React.useRef<HTMLInputElement>(null);
  const addressInputRef = React.useRef<HTMLTextAreaElement>(null);

  const calc = React.useMemo(
    () =>
      calculateDdpPricing(
        liveProduct,
        shippingMethod,
        destinationRegion,
        effectiveQuantity
      ),
    [liveProduct, shippingMethod, destinationRegion, effectiveQuantity]
  );

  const airCalc = React.useMemo(
    () =>
      calculateDdpPricing(
        liveProduct,
        "air_ddp",
        destinationRegion,
        effectiveQuantity
      ),
    [liveProduct, destinationRegion, effectiveQuantity]
  );

  const seaCalc = React.useMemo(
    () =>
      calculateDdpPricing(
        liveProduct,
        "sea_truck_ddp",
        destinationRegion,
        effectiveQuantity
      ),
    [liveProduct, destinationRegion, effectiveQuantity]
  );

  const bulkWhatsappUrl = React.useMemo(
    () =>
      buildWhatsAppUrl(
        `Hi Realism Thrift Global export desk, I'm looking at ${liveProduct.skuCode} (${liveProduct.title}) and want to discuss a 200 kg+ bulk order or custom size ratio with trial bale credit.`
      ),
    [liveProduct.skuCode, liveProduct.title]
  );

  const handleFieldChange = (field: keyof FormValues, nextValue: string) => {
    setValues((prev) => ({ ...prev, [field]: nextValue }));
    if (
      field === "buyerName" ||
      field === "buyerEmail" ||
      field === "buyerWhatsapp" ||
      field === "shippingAddress"
    ) {
      if (fieldErrors[field]) {
        const nextErr = validateField(field, nextValue);
        setFieldErrors((prev) => {
          const copy = { ...prev };
          if (nextErr) copy[field] = nextErr;
          else delete copy[field];
          return copy;
        });
      }
    }
    if (submitError) setSubmitError(null);
  };

  const handleFieldBlur = (field: RequiredFieldKey) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const err = validateField(field, values[field]);
    setFieldErrors((prev) => {
      const copy = { ...prev };
      if (err) copy[field] = err;
      else delete copy[field];
      return copy;
    });
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const requiredKeys: RequiredFieldKey[] = [
      "buyerName",
      "buyerEmail",
      "buyerWhatsapp",
      "shippingAddress",
    ];
    const nextErrors: FieldErrors = {};
    for (const key of requiredKeys) {
      const err = validateField(key, values[key]);
      if (err) nextErrors[key] = err;
    }

    if (Object.keys(nextErrors).length > 0) {
      setTouched({
        buyerName: true,
        buyerEmail: true,
        buyerWhatsapp: true,
        shippingAddress: true,
      });
      setFieldErrors(nextErrors);
      setSubmitError("Complete the highlighted fields before reserving this bale.");

      if (nextErrors.buyerName) nameInputRef.current?.focus();
      else if (nextErrors.buyerEmail) emailInputRef.current?.focus();
      else if (nextErrors.buyerWhatsapp) whatsappInputRef.current?.focus();
      else if (nextErrors.shippingAddress) addressInputRef.current?.focus();
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    setPriceUpdatedNotice(null);

    const payload: CheckoutRequestBody = {
      productSlug: liveProduct.slug,
      quantity: effectiveQuantity,
      shippingMethod,
      destinationRegion,
      expectedTotalUsd: calc.subtotalUsd,
      buyerName: values.buyerName.trim(),
      buyerEmail: values.buyerEmail.trim(),
      buyerWhatsapp: values.buyerWhatsapp.trim(),
      companyName: values.companyName.trim() || undefined,
      shippingAddress: values.shippingAddress.trim(),
      notes: values.notes.trim() || undefined,
    };

    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await response.json().catch(() => null)) as
        | CheckoutResponseBody
        | CheckoutConflictBody
        | { error?: string; message?: string }
        | null;

      if (!response.ok || !data || !("orderNumber" in data)) {
        if (data && "code" in data) {
          if (data.code === "PRICE_CHANGED" && data.updatedProduct) {
            setProductOverride(data.updatedProduct);
            setPriceUpdatedNotice(data.error);
            return;
          }
          if (data.code === "INSUFFICIENT_STOCK") {
            if (data.updatedProduct) {
              setProductOverride(data.updatedProduct);
            } else if (typeof data.availableStock === "number") {
              setProductOverride({
                ...liveProduct,
                stockCount: data.availableStock,
              });
            }
          }
          if (data.code === "PRODUCT_INACTIVE") {
            setProductOverride({ ...liveProduct, active: false });
          }
        }
        const message =
          (data && "error" in data && data.error) ||
          (data && "message" in data && data.message) ||
          "Unable to reserve this bale right now. Check your details or message our WhatsApp desk.";
        setSubmitError(message);
        return;
      }

      setProductOverride({
        ...liveProduct,
        stockCount: Math.max(0, liveProduct.stockCount - effectiveQuantity),
      });
      setConfirmation(data);
      requestAnimationFrame(() => {
        confirmationRef.current?.focus();
      });
    } catch {
      setSubmitError(
        "Network error while contacting the checkout endpoint. Please retry or reserve directly on WhatsApp."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const confirmationWhatsappUrl = confirmation
    ? buildWhatsAppUrl(
        `Hi Realism Thrift Global, I just reserved order ${confirmation.orderNumber} (${effectiveQuantity}x ${liveProduct.skuCode} · ${shippingMethod === "air_ddp" ? "Air DDP" : "Sea-Truck DDP"} to ${destinationRegion}). Please send my bench inspection video to this WhatsApp when ready.`
      )
    : "";

  return (
    <div className="space-y-4">
      <div className="rounded-[2px] border border-rule-strong bg-paper-ledger">
        {/* Top Pricing & Landed Cost Ledger */}
        <div className="border-b border-rule bg-paper-raised px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-measurement text-xs text-ink-muted">
              Door-to-Door DDP Calculator
            </span>
            <Badge variant="forest">
              <Ticket className="size-3" aria-hidden="true" />
              <span>
                {calc.trialCreditEligibleUsd ? `Up to ${formatUsd(calc.trialCreditEligibleUsd)} after verification` : "Wholesale rates at 200 kg+"}
              </span>
            </Badge>
          </div>

          {/* Prominent Landed Cost per Piece (Live Region) */}
          <div aria-live="polite" className="mt-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <div>
                <p className="text-xs text-ink-muted">
                  Estimated landed cost per piece
                </p>
                <p className="font-measurement text-3xl font-semibold tracking-tight text-ink">
                  {formatUsd(calc.landedPerPieceAvgUsd, 2)}
                  <span className="text-sm font-normal text-ink-muted">
                    {" "}
                    / pc avg
                  </span>
                </p>
              </div>
              <div className="text-left sm:text-right">
                <p className="text-xs text-ink-muted">Total DDP (duties paid)</p>
                <p className="font-measurement text-xl font-semibold text-forest">
                  {formatUsd(calc.subtotalUsd)}
                </p>
              </div>
            </div>

            <p className="mt-1.5 font-measurement text-xs text-ink-muted">
              Range: {formatUsd(calc.landedPerPieceLowUsd, 2)}–
              {formatUsd(calc.landedPerPieceHighUsd, 2)} / pc across{" "}
              {calc.estimatedPiecesMin}–{calc.estimatedPiecesMax} pcs (
              {calc.totalWeightKg} kg total)
            </p>
          </div>
        </div>

        {/* Interactive DDP Controls */}
        <div className="space-y-5 px-5 py-5">
          {/* Shipping Method Radio Fieldset */}
          <fieldset className="space-y-2.5">
            <legend className="text-sm font-semibold text-ink">
              1. Select DDP Freight Lane
            </legend>

            <div className="grid gap-2.5">
              {/* Air DDP */}
              <label
                htmlFor="shipping-air-ddp"
                className={cn(
                  "flex min-h-14 cursor-pointer items-start gap-3 rounded-[2px] border p-3.5 transition-colors",
                  shippingMethod === "air_ddp"
                    ? "border-forest bg-forest-soft/60"
                    : "border-rule bg-paper-ledger hover:border-ink-muted"
                )}
              >
                <input
                  id="shipping-air-ddp"
                  type="radio"
                  name="shippingMethod"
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
                    <span>8–12 business days · Customs paid</span>
                    <span>{formatUsd(airCalc.landedPerPieceAvgUsd, 2)}/pc</span>
                  </div>
                </div>
              </label>

              {/* Sea-Truck DDP */}
              <label
                htmlFor="shipping-sea-truck-ddp"
                className={cn(
                  "flex min-h-14 cursor-pointer items-start gap-3 rounded-[2px] border p-3.5 transition-colors",
                  shippingMethod === "sea_truck_ddp"
                    ? "border-forest bg-forest-soft/60"
                    : "border-rule bg-paper-ledger hover:border-ink-muted"
                )}
              >
                <input
                  id="shipping-sea-truck-ddp"
                  type="radio"
                  name="shippingMethod"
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
                    <span className="text-forest font-medium">
                      {formatUsd(seaCalc.landedPerPieceAvgUsd, 2)}/pc · Save{" "}
                      {formatUsd(calc.airSavingsWithSeaUsd)}
                    </span>
                  </div>
                </div>
              </label>
            </div>
          </fieldset>

          {/* Region + Quantity Row */}
          <div className="grid gap-4 sm:grid-cols-12">
            {/* Destination Region Radio Fieldset */}
            <fieldset className="space-y-2 sm:col-span-7">
              <legend className="text-xs font-semibold text-ink">
                2. Destination Region
              </legend>
              <div className="grid grid-cols-3 gap-1.5">
                {REGIONS.map((reg) => {
                  const adj = REGION_FREIGHT_ADJUSTMENT_USD[reg.code];
                  const active = destinationRegion === reg.code;
                  return (
                    <label
                      key={reg.code}
                      htmlFor={`region-${reg.code.toLowerCase()}`}
                      className={cn(
                        "flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-[2px] border px-2 py-1.5 text-center transition-colors",
                        active
                          ? "border-forest bg-forest text-paper"
                          : "border-rule bg-paper-raised text-ink hover:border-ink-muted"
                      )}
                    >
                      <input
                        id={`region-${reg.code.toLowerCase()}`}
                        type="radio"
                        name="destinationRegion"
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

            {/* Bale Quantity Stepper */}
            <div className="space-y-2 sm:col-span-5">
              <span
                id="bale-qty-label"
                className="block text-xs font-semibold text-ink"
              >
                3. Bale Quantity
              </span>
              <div
                role="group"
                aria-labelledby="bale-qty-label"
                className="flex items-center justify-between rounded-[2px] border border-rule bg-paper-raised"
              >
                <button
                  type="button"
                  aria-label="Decrease bale quantity"
                  disabled={effectiveQuantity <= 1}
                  onClick={() =>
                    setQuantity(Math.max(1, effectiveQuantity - 1))
                  }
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

          {/* Cost Summary Ledger */}
          <dl
            aria-live="polite"
            className="divide-y divide-rule rounded-[2px] border border-rule bg-paper px-3.5 py-1 text-xs"
          >
            <div className="flex items-center justify-between py-2">
              <dt className="text-ink-muted">Transit &amp; clearance</dt>
              <dd className="font-measurement text-right text-ink">
                {calc.transitLabel}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2">
              <dt className="text-ink-muted">Shipment weight &amp; yield</dt>
              <dd className="font-measurement text-right text-ink">
                {calc.totalWeightKg} kg · {calc.estimatedPiecesMin}–
                {calc.estimatedPiecesMax} pcs
              </dd>
            </div>
            <div className="flex items-center justify-between py-2">
              <dt className="text-ink-muted">Sea-Truck vs Air delta</dt>
              <dd className="font-measurement text-right text-forest">
                {shippingMethod === "sea_truck_ddp"
                  ? `Saving ${formatUsd(calc.airSavingsWithSeaUsd)} vs Air`
                  : `Sea-Truck saves ${formatUsd(calc.airSavingsWithSeaUsd)}`}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2">
              <dt className="text-ink-muted">200 kg+ bulk credit</dt>
              <dd className="font-measurement text-right text-ink">
                {calc.trialCreditEligibleUsd ? `Up to ${formatUsd(calc.trialCreditEligibleUsd)} after verification` : "Trial bales only"}
              </dd>
            </div>
          </dl>

          {calc.totalWeightKg >= 200 ? (
            <div className="rounded-[2px] border border-forest bg-forest-soft px-3.5 py-2.5 text-xs text-forest">
              Your selection reaches{" "}
              <span className="font-measurement font-semibold">
                {calc.totalWeightKg} kg
              </span>{" "}
              — eligible for custom factory bulk pricing on{" "}
              <Link href="/bulk" className="font-semibold underline underline-offset-2">
                /bulk
              </Link>
              .
            </div>
          ) : null}

          {/* Confirmation Dossier OR Checkout Form */}
          {confirmation ? (
            <div
              ref={confirmationRef}
              tabIndex={-1}
              role="status"
              aria-live="polite"
              className="space-y-4 rounded-[2px] border-2 border-forest bg-paper p-4 focus:outline-none"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-3">
                <span className="stamp-seal">
                  <CheckCircle2 className="size-3.5" aria-hidden="true" />
                  ORDER RESERVED
                </span>
                <span className="font-measurement text-xs text-ink-muted">
                  Provider: {confirmation.provider}
                </span>
              </div>

              <div>
                <h3 className="font-serif text-xl font-medium text-ink">
                  Lot reserved for Guangzhou bench filming
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                  Your private inspection portal is live. Once our floor team
                  weighs and films your bale, we send the link directly to{" "}
                  <span className="font-measurement text-ink">
                    {values.buyerWhatsapp}
                  </span>{" "}
                  and{" "}
                  <span className="font-measurement text-ink">
                    {values.buyerEmail}
                  </span>
                  .
                </p>
              </div>

              <dl className="divide-y divide-rule rounded-[2px] border border-rule bg-paper-ledger px-3 text-xs">
                <div className="flex items-center justify-between py-2">
                  <dt className="text-ink-muted">Order number</dt>
                  <dd className="font-measurement font-semibold text-ink">
                    {confirmation.orderNumber}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2">
                  <dt className="text-ink-muted">Total DDP reserved</dt>
                  <dd className="font-measurement font-semibold text-forest">
                    {formatUsd(confirmation.amountUsd)}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2">
                  <dt className="text-ink-muted">Status</dt>
                  <dd className="font-measurement text-ink">
                    {confirmation.status.replace(/_/g, " ")}
                  </dd>
                </div>
              </dl>

              <div className="space-y-2.5">
                <Link
                  href={
                    confirmation.approvalUrl ||
                    `/approve/${confirmation.approvalToken}`
                  }
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-[2px] border border-forest bg-forest px-4 py-2.5 text-sm font-medium text-paper transition-colors hover:bg-forest-hover"
                >
                  <span>Open Pre-Shipment Video Approval Portal</span>
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </Link>

                <a
                  href={confirmationWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-[2px] border border-ink bg-paper-ledger px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-paper-raised"
                >
                  <MessageCircle className="size-4 text-forest" aria-hidden="true" />
                  <span>Confirm Order on WhatsApp</span>
                </a>

                <button
                  type="button"
                  onClick={() => {
                    setConfirmation(null);
                    setSubmitError(null);
                  }}
                  className="w-full py-1.5 text-center text-xs text-ink-muted underline underline-offset-4 hover:text-ink cursor-pointer"
                >
                  Reserve another bale
                </button>
              </div>
            </div>
          ) : (
            <form
              action="/api/checkout"
              method="POST"
              noValidate
              aria-labelledby="checkout-form-heading"
              onSubmit={handleSubmit}
              className="space-y-4 border-t border-rule pt-5"
            >
              <div>
                <h2
                  id="checkout-form-heading"
                  className="font-serif text-xl font-medium text-ink"
                >
                  Reserve Bale &amp; Inspection Video
                </h2>
                <p className="mt-1 text-xs text-ink-muted">
                  Duties, export customs, and pre-shipment bench video are
                  included in your DDP total.
                </p>
              </div>

              {priceUpdatedNotice ? (
                <div
                  role="alert"
                  aria-live="polite"
                  className="flex items-start gap-2 rounded-[2px] border border-forest bg-forest-soft px-3 py-2.5 text-xs text-forest"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <span>{priceUpdatedNotice}</span>
                </div>
              ) : null}

              {isPaused || isOutOfStock ? (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-[2px] border border-stamp bg-stamp-soft px-3 py-2.5 text-xs text-stamp"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <span>
                    {isPaused
                      ? "This bale SKU is currently paused. Message our WhatsApp export desk for upcoming restock lots."
                      : "This bale SKU is currently sold out. Message our WhatsApp export desk to reserve the next sorting floor pull."}
                  </span>
                </div>
              ) : null}

              {submitError ? (
                <div
                  role="alert"
                  aria-live="polite"
                  className="flex items-start gap-2 rounded-[2px] border border-stamp bg-stamp-soft px-3 py-2.5 text-xs text-stamp"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <span>{submitError}</span>
                </div>
              ) : null}

              {/* Full Name */}
              <div className="space-y-1.5">
                <label
                  htmlFor="buyer-name"
                  className="block text-xs font-semibold text-ink"
                >
                  Full name <span className="text-stamp" aria-hidden="true">*</span>
                </label>
                <Input
                  ref={nameInputRef}
                  id="buyer-name"
                  name="buyerName"
                  type="text"
                  required
                  autoComplete="name"
                  enterKeyHint="next"
                  placeholder="Alex Mercer"
                  value={values.buyerName}
                  onChange={(e) => handleFieldChange("buyerName", e.target.value)}
                  onBlur={() => handleFieldBlur("buyerName")}
                  aria-invalid={
                    touched.buyerName && fieldErrors.buyerName ? "true" : "false"
                  }
                  aria-describedby={
                    touched.buyerName && fieldErrors.buyerName
                      ? "buyer-name-error"
                      : undefined
                  }
                />
                {touched.buyerName && fieldErrors.buyerName ? (
                  <p id="buyer-name-error" className="text-xs text-stamp">
                    {fieldErrors.buyerName}
                  </p>
                ) : null}
              </div>

              {/* Email */}
              <div className="space-y-1.5">
                <label
                  htmlFor="buyer-email"
                  className="block text-xs font-semibold text-ink"
                >
                  Email address <span className="text-stamp" aria-hidden="true">*</span>
                </label>
                <Input
                  ref={emailInputRef}
                  id="buyer-email"
                  name="buyerEmail"
                  type="email"
                  required
                  autoComplete="email"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="next"
                  placeholder="buyer@vintagearchive.co"
                  value={values.buyerEmail}
                  onChange={(e) => handleFieldChange("buyerEmail", e.target.value)}
                  onBlur={() => handleFieldBlur("buyerEmail")}
                  aria-invalid={
                    touched.buyerEmail && fieldErrors.buyerEmail ? "true" : "false"
                  }
                  aria-describedby={
                    touched.buyerEmail && fieldErrors.buyerEmail
                      ? "buyer-email-error"
                      : undefined
                  }
                />
                {touched.buyerEmail && fieldErrors.buyerEmail ? (
                  <p id="buyer-email-error" className="text-xs text-stamp">
                    {fieldErrors.buyerEmail}
                  </p>
                ) : null}
              </div>

              {/* WhatsApp (MANDATORY) */}
              <div className="space-y-1.5">
                <label
                  htmlFor="buyer-whatsapp"
                  className="block text-xs font-semibold text-ink"
                >
                  WhatsApp number{" "}
                  <span className="text-stamp" aria-hidden="true">*</span>
                  <span className="ml-1.5 font-measurement text-[11px] font-normal text-forest">
                    (Required for inspection video)
                  </span>
                </label>
                <Input
                  ref={whatsappInputRef}
                  id="buyer-whatsapp"
                  name="buyerWhatsapp"
                  type="tel"
                  inputMode="tel"
                  required
                  autoComplete="tel"
                  enterKeyHint="next"
                  placeholder="+1 917 555 0148"
                  value={values.buyerWhatsapp}
                  onChange={(e) =>
                    handleFieldChange("buyerWhatsapp", e.target.value)
                  }
                  onBlur={() => handleFieldBlur("buyerWhatsapp")}
                  aria-invalid={
                    touched.buyerWhatsapp && fieldErrors.buyerWhatsapp
                      ? "true"
                      : "false"
                  }
                  aria-describedby={
                    touched.buyerWhatsapp && fieldErrors.buyerWhatsapp
                      ? "buyer-whatsapp-help buyer-whatsapp-error"
                      : "buyer-whatsapp-help"
                  }
                />
                <p id="buyer-whatsapp-help" className="text-xs text-ink-muted">
                  Your uncut pre-shipment inspection video and floor-scale photo
                  are sent directly to this WhatsApp number + email before
                  dispatch.
                </p>
                {touched.buyerWhatsapp && fieldErrors.buyerWhatsapp ? (
                  <p id="buyer-whatsapp-error" className="text-xs text-stamp">
                    {fieldErrors.buyerWhatsapp}
                  </p>
                ) : null}
              </div>

              {/* Company / Shop Name (Optional) */}
              <div className="space-y-1.5">
                <label
                  htmlFor="company-name"
                  className="block text-xs font-semibold text-ink"
                >
                  Shop or business name{" "}
                  <span className="font-normal text-ink-muted">(Optional)</span>
                </label>
                <Input
                  id="company-name"
                  name="companyName"
                  type="text"
                  autoComplete="organization"
                  enterKeyHint="next"
                  placeholder="Mercer Street Vintage LLC"
                  value={values.companyName}
                  onChange={(e) =>
                    handleFieldChange("companyName", e.target.value)
                  }
                />
              </div>

              {/* Shipping Address */}
              <div className="space-y-1.5">
                <label
                  htmlFor="shipping-address"
                  className="block text-xs font-semibold text-ink"
                >
                  Door-to-door DDP delivery address{" "}
                  <span className="text-stamp" aria-hidden="true">*</span>
                </label>
                <Textarea
                  ref={addressInputRef}
                  id="shipping-address"
                  name="shippingAddress"
                  required
                  autoComplete="street-address"
                  rows={3}
                  placeholder="248 Wythe Ave, Unit 2B, Brooklyn, NY 11249, United States"
                  value={values.shippingAddress}
                  onChange={(e) =>
                    handleFieldChange("shippingAddress", e.target.value)
                  }
                  onBlur={() => handleFieldBlur("shippingAddress")}
                  aria-invalid={
                    touched.shippingAddress && fieldErrors.shippingAddress
                      ? "true"
                      : "false"
                  }
                  aria-describedby={
                    touched.shippingAddress && fieldErrors.shippingAddress
                      ? "shipping-address-error"
                      : undefined
                  }
                  className="min-h-24"
                />
                {touched.shippingAddress && fieldErrors.shippingAddress ? (
                  <p id="shipping-address-error" className="text-xs text-stamp">
                    {fieldErrors.shippingAddress}
                  </p>
                ) : null}
              </div>

              {/* Packing / Sizing Notes */}
              <div className="space-y-1.5">
                <label
                  htmlFor="order-notes"
                  className="block text-xs font-semibold text-ink"
                >
                  Packing or ratio notes{" "}
                  <span className="font-normal text-ink-muted">(Optional)</span>
                </label>
                <Textarea
                  id="order-notes"
                  name="notes"
                  rows={2}
                  placeholder="e.g., Lean slightly heavier on L/XL, prefer earth tones & washed black"
                  value={values.notes}
                  onChange={(e) => handleFieldChange("notes", e.target.value)}
                  className="min-h-20"
                />
              </div>

              <div className="space-y-2.5 pt-1">
                <Button
                  type="submit"
                  size="lg"
                  disabled={preview || submitting || isOutOfStock || isPaused}
                  className="w-full font-medium"
                >
                  {preview ? "Preview only — orders disabled" : isPaused
                    ? "Bale Currently Paused"
                    : isOutOfStock
                      ? "Sold Out — Restocking"
                      : submitting
                        ? "Reserving lot..."
                        : priceUpdatedNotice
                          ? `Confirm Updated Total ${formatUsd(calc.subtotalUsd)}`
                          : `Reserve & Pay ${formatUsd(calc.subtotalUsd)}`}
                </Button>

                <p className="flex items-start gap-2 text-[11px] leading-relaxed text-ink-muted">
                  <ShieldCheck
                    className="mt-0.5 size-3.5 shrink-0 text-forest"
                    aria-hidden="true"
                  />
                  <span>
                    {preview ? "Sample catalog. Please do not enter personal information." :
                      "We’ll send your inspection video before dispatch. Review the lot and approve it before we ship."}
                  </span>
                </p>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* 200 kg+ Bulk Conversion Strip */}
      <aside
        aria-label="200 kg+ bulk wholesale credit"
        className="rounded-[2px] border border-rule bg-paper-raised p-4"
      >
        <p className="font-serif text-lg font-medium text-ink">
          Ordering 200 kg+ or custom ratios?
        </p>
        <p className="mt-1 text-xs leading-relaxed text-ink-muted">
          Message our export desk on WhatsApp — ask about verified trial credit
          up to $350. Custom hoodie/trouser splits and ex-factory pallet rates
          available directly from Guangzhou.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <a
            href={bulkWhatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-[2px] border border-forest bg-forest px-3.5 py-2 text-xs font-medium text-paper transition-colors hover:bg-forest-hover"
          >
            <MessageCircle className="size-3.5" aria-hidden="true" />
            <span>WhatsApp Export Desk ({product.skuCode})</span>
          </a>
          <Link
            href="/bulk"
            className="inline-flex min-h-10 items-center gap-1 rounded-[2px] border border-ink bg-paper-ledger px-3.5 py-2 text-xs font-medium text-ink transition-colors hover:bg-paper"
          >
            <span>200 kg+ Bulk &amp; Credit</span>
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      </aside>
    </div>
  );
}

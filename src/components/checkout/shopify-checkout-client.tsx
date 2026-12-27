"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CreditCard,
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
  CheckoutConflictBody,
  CheckoutRequestBody,
  CheckoutResponseBody,
} from "@/lib/api-types";
import {
  REGION_FREIGHT_ADJUSTMENT_USD,
  buildWhatsAppUrl,
  calculateDdpPricing,
  formatUsd,
  getTierLabel,
  type BaleProduct,
  type DestinationRegion,
  type ShippingMethod,
} from "@/lib/catalog";
import { saveCheckoutDraft, useCheckoutDraft } from "@/lib/checkout-draft";
import type { CheckoutGatewayStatus } from "@/lib/payments";
import { PaymentBadges } from "@/components/site/payment-badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export interface ShopifyCheckoutClientProps {
  products: BaleProduct[];
  initialSlug?: string;
  initialQuantity?: number;
  initialShipping?: ShippingMethod;
  initialRegion?: DestinationRegion;
  gatewayStatus: CheckoutGatewayStatus;
  hasExplicitQuerySlug: boolean;
}

interface CheckoutFormValues {
  buyerEmail: string;
  buyerWhatsapp: string;
  buyerName: string;
  companyName: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  stateRegion: string;
  postalCode: string;
  notes: string;
  billingSameAsShipping: boolean;
  billingName: string;
  billingAddress: string;
}

type RequiredFieldKey =
  | "buyerEmail"
  | "buyerWhatsapp"
  | "buyerName"
  | "addressLine1"
  | "city"
  | "postalCode";

type FieldErrors = Partial<Record<RequiredFieldKey, string>>;

const REGIONS: { code: DestinationRegion; label: string; countryExample: string }[] = [
  { code: "US", label: "United States", countryExample: "United States" },
  { code: "EU", label: "European Union", countryExample: "Germany / EU" },
  { code: "UK", label: "United Kingdom", countryExample: "United Kingdom" },
];

const INITIAL_FORM: CheckoutFormValues = {
  buyerEmail: "",
  buyerWhatsapp: "",
  buyerName: "",
  companyName: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  stateRegion: "",
  postalCode: "",
  notes: "",
  billingSameAsShipping: true,
  billingName: "",
  billingAddress: "",
};

const FIELD_META: Record<
  RequiredFieldKey,
  { id: string; label: string }
> = {
  buyerEmail: { id: "checkout-email", label: "Email address" },
  buyerWhatsapp: { id: "checkout-whatsapp", label: "WhatsApp number" },
  buyerName: { id: "checkout-name", label: "Full name" },
  addressLine1: { id: "checkout-address-1", label: "Street address" },
  city: { id: "checkout-city", label: "City" },
  postalCode: { id: "checkout-postal", label: "Postal / ZIP code" },
};

function validateField(name: RequiredFieldKey, value: string): string | null {
  const trimmed = value.trim();
  switch (name) {
    case "buyerEmail":
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
        return "Enter a valid email address (for example, buyer@shopname.com).";
      }
      return null;
    case "buyerWhatsapp": {
      const digits = trimmed.replace(/\D/g, "");
      if (digits.length < 7 || digits.length > 18) {
        return "Enter a valid WhatsApp number with country code (for example, +1 917 555 0148).";
      }
      return null;
    }
    case "buyerName":
      if (trimmed.length < 2) {
        return "Enter your full name for DDP customs clearance and commercial invoice.";
      }
      return null;
    case "addressLine1":
      if (trimmed.length < 4) {
        return "Enter your street number and street name for door-to-door delivery.";
      }
      return null;
    case "city":
      if (trimmed.length < 2) {
        return "Enter the delivery city.";
      }
      return null;
    case "postalCode":
      if (trimmed.length < 3) {
        return "Enter a valid postal or ZIP code.";
      }
      return null;
  }
}

function composeShippingAddress(
  values: CheckoutFormValues,
  region: DestinationRegion
): string {
  const regionLabel =
    REGIONS.find((r) => r.code === region)?.label ?? "United States";
  const parts = [
    values.addressLine1.trim(),
    values.addressLine2.trim(),
    [values.city.trim(), values.stateRegion.trim(), values.postalCode.trim()]
      .filter(Boolean)
      .join(", "),
    regionLabel,
  ].filter(Boolean);
  return parts.join(", ");
}

export function ShopifyCheckoutClient({
  products,
  initialSlug,
  initialQuantity = 1,
  initialShipping = "sea_truck_ddp",
  initialRegion = "US",
  gatewayStatus,
  hasExplicitQuerySlug,
}: ShopifyCheckoutClientProps) {
  const preview = process.env.NEXT_PUBLIC_READ_ONLY_PREVIEW === "true";

  const defaultProduct = React.useMemo(() => {
    const bySlug = initialSlug
      ? products.find((p) => p.slug === initialSlug)
      : undefined;
    if (bySlug) return bySlug;
    return (
      products.find((p) => p.featured && p.stockCount > 0) ??
      products.find((p) => p.stockCount > 0) ??
      products[0]
    );
  }, [products, initialSlug]);

  const savedDraft = useCheckoutDraft();
  const validDraft =
    !hasExplicitQuerySlug &&
    savedDraft &&
    products.some((p) => p.slug === savedDraft.slug)
      ? savedDraft
      : null;

  const [selectedSlugOverride, setSelectedSlugOverride] = React.useState<
    string | null
  >(null);
  const [quantityOverride, setQuantityOverride] = React.useState<number | null>(
    null
  );
  const [shippingOverride, setShippingOverride] =
    React.useState<ShippingMethod | null>(null);
  const [regionOverride, setRegionOverride] =
    React.useState<DestinationRegion | null>(null);

  const selectedSlug =
    selectedSlugOverride ?? validDraft?.slug ?? defaultProduct?.slug ?? "";
  const quantity =
    quantityOverride ??
    validDraft?.quantity ??
    Math.max(1, Math.min(10, initialQuantity));
  const shippingMethod: ShippingMethod =
    shippingOverride ?? validDraft?.shippingMethod ?? initialShipping;
  const destinationRegion: DestinationRegion =
    regionOverride ?? validDraft?.destinationRegion ?? initialRegion;

  const setSelectedSlug = (next: string) => setSelectedSlugOverride(next);
  const setQuantity = (next: number) => setQuantityOverride(next);
  const setShippingMethod = (next: ShippingMethod) => setShippingOverride(next);
  const setDestinationRegion = (next: DestinationRegion) =>
    setRegionOverride(next);

  const [productOverrides, setProductOverrides] = React.useState<
    Record<string, BaleProduct>
  >({});
  const [paymentChoice, setPaymentChoice] = React.useState<"card" | "wire">(
    "card"
  );

  // Persist user-driven selection so refreshing /checkout keeps the chosen bale & lane
  React.useEffect(() => {
    if (
      !selectedSlug ||
      (!hasExplicitQuerySlug &&
        selectedSlugOverride === null &&
        quantityOverride === null &&
        shippingOverride === null &&
        regionOverride === null)
    ) {
      return;
    }
    saveCheckoutDraft({
      slug: selectedSlug,
      quantity,
      shippingMethod,
      destinationRegion,
    });
  }, [
    hasExplicitQuerySlug,
    selectedSlug,
    quantity,
    shippingMethod,
    destinationRegion,
    selectedSlugOverride,
    quantityOverride,
    shippingOverride,
    regionOverride,
  ]);

  const liveProduct = React.useMemo(() => {
    if (selectedSlug && productOverrides[selectedSlug]) {
      return productOverrides[selectedSlug];
    }
    return (
      products.find((p) => p.slug === selectedSlug) ??
      defaultProduct
    );
  }, [selectedSlug, productOverrides, products, defaultProduct]);

  const [values, setValues] = React.useState<CheckoutFormValues>(INITIAL_FORM);
  const [touched, setTouched] = React.useState<
    Partial<Record<RequiredFieldKey, boolean>>
  >({});
  const [fieldErrors, setFieldErrors] = React.useState<FieldErrors>({});
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [priceUpdatedNotice, setPriceUpdatedNotice] = React.useState<
    string | null
  >(null);
  const [submitting, setSubmitting] = React.useState<boolean>(false);
  const [confirmation, setConfirmation] =
    React.useState<CheckoutResponseBody | null>(null);
  const [submittedSnapshot, setSubmittedSnapshot] = React.useState<{
    product: BaleProduct;
    quantity: number;
    shippingMethod: ShippingMethod;
    destinationRegion: DestinationRegion;
    shippingAddress: string;
    buyerName: string;
    buyerEmail: string;
    buyerWhatsapp: string;
    totalUsd: number;
    totalWeightKg: number;
  } | null>(null);

  // Shopify-style trial credit / code box
  const [creditCode, setCreditCode] = React.useState("");
  const [creditMessage, setCreditMessage] = React.useState<string | null>(null);

  const errorSummaryRef = React.useRef<HTMLDivElement>(null);
  const confirmationRef = React.useRef<HTMLDivElement>(null);

  if (!liveProduct) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="font-serif text-3xl font-medium text-ink">
          No bales available for checkout
        </h1>
        <p className="mt-3 text-sm text-ink-muted">
          Return to the catalog to inspect current Guangzhou floor stock.
        </p>
        <Link
          href="/bales"
          className="mt-6 inline-flex min-h-11 items-center justify-center rounded-[2px] border border-forest bg-forest px-5 py-2.5 text-sm font-medium text-paper hover:bg-forest-hover"
        >
          Browse bale catalog
        </Link>
      </div>
    );
  }

  const maxOrderableQuantity = Math.min(10, Math.max(1, liveProduct.stockCount));
  const effectiveQuantity = Math.min(quantity, maxOrderableQuantity);
  const isOutOfStock = liveProduct.stockCount <= 0;
  const isPaused = liveProduct.active === false;

  const calc = calculateDdpPricing(
    liveProduct,
    shippingMethod,
    destinationRegion,
    effectiveQuantity
  );
  const airCalc = calculateDdpPricing(
    liveProduct,
    "air_ddp",
    destinationRegion,
    effectiveQuantity
  );
  const seaCalc = calculateDdpPricing(
    liveProduct,
    "sea_truck_ddp",
    destinationRegion,
    effectiveQuantity
  );
  const regionAdjustmentTotal =
    REGION_FREIGHT_ADJUSTMENT_USD[destinationRegion] * effectiveQuantity;
  const baseBaleSubtotalUsd = calc.subtotalUsd - regionAdjustmentTotal;

  const handleFieldChange = (
    field: keyof CheckoutFormValues,
    nextValue: string | boolean
  ) => {
    setValues((prev) => ({ ...prev, [field]: nextValue }));
    if (
      typeof nextValue === "string" &&
      field in FIELD_META &&
      fieldErrors[field as RequiredFieldKey]
    ) {
      const nextErr = validateField(field as RequiredFieldKey, nextValue);
      setFieldErrors((prev) => {
        const copy = { ...prev };
        if (nextErr) copy[field as RequiredFieldKey] = nextErr;
        else delete copy[field as RequiredFieldKey];
        return copy;
      });
    }
    if (submitError) setSubmitError(null);
  };

  const handleFieldBlur = (field: RequiredFieldKey) => {
    // Only validate on blur if user entered something (avoid premature errors on untouched tab-through)
    if (values[field].trim() === "" && !touched[field]) {
      return;
    }
    setTouched((prev) => ({ ...prev, [field]: true }));
    const err = validateField(field, values[field]);
    setFieldErrors((prev) => {
      const copy = { ...prev };
      if (err) copy[field] = err;
      else delete copy[field];
      return copy;
    });
  };

  const handleCreditApply = () => {
    const trimmed = creditCode.trim();
    if (!trimmed) {
      setCreditMessage(
        "Enter a prior trial order number (e.g. RTG-260408-104) or reference code."
      );
      return;
    }
    setCreditMessage(
      `Reference "${trimmed}" noted. Up to $350 trial-to-bulk credit is manually verified on 200 kg+ wholesale invoices via /bulk and does not discount single-bale checkout.`
    );
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || preview || isOutOfStock || isPaused) return;

    const requiredKeys: RequiredFieldKey[] = [
      "buyerEmail",
      "buyerWhatsapp",
      "buyerName",
      "addressLine1",
      "city",
      "postalCode",
    ];
    const nextErrors: FieldErrors = {};
    for (const key of requiredKeys) {
      const err = validateField(key, values[key]);
      if (err) nextErrors[key] = err;
    }

    if (Object.keys(nextErrors).length > 0) {
      setTouched({
        buyerEmail: true,
        buyerWhatsapp: true,
        buyerName: true,
        addressLine1: true,
        city: true,
        postalCode: true,
      });
      setFieldErrors(nextErrors);
      setSubmitError(
        "Review the highlighted details below before completing your order."
      );
      requestAnimationFrame(() => {
        errorSummaryRef.current?.focus();
      });
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    setPriceUpdatedNotice(null);

    const shippingAddress = composeShippingAddress(values, destinationRegion);
    const composedNotes = [
      values.notes.trim(),
      !values.billingSameAsShipping && values.billingAddress.trim()
        ? `Billing: ${values.billingName.trim() ? `${values.billingName.trim()} — ` : ""}${values.billingAddress.trim()}`
        : "",
      creditCode.trim() ? `Ref/Credit code: ${creditCode.trim()}` : "",
    ]
      .filter(Boolean)
      .join(" | ");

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
      shippingAddress,
      notes: composedNotes || undefined,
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
            const updated = data.updatedProduct;
            setProductOverrides((prev) => ({
              ...prev,
              [updated.slug]: updated,
            }));
            setPriceUpdatedNotice(data.error);
            return;
          }
          if (data.code === "INSUFFICIENT_STOCK") {
            if (data.updatedProduct) {
              const updated = data.updatedProduct;
              setProductOverrides((prev) => ({
                ...prev,
                [updated.slug]: updated,
              }));
            } else if (typeof data.availableStock === "number") {
              setProductOverrides((prev) => ({
                ...prev,
                [liveProduct.slug]: {
                  ...liveProduct,
                  stockCount: data.availableStock!,
                },
              }));
            }
          }
          if (data.code === "PRODUCT_INACTIVE") {
            setProductOverrides((prev) => ({
              ...prev,
              [liveProduct.slug]: { ...liveProduct, active: false },
            }));
          }
        }
        const message =
          (data && "error" in data && data.error) ||
          (data && "message" in data && data.message) ||
          "Unable to create checkout reservation. Please try again or contact our Guangzhou WhatsApp desk.";
        setSubmitError(message);
        requestAnimationFrame(() => {
          errorSummaryRef.current?.focus();
        });
        return;
      }

      setSubmittedSnapshot({
        product: liveProduct,
        quantity: effectiveQuantity,
        shippingMethod,
        destinationRegion,
        shippingAddress,
        buyerName: values.buyerName.trim(),
        buyerEmail: values.buyerEmail.trim(),
        buyerWhatsapp: values.buyerWhatsapp.trim(),
        totalUsd: data.amountUsd,
        totalWeightKg: calc.totalWeightKg,
      });
      setConfirmation(data);
      requestAnimationFrame(() => {
        confirmationRef.current?.focus();
      });
    } catch {
      setSubmitError(
        "Network interruption while submitting checkout. Your entered details are preserved—please retry."
      );
      requestAnimationFrame(() => {
        errorSummaryRef.current?.focus();
      });
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappHelpUrl = buildWhatsAppUrl(
    `Hi Realism Thrift Global, I am at checkout for ${effectiveQuantity}x ${liveProduct.title} (${liveProduct.skuCode}, ${calc.totalWeightKg} kg, ${shippingMethod === "air_ddp" ? "Air DDP" : "Sea-Truck DDP"} to ${destinationRegion}).`
  );

  const errorEntries = (
    Object.keys(FIELD_META) as RequiredFieldKey[]
  ).filter((key) => Boolean(fieldErrors[key]));

  const summaryPanel = (
    <div className="space-y-6">
      {/* Bale Line Item */}
      <div className="space-y-4">
        <div className="flex items-start gap-4">
          <div className="relative shrink-0">
            <div className="h-20 w-24 overflow-hidden rounded-[2px] border border-rule bg-paper-ledger">
              <Image
                src={liveProduct.heroImage}
                alt={liveProduct.title}
                width={192}
                height={144}
                className="h-full w-full object-cover"
              />
            </div>
            <span
              aria-label={`Quantity ${effectiveQuantity}`}
              className="absolute -top-2 -right-2 inline-flex h-6 min-w-6 items-center justify-center rounded-full border border-paper bg-forest px-1.5 font-measurement text-xs font-semibold text-paper"
            >
              {effectiveQuantity}
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-measurement text-[11px] font-medium text-ink-muted">
                {liveProduct.skuCode}
              </span>
              <span aria-hidden="true" className="text-rule-strong/40">
                ·
              </span>
              <span className="font-measurement text-[11px] text-forest">
                {getTierLabel(liveProduct.tier)}
              </span>
            </div>
            <h2 className="mt-0.5 font-serif text-lg leading-snug font-medium text-ink">
              {liveProduct.title}
            </h2>
            <p className="mt-1 font-measurement text-xs text-ink-muted">
              {calc.totalWeightKg} kg · {calc.estimatedPiecesMin}–
              {calc.estimatedPiecesMax} est. pcs · {liveProduct.grade}
            </p>
          </div>

          <div className="text-right">
            <p className="font-measurement text-sm font-semibold text-ink">
              {formatUsd(baseBaleSubtotalUsd)}
            </p>
            <p className="font-measurement text-[11px] text-ink-muted">
              {formatUsd(calc.landedPerPieceAvgUsd, 2)}/pc
            </p>
          </div>
        </div>

        {/* Inline Quantity Stepper & SKU Switcher (only before confirmation) */}
        {!confirmation ? (
          <div className="grid gap-3 border-t border-rule pt-4 sm:grid-cols-12">
            <div className="sm:col-span-8">
              <label
                htmlFor="checkout-sku-select"
                className="block text-[11px] font-medium text-ink-muted"
              >
                Selected export bale
              </label>
              <select
                id="checkout-sku-select"
                value={liveProduct.slug}
                onChange={(e) => {
                  setSelectedSlug(e.target.value);
                  setQuantity(1);
                  setPriceUpdatedNotice(null);
                }}
                className="mt-1 h-10 w-full rounded-[2px] border border-rule bg-paper-ledger px-2.5 text-xs text-ink focus-visible:outline-2 focus-visible:outline-forest"
              >
                {products.map((item) => (
                  <option key={item.slug} value={item.slug}>
                    {item.skuCode} — {item.title} ({item.weightKg} kg
                    {item.stockCount <= 0 ? " · Sold out" : ""})
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-4">
              <span
                id="summary-qty-label"
                className="block text-[11px] font-medium text-ink-muted"
              >
                Quantity
              </span>
              <div
                role="group"
                aria-labelledby="summary-qty-label"
                className="mt-1 flex h-10 items-center justify-between rounded-[2px] border border-rule bg-paper-ledger"
              >
                <button
                  type="button"
                  aria-label="Decrease bale quantity"
                  disabled={effectiveQuantity <= 1}
                  onClick={() => setQuantity(Math.max(1, effectiveQuantity - 1))}
                  className="inline-flex h-full w-9 items-center justify-center border-r border-rule text-ink hover:bg-paper disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="size-3.5" aria-hidden="true" />
                </button>
                <span className="font-measurement text-xs font-semibold text-ink">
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
                  className="inline-flex h-full w-9 items-center justify-center border-l border-rule text-ink hover:bg-paper disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Shopify-style Credit / Reference Code Box */}
      {!confirmation ? (
        <div className="border-t border-rule pt-5">
          <label
            htmlFor="checkout-credit-code"
            className="block text-xs font-medium text-ink"
          >
            Trial order reference or discount code
          </label>
          <div className="mt-1.5 flex gap-2">
            <Input
              id="checkout-credit-code"
              type="text"
              value={creditCode}
              onChange={(e) => {
                setCreditCode(e.target.value);
                if (creditMessage) setCreditMessage(null);
              }}
              placeholder="e.g. RTG-260408-104"
              className="h-10 bg-paper-ledger font-measurement text-xs"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCreditApply}
              className="h-10 shrink-0 px-4"
            >
              Apply
            </Button>
          </div>
          {creditMessage ? (
            <p className="mt-2 text-xs leading-relaxed text-ink-muted">
              {creditMessage}
            </p>
          ) : null}
        </div>
      ) : null}

      {/* Cost Ledger */}
      <dl className="space-y-2.5 border-t border-rule pt-5 text-sm">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-ink-muted">
            Bale subtotal ({effectiveQuantity} × {liveProduct.weightKg} kg)
          </dt>
          <dd className="font-measurement font-medium text-ink">
            {formatUsd(baseBaleSubtotalUsd)}
          </dd>
        </div>

        <div className="flex items-center justify-between gap-3">
          <dt className="text-ink-muted">
            Destination freight ({destinationRegion})
          </dt>
          <dd className="font-measurement font-medium text-ink">
            {regionAdjustmentTotal === 0
              ? "Base ($0)"
              : `+${formatUsd(regionAdjustmentTotal)}`}
          </dd>
        </div>

        <div className="flex items-center justify-between gap-3">
          <dt className="text-ink-muted">
            {shippingMethod === "air_ddp"
              ? "Air DDP (8–12 business days)"
              : "Sea-Truck DDP (20–35 calendar days)"}
          </dt>
          <dd className="font-measurement text-xs font-medium text-forest">
            Included
          </dd>
        </div>

        <div className="flex items-center justify-between gap-3">
          <dt className="text-ink-muted">Import duties, VAT &amp; customs</dt>
          <dd className="font-measurement text-xs font-medium text-forest">
            DDP Paid ($0 at door)
          </dd>
        </div>

        <div className="flex items-baseline justify-between gap-3 border-t border-rule-strong pt-4">
          <dt className="font-serif text-lg font-medium text-ink">Total</dt>
          <dd className="text-right">
            <span className="mr-1.5 font-measurement text-xs text-ink-muted">
              USD
            </span>
            <span className="font-measurement text-2xl font-semibold text-ink">
              {formatUsd(calc.subtotalUsd)}
            </span>
          </dd>
        </div>
      </dl>

      {/* Per-piece Landed Economics */}
      <div className="rounded-[2px] border border-forest/30 bg-forest-soft/70 px-3.5 py-3">
        <div className="flex items-center justify-between gap-2 font-measurement text-xs">
          <span className="font-medium text-forest">Landed cost per piece</span>
          <span className="font-semibold text-ink">
            ≈ {formatUsd(calc.landedPerPieceAvgUsd, 2)} / pc
          </span>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-ink-muted">
          Range {formatUsd(calc.landedPerPieceLowUsd, 2)}–
          {formatUsd(calc.landedPerPieceHighUsd, 2)}/pc across{" "}
          {calc.estimatedPiecesMin}–{calc.estimatedPiecesMax} flat-measured
          US/EU pieces.
        </p>
      </div>

      {/* 200 kg+ Bulk Banner */}
      {calc.totalWeightKg >= 200 ? (
        <div className="rounded-[2px] border border-forest bg-paper-ledger p-3.5 text-xs text-ink">
          <p className="font-semibold text-forest">
            Your order reaches {calc.totalWeightKg} kg — factory bulk tier
          </p>
          <p className="mt-1 text-ink-muted">
            Qualifies for custom pallet/container rates and trial credit review
            on{" "}
            <Link
              href="/bulk"
              className="font-medium text-forest underline underline-offset-2"
            >
              200 kg+ Bulk Orders
            </Link>
            .
          </p>
        </div>
      ) : null}

      {/* Guarantee & Payment Badges */}
      <div className="space-y-4 border-t border-rule pt-5">
        <div className="flex items-start gap-2.5 text-xs leading-relaxed text-ink-muted">
          <Video
            className="mt-0.5 size-4 shrink-0 text-forest"
            aria-hidden="true"
          />
          <p>
            <strong className="font-medium text-ink">
              Pre-shipment video guarantee:
            </strong>{" "}
            Nothing leaves our Guangzhou floor until you review your bale on
            uncut video and click approve.
          </p>
        </div>

        <PaymentBadges size="sm" showOceanpaymentNote />
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      {/* Minimal Distraction-Free Shopify-Style Checkout Header */}
      <header className="border-b border-rule bg-paper-ledger">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="group flex flex-col focus-visible:outline-2 focus-visible:outline-forest"
          >
            <span className="font-serif text-xl font-medium tracking-tight text-ink sm:text-2xl">
              Realism Thrift Global
            </span>
            <span className="font-measurement text-[11px] text-ink-muted">
              Guangzhou Direct Export · Secure Bale Checkout
            </span>
          </Link>

          <div className="flex items-center gap-4">
            <span className="hidden items-center gap-1.5 font-measurement text-xs text-forest sm:inline-flex">
              <Lock className="size-3.5" aria-hidden="true" />
              <span>SSL Encrypted</span>
            </span>
            <Link
              href={`/bales/${liveProduct.slug}`}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-[2px] border border-rule bg-paper px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-ink hover:text-forest"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              <span>Return to bale</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Mobile Collapsible Order Summary Bar (Shopify signature mobile pattern) */}
      <div className="border-b border-rule bg-paper-raised lg:hidden">
        <details className="checkout-summary-accordion mx-auto max-w-6xl">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 text-sm font-medium text-ink select-none sm:px-6">
            <span className="inline-flex items-center gap-2 text-forest">
              <ChevronDown
                className="checkout-summary-chevron size-4 transition-transform duration-200"
                aria-hidden="true"
              />
              <span>Order summary ({effectiveQuantity} bale{effectiveQuantity > 1 ? "s" : ""})</span>
            </span>
            <span className="font-measurement text-base font-semibold text-ink">
              {formatUsd(calc.subtotalUsd)}
            </span>
          </summary>
          <div className="border-t border-rule px-4 py-5 sm:px-6">
            {summaryPanel}
          </div>
        </details>
      </div>

      {/* Main Shopify 2-Column Split */}
      <main id="main-content" className="flex-1">
        <div className="mx-auto grid max-w-6xl lg:grid-cols-12">
          {/* Left Column: Checkout Flow / Order Confirmation */}
          <div className="px-4 py-8 sm:px-6 lg:col-span-7 lg:border-r lg:border-rule lg:py-10 lg:pr-10 lg:pl-8">
            {/* Step Breadcrumb */}
            <nav
              aria-label="Checkout progress"
              className="mb-7 flex flex-wrap items-center gap-1.5 font-measurement text-xs text-ink-muted"
            >
              <Link href="/bales" className="hover:text-forest">
                Catalog
              </Link>
              <ChevronRight className="size-3.5" aria-hidden="true" />
              <span
                className={cn(
                  !confirmation ? "font-semibold text-ink" : "text-forest"
                )}
              >
                Information &amp; DDP Delivery
              </span>
              <ChevronRight className="size-3.5" aria-hidden="true" />
              <span
                className={cn(
                  !confirmation ? "font-semibold text-ink" : "text-forest"
                )}
              >
                Oceanpayment
              </span>
              <ChevronRight className="size-3.5" aria-hidden="true" />
              <span
                className={cn(
                  confirmation ? "font-semibold text-forest" : "text-ink-muted"
                )}
              >
                Video Sign-Off
              </span>
            </nav>

            {confirmation && submittedSnapshot ? (
              /* Shopify-Style Order Confirmation View */
              <div
                ref={confirmationRef}
                tabIndex={-1}
                className="space-y-6 outline-none"
              >
                <div className="flex items-start gap-3.5 border-b border-rule pb-6">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-full border border-forest bg-forest-soft text-forest">
                    <CheckCircle2 className="size-6" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="font-measurement text-xs text-forest">
                      Order {confirmation.orderNumber}
                    </p>
                    <h1 className="mt-0.5 font-serif text-3xl font-medium text-ink">
                      Thank you, {submittedSnapshot.buyerName}.
                    </h1>
                    <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                      Your export bale lot is reserved on our Guangzhou floor.
                      Next, our bench team films your uncut rack pull and scale
                      check and sends the private sign-off link to your WhatsApp
                      and email.
                    </p>
                  </div>
                </div>

                {/* Oceanpayment Live Hosted Handoff (active once Oceanpayment env vars are configured) */}
                {confirmation.provider === "oceanpayment" &&
                confirmation.gatewayActionUrl &&
                confirmation.gatewayFormFields ? (
                  <div className="rounded-[2px] border border-forest bg-forest-soft/60 p-5">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-serif text-xl font-medium text-ink">
                        Complete payment on Oceanpayment
                      </h2>
                      <Badge variant="forest">PCI-DSS Hosted</Badge>
                    </div>
                    <p className="mt-2 text-sm text-ink-muted">
                      Your order is awaiting card settlement. Continue to
                      Oceanpayment’s encrypted terminal to authorize{" "}
                      <span className="font-measurement font-semibold text-ink">
                        {formatUsd(confirmation.amountUsd)}
                      </span>
                      .
                    </p>
                    <form
                      method="POST"
                      action={confirmation.gatewayActionUrl}
                      className="mt-4"
                    >
                      {Object.entries(confirmation.gatewayFormFields).map(
                        ([key, value]) => (
                          <input
                            key={key}
                            type="hidden"
                            name={key}
                            value={value}
                          />
                        )
                      )}
                      <Button type="submit" size="lg" className="w-full sm:w-auto">
                        <Lock className="size-4" aria-hidden="true" />
                        <span>
                          Continue to Oceanpayment ({formatUsd(confirmation.amountUsd)})
                        </span>
                      </Button>
                    </form>
                  </div>
                ) : (
                  <div className="rounded-[2px] border border-rule bg-paper-ledger p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-serif text-xl font-medium text-ink">
                        Reservation confirmed (Sandbox / Pre-Gateway Mode)
                      </h2>
                      <Badge variant="default">
                        {confirmation.status.replaceAll("_", " ")}
                      </Badge>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                      Live Oceanpayment card capture is currently staged via
                      environment configuration. No live card charge was taken;
                      your lot reservation and private video approval portal are
                      ready below.
                    </p>
                  </div>
                )}

                {/* Order Details Box (Shopify confirmation style) */}
                <section className="rounded-[2px] border border-rule bg-paper-ledger p-5">
                  <h2 className="font-serif text-lg font-medium text-ink">
                    Order details
                  </h2>
                  <dl className="mt-4 grid gap-4 border-t border-rule pt-4 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-xs font-medium text-ink-muted">
                        Contact &amp; WhatsApp
                      </dt>
                      <dd className="mt-1 text-ink">
                        <p>{submittedSnapshot.buyerEmail}</p>
                        <p className="font-measurement text-xs text-forest">
                          WhatsApp: {submittedSnapshot.buyerWhatsapp}
                        </p>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-ink-muted">
                        Payment gateway
                      </dt>
                      <dd className="mt-1 text-ink">
                        <p>
                          {confirmation.provider === "oceanpayment"
                            ? "Oceanpayment Hosted Terminal"
                            : "Staged Reservation (Oceanpayment Ready)"}
                        </p>
                        <p className="font-measurement text-xs text-ink-muted">
                          {formatUsd(confirmation.amountUsd)} USD
                        </p>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-ink-muted">
                        DDP shipping address
                      </dt>
                      <dd className="mt-1 text-ink">
                        {submittedSnapshot.shippingAddress}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-ink-muted">
                        DDP freight lane
                      </dt>
                      <dd className="mt-1 text-ink">
                        {submittedSnapshot.shippingMethod === "air_ddp"
                          ? "Air DDP (8–12 business days · Customs paid)"
                          : "Sea-Truck DDP (20–35 calendar days · Customs paid)"}
                      </dd>
                    </div>
                  </dl>
                </section>

                {/* Primary Next Actions */}
                <div className="flex flex-col gap-3 sm:flex-row">
                  <Link
                    href={confirmation.approvalUrl}
                    className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-[2px] border border-forest bg-forest px-5 py-3 text-sm font-medium text-paper transition-colors hover:bg-forest-hover"
                  >
                    <Video className="size-4" aria-hidden="true" />
                    <span>Open pre-shipment video approval portal</span>
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  </Link>
                  <a
                    href={buildWhatsAppUrl(
                      `Hi Realism Thrift Global, I reserved order ${confirmation.orderNumber} (${submittedSnapshot.quantity}x ${submittedSnapshot.product.skuCode}, ${submittedSnapshot.totalWeightKg} kg). My WhatsApp is ${submittedSnapshot.buyerWhatsapp}.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[2px] border border-ink bg-paper-ledger px-5 py-3 text-sm font-medium text-ink transition-colors hover:bg-paper-raised"
                  >
                    <MessageCircle className="size-4" aria-hidden="true" />
                    <span>Message Guangzhou desk</span>
                  </a>
                </div>

                <div className="border-t border-rule pt-4 text-xs text-ink-muted">
                  <Link
                    href="/bales"
                    className="font-medium text-ink underline underline-offset-4 hover:text-forest"
                  >
                    Continue browsing vintage bales
                  </Link>
                </div>
              </div>
            ) : (
              /* Main Shopify-Style Checkout Form */
              <form onSubmit={handleSubmit} noValidate className="space-y-8">
                {/* Preview Warning */}
                {preview ? (
                  <div className="rounded-[2px] border border-rule-strong bg-paper-raised px-4 py-3 text-xs text-ink">
                    <strong className="font-semibold">
                      Read-only visual preview:
                    </strong>{" "}
                    Checkout submission is disabled in preview builds. Do not
                    enter personal details.
                  </div>
                ) : null}

                {/* Focusable Error Summary (UI/UX Pro Max & WCAG) */}
                {submitError || errorEntries.length > 0 ? (
                  <div
                    ref={errorSummaryRef}
                    role="alert"
                    tabIndex={-1}
                    className="rounded-[2px] border border-stamp bg-stamp-soft p-4 text-sm text-stamp outline-none"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertCircle
                        className="mt-0.5 size-4 shrink-0"
                        aria-hidden="true"
                      />
                      <div className="space-y-2">
                        <p className="font-semibold">
                          {submitError ??
                            "Complete the required fields below before placing your order."}
                        </p>
                        {errorEntries.length > 0 ? (
                          <ul className="list-disc space-y-1 pl-4 text-xs">
                            {errorEntries.map((key) => (
                              <li key={key}>
                                <a
                                  href={`#${FIELD_META[key].id}`}
                                  className="underline underline-offset-2 hover:opacity-80"
                                >
                                  {FIELD_META[key].label}: {fieldErrors[key]}
                                </a>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    </div>
                  </div>
                ) : null}

                {/* Price Change Notice */}
                {priceUpdatedNotice ? (
                  <div
                    role="status"
                    className="rounded-[2px] border border-forest bg-forest-soft p-3.5 text-xs text-forest"
                  >
                    {priceUpdatedNotice}
                  </div>
                ) : null}

                <fieldset disabled={preview || submitting} className="space-y-8">
                  {/* SECTION 1: Contact & Mandatory WhatsApp */}
                  <section aria-labelledby="checkout-contact-heading" className="space-y-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule pb-2.5">
                      <h1
                        id="checkout-contact-heading"
                        className="font-serif text-2xl font-medium text-ink"
                      >
                        Contact
                      </h1>
                      <a
                        href={whatsappHelpUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-forest underline underline-offset-4 hover:opacity-80"
                      >
                        <MessageCircle className="size-3.5" aria-hidden="true" />
                        <span>Need sizing advice on WhatsApp?</span>
                      </a>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      {/* Email */}
                      <div className="space-y-1">
                        <label
                          htmlFor={FIELD_META.buyerEmail.id}
                          className="block text-xs font-semibold text-ink"
                        >
                          Email address{" "}
                          <span aria-hidden="true" className="text-stamp">
                            *
                          </span>
                        </label>
                        <p
                          id="checkout-email-hint"
                          className="text-[11px] text-ink-muted"
                        >
                          For commercial invoice &amp; video portal link
                        </p>
                        <Input
                          id={FIELD_META.buyerEmail.id}
                          name="buyerEmail"
                          type="email"
                          inputMode="email"
                          autoComplete="email"
                          required
                          enterKeyHint="next"
                          placeholder="buyer@shopname.com"
                          value={values.buyerEmail}
                          onChange={(e) =>
                            handleFieldChange("buyerEmail", e.target.value)
                          }
                          onBlur={() => handleFieldBlur("buyerEmail")}
                          aria-invalid={
                            Boolean(fieldErrors.buyerEmail) ? "true" : "false"
                          }
                          aria-describedby={
                            fieldErrors.buyerEmail
                              ? "checkout-email-hint checkout-email-error"
                              : "checkout-email-hint"
                          }
                          className="bg-paper-ledger"
                        />
                        {fieldErrors.buyerEmail ? (
                          <p
                            id="checkout-email-error"
                            className="text-xs text-stamp"
                          >
                            {fieldErrors.buyerEmail}
                          </p>
                        ) : null}
                      </div>

                      {/* WhatsApp (MANDATORY) */}
                      <div className="space-y-1">
                        <label
                          htmlFor={FIELD_META.buyerWhatsapp.id}
                          className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-ink"
                        >
                          <span>
                            WhatsApp number{" "}
                            <span aria-hidden="true" className="text-stamp">
                              *
                            </span>
                          </span>
                          <span className="rounded-[2px] bg-forest-soft px-1.5 py-0.5 font-measurement text-[10px] font-medium text-forest">
                            Required for video
                          </span>
                        </label>
                        <p
                          id="checkout-whatsapp-hint"
                          className="text-[11px] text-ink-muted"
                        >
                          Include country code (e.g. +1, +44, +49)
                        </p>
                        <Input
                          id={FIELD_META.buyerWhatsapp.id}
                          name="buyerWhatsapp"
                          type="tel"
                          inputMode="tel"
                          autoComplete="tel"
                          required
                          enterKeyHint="next"
                          placeholder="+1 917 555 0148"
                          value={values.buyerWhatsapp}
                          onChange={(e) =>
                            handleFieldChange("buyerWhatsapp", e.target.value)
                          }
                          onBlur={() => handleFieldBlur("buyerWhatsapp")}
                          aria-invalid={
                            Boolean(fieldErrors.buyerWhatsapp) ? "true" : "false"
                          }
                          aria-describedby={
                            fieldErrors.buyerWhatsapp
                              ? "checkout-whatsapp-hint checkout-whatsapp-error"
                              : "checkout-whatsapp-hint"
                          }
                          className="bg-paper-ledger font-measurement"
                        />
                        {fieldErrors.buyerWhatsapp ? (
                          <p
                            id="checkout-whatsapp-error"
                            className="text-xs text-stamp"
                          >
                            {fieldErrors.buyerWhatsapp}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </section>

                  {/* SECTION 2: Delivery Address (DDP) */}
                  <section aria-labelledby="checkout-delivery-heading" className="space-y-4">
                    <div className="border-b border-rule pb-2.5">
                      <h2
                        id="checkout-delivery-heading"
                        className="font-serif text-2xl font-medium text-ink"
                      >
                        Delivery (DDP door-to-door)
                      </h2>
                    </div>

                    {/* Destination Region Selector */}
                    <fieldset className="space-y-2">
                      <legend className="text-xs font-semibold text-ink">
                        Destination customs zone
                      </legend>
                      <div className="grid grid-cols-3 gap-2">
                        {REGIONS.map((reg) => {
                          const adj = REGION_FREIGHT_ADJUSTMENT_USD[reg.code];
                          const active = destinationRegion === reg.code;
                          return (
                            <label
                              key={reg.code}
                              htmlFor={`checkout-region-${reg.code.toLowerCase()}`}
                              className={cn(
                                "flex min-h-12 cursor-pointer flex-col items-center justify-center rounded-[2px] border px-2 py-2 text-center transition-colors",
                                active
                                  ? "border-forest bg-forest text-paper"
                                  : "border-rule bg-paper-ledger text-ink hover:border-ink-muted"
                              )}
                            >
                              <input
                                id={`checkout-region-${reg.code.toLowerCase()}`}
                                type="radio"
                                name="destinationRegion"
                                value={reg.code}
                                checked={active}
                                onChange={() => setDestinationRegion(reg.code)}
                                className="sr-only"
                              />
                              <span className="text-xs font-semibold">
                                {reg.label}
                              </span>
                              <span
                                className={cn(
                                  "font-measurement text-[10px]",
                                  active ? "text-paper/85" : "text-ink-muted"
                                )}
                              >
                                {adj === 0 ? "Base rate" : `+${formatUsd(adj)}/bale`}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>

                    <div className="grid gap-4 sm:grid-cols-2">
                      {/* Single Full Name Input (Modern Web Guidance autofill-address-form) */}
                      <div className="space-y-1">
                        <label
                          htmlFor={FIELD_META.buyerName.id}
                          className="block text-xs font-semibold text-ink"
                        >
                          Full name{" "}
                          <span aria-hidden="true" className="text-stamp">
                            *
                          </span>
                        </label>
                        <Input
                          id={FIELD_META.buyerName.id}
                          name="buyerName"
                          type="text"
                          autoComplete="name"
                          required
                          enterKeyHint="next"
                          placeholder="Alex Mercer"
                          value={values.buyerName}
                          onChange={(e) =>
                            handleFieldChange("buyerName", e.target.value)
                          }
                          onBlur={() => handleFieldBlur("buyerName")}
                          aria-invalid={
                            Boolean(fieldErrors.buyerName) ? "true" : "false"
                          }
                          aria-describedby={
                            fieldErrors.buyerName
                              ? "checkout-name-error"
                              : undefined
                          }
                          className="bg-paper-ledger"
                        />
                        {fieldErrors.buyerName ? (
                          <p
                            id="checkout-name-error"
                            className="text-xs text-stamp"
                          >
                            {fieldErrors.buyerName}
                          </p>
                        ) : null}
                      </div>

                      {/* Shop / Business Name */}
                      <div className="space-y-1">
                        <label
                          htmlFor="checkout-company"
                          className="block text-xs font-semibold text-ink"
                        >
                          Shop or business name{" "}
                          <span className="font-normal text-ink-muted">
                            (Optional)
                          </span>
                        </label>
                        <Input
                          id="checkout-company"
                          name="companyName"
                          type="text"
                          autoComplete="organization"
                          enterKeyHint="next"
                          placeholder="Mercer Street Vintage LLC"
                          value={values.companyName}
                          onChange={(e) =>
                            handleFieldChange("companyName", e.target.value)
                          }
                          className="bg-paper-ledger"
                        />
                      </div>
                    </div>

                    {/* Street Address Line 1 */}
                    <div className="space-y-1">
                      <label
                        htmlFor={FIELD_META.addressLine1.id}
                        className="block text-xs font-semibold text-ink"
                      >
                        Street address{" "}
                        <span aria-hidden="true" className="text-stamp">
                          *
                        </span>
                      </label>
                      <Input
                        id={FIELD_META.addressLine1.id}
                        name="addressLine1"
                        type="text"
                        autoComplete="address-line1"
                        required
                        enterKeyHint="next"
                        placeholder="248 Wythe Ave"
                        value={values.addressLine1}
                        onChange={(e) =>
                          handleFieldChange("addressLine1", e.target.value)
                        }
                        onBlur={() => handleFieldBlur("addressLine1")}
                        aria-invalid={
                          Boolean(fieldErrors.addressLine1) ? "true" : "false"
                        }
                        aria-describedby={
                          fieldErrors.addressLine1
                            ? "checkout-address-1-error"
                            : undefined
                        }
                        className="bg-paper-ledger"
                      />
                      {fieldErrors.addressLine1 ? (
                        <p
                          id="checkout-address-1-error"
                          className="text-xs text-stamp"
                        >
                          {fieldErrors.addressLine1}
                        </p>
                      ) : null}
                    </div>

                    {/* Address Line 2 */}
                    <div className="space-y-1">
                      <label
                        htmlFor="checkout-address-2"
                        className="block text-xs font-semibold text-ink"
                      >
                        Apartment, suite, warehouse dock{" "}
                        <span className="font-normal text-ink-muted">
                          (Optional)
                        </span>
                      </label>
                      <Input
                        id="checkout-address-2"
                        name="addressLine2"
                        type="text"
                        autoComplete="address-line2"
                        enterKeyHint="next"
                        placeholder="Unit 2B / Rear Loading Dock"
                        value={values.addressLine2}
                        onChange={(e) =>
                          handleFieldChange("addressLine2", e.target.value)
                        }
                        className="bg-paper-ledger"
                      />
                    </div>

                    {/* City / State / Postal */}
                    <div className="grid gap-4 sm:grid-cols-3">
                      <div className="space-y-1">
                        <label
                          htmlFor={FIELD_META.city.id}
                          className="block text-xs font-semibold text-ink"
                        >
                          City{" "}
                          <span aria-hidden="true" className="text-stamp">
                            *
                          </span>
                        </label>
                        <Input
                          id={FIELD_META.city.id}
                          name="city"
                          type="text"
                          autoComplete="address-level2"
                          required
                          enterKeyHint="next"
                          placeholder="Brooklyn"
                          value={values.city}
                          onChange={(e) =>
                            handleFieldChange("city", e.target.value)
                          }
                          onBlur={() => handleFieldBlur("city")}
                          aria-invalid={
                            Boolean(fieldErrors.city) ? "true" : "false"
                          }
                          aria-describedby={
                            fieldErrors.city ? "checkout-city-error" : undefined
                          }
                          className="bg-paper-ledger"
                        />
                        {fieldErrors.city ? (
                          <p
                            id="checkout-city-error"
                            className="text-xs text-stamp"
                          >
                            {fieldErrors.city}
                          </p>
                        ) : null}
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="checkout-state"
                          className="block text-xs font-semibold text-ink"
                        >
                          State / County{" "}
                          <span className="font-normal text-ink-muted">
                            (Optional)
                          </span>
                        </label>
                        <Input
                          id="checkout-state"
                          name="stateRegion"
                          type="text"
                          autoComplete="address-level1"
                          enterKeyHint="next"
                          placeholder="NY"
                          value={values.stateRegion}
                          onChange={(e) =>
                            handleFieldChange("stateRegion", e.target.value)
                          }
                          className="bg-paper-ledger"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={FIELD_META.postalCode.id}
                          className="block text-xs font-semibold text-ink"
                        >
                          Postal / ZIP code{" "}
                          <span aria-hidden="true" className="text-stamp">
                            *
                          </span>
                        </label>
                        <Input
                          id={FIELD_META.postalCode.id}
                          name="postalCode"
                          type="text"
                          autoComplete="postal-code"
                          required
                          enterKeyHint="next"
                          placeholder="11249"
                          value={values.postalCode}
                          onChange={(e) =>
                            handleFieldChange("postalCode", e.target.value)
                          }
                          onBlur={() => handleFieldBlur("postalCode")}
                          aria-invalid={
                            Boolean(fieldErrors.postalCode) ? "true" : "false"
                          }
                          aria-describedby={
                            fieldErrors.postalCode
                              ? "checkout-postal-error"
                              : undefined
                          }
                          className="bg-paper-ledger font-measurement"
                        />
                        {fieldErrors.postalCode ? (
                          <p
                            id="checkout-postal-error"
                            className="text-xs text-stamp"
                          >
                            {fieldErrors.postalCode}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    {/* Packing Notes */}
                    <div className="space-y-1">
                      <label
                        htmlFor="checkout-notes"
                        className="block text-xs font-semibold text-ink"
                      >
                        Sorting or sizing ratio notes{" "}
                        <span className="font-normal text-ink-muted">
                          (Optional)
                        </span>
                      </label>
                      <Textarea
                        id="checkout-notes"
                        name="notes"
                        rows={2}
                        placeholder="e.g., Lean heavier on L/XL boxy fits, prefer washed black & forest tones"
                        value={values.notes}
                        onChange={(e) =>
                          handleFieldChange("notes", e.target.value)
                        }
                        className="min-h-20 bg-paper-ledger"
                      />
                    </div>
                  </section>

                  {/* SECTION 3: Shipping Method (Shopify radio list) */}
                  <section aria-labelledby="checkout-shipping-heading" className="space-y-3">
                    <div className="border-b border-rule pb-2.5">
                      <h2
                        id="checkout-shipping-heading"
                        className="font-serif text-2xl font-medium text-ink"
                      >
                        DDP shipping method
                      </h2>
                    </div>

                    <div className="divide-y divide-rule overflow-hidden rounded-[2px] border border-rule bg-paper-ledger">
                      <label
                        htmlFor="checkout-ship-sea"
                        className={cn(
                          "flex cursor-pointer items-start gap-3.5 p-4 transition-colors",
                          shippingMethod === "sea_truck_ddp"
                            ? "bg-forest-soft/55"
                            : "hover:bg-paper"
                        )}
                      >
                        <input
                          id="checkout-ship-sea"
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
                              <Ship
                                className="size-4 text-forest"
                                aria-hidden="true"
                              />
                              <span>Sea-Truck DDP</span>
                              <span className="rounded-[2px] border border-forest/40 bg-forest-soft px-1.5 py-0.5 font-measurement text-[10px] font-semibold text-forest">
                                Save {formatUsd(calc.airSavingsWithSeaUsd)}
                              </span>
                            </span>
                            <span className="font-measurement text-sm font-semibold text-ink">
                              {formatUsd(seaCalc.subtotalUsd)}
                            </span>
                          </div>
                          <p className="mt-1 font-measurement text-xs text-ink-muted">
                            20–35 calendar days · Duties &amp; customs paid · ≈{" "}
                            {formatUsd(seaCalc.landedPerPieceAvgUsd, 2)}/pc
                          </p>
                        </div>
                      </label>

                      <label
                        htmlFor="checkout-ship-air"
                        className={cn(
                          "flex cursor-pointer items-start gap-3.5 p-4 transition-colors",
                          shippingMethod === "air_ddp"
                            ? "bg-forest-soft/55"
                            : "hover:bg-paper"
                        )}
                      >
                        <input
                          id="checkout-ship-air"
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
                              <Plane
                                className="size-4 text-forest"
                                aria-hidden="true"
                              />
                              <span>Air DDP Express</span>
                            </span>
                            <span className="font-measurement text-sm font-semibold text-ink">
                              {formatUsd(airCalc.subtotalUsd)}
                            </span>
                          </div>
                          <p className="mt-1 font-measurement text-xs text-ink-muted">
                            8–12 business days · Fast restock · Duties paid · ≈{" "}
                            {formatUsd(airCalc.landedPerPieceAvgUsd, 2)}/pc
                          </p>
                        </div>
                      </label>
                    </div>
                  </section>

                  {/* SECTION 4: Payment (Shopify-Style Oceanpayment Panel) */}
                  <section aria-labelledby="checkout-payment-heading" className="space-y-3">
                    <div className="border-b border-rule pb-2.5">
                      <h2
                        id="checkout-payment-heading"
                        className="font-serif text-2xl font-medium text-ink"
                      >
                        Payment
                      </h2>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        All transactions are secure and encrypted. Card details
                        are processed by Oceanpayment and never touch our
                        servers.
                      </p>
                    </div>

                    <div className="overflow-hidden rounded-[2px] border border-rule bg-paper-ledger">
                      {/* Primary Option: Oceanpayment Cards & Wallets */}
                      <div
                        className={cn(
                          "border-b border-rule",
                          paymentChoice === "card" && "bg-forest-soft/35"
                        )}
                      >
                        <label
                          htmlFor="payment-oceanpayment-card"
                          className="flex cursor-pointer flex-wrap items-center justify-between gap-3 p-4"
                        >
                          <span className="inline-flex items-center gap-2.5 text-sm font-medium text-ink">
                            <input
                              id="payment-oceanpayment-card"
                              type="radio"
                              name="paymentMethod"
                              value="card"
                              checked={paymentChoice === "card"}
                              onChange={() => setPaymentChoice("card")}
                              className="size-4 accent-forest"
                            />
                            <CreditCard
                              className="size-4 text-forest"
                              aria-hidden="true"
                            />
                            <span>Credit / Debit Card · Oceanpayment</span>
                          </span>
                          <PaymentBadges size="sm" />
                        </label>

                        {paymentChoice === "card" ? (
                          <div className="border-t border-rule bg-paper px-5 py-5">
                            <div className="mx-auto max-w-md space-y-3 text-center">
                              <div className="mx-auto flex h-12 w-16 items-center justify-center rounded-[2px] border border-rule-strong/30 bg-paper-ledger text-forest">
                                <Lock className="size-5" aria-hidden="true" />
                              </div>

                              <div className="flex flex-wrap items-center justify-center gap-2">
                                <Badge variant="forest">
                                  Oceanpayment PCI-DSS Level 1
                                </Badge>
                                <Badge variant="default">
                                  {gatewayStatus.oceanpaymentReady &&
                                  gatewayStatus.mode === "oceanpayment"
                                    ? gatewayStatus.oceanpaymentEnv ===
                                      "production"
                                      ? "Live Terminal Ready"
                                      : "Sandbox Terminal Active"
                                    : "Gateway Staging · Reservation Mode"}
                                </Badge>
                              </div>

                              <p className="text-xs leading-relaxed text-ink-muted">
                                {gatewayStatus.oceanpaymentReady &&
                                gatewayStatus.mode === "oceanpayment"
                                  ? "After clicking Complete order, you will be redirected to Oceanpayment's encrypted hosted payment page to authorize your card or digital wallet."
                                  : "Oceanpayment hosted checkout is pre-wired via environment variables. Clicking Complete order reserves your bale lot in our Guangzhou ledger without charging a live card today."}
                              </p>

                              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-1 font-measurement text-[11px] text-ink-muted">
                                <span className="inline-flex items-center gap-1">
                                  <Check
                                    className="size-3 text-forest"
                                    aria-hidden="true"
                                  />
                                  3-D Secure 2.0
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <Check
                                    className="size-3 text-forest"
                                    aria-hidden="true"
                                  />
                                  Zero card storage
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <Check
                                    className="size-3 text-forest"
                                    aria-hidden="true"
                                  />
                                  Video sign-off included
                                </span>
                              </div>
                            </div>
                          </div>
                        ) : null}
                      </div>

                      {/* Secondary Option: 200 kg+ Wholesale Bank Wire Info */}
                      <div
                        className={cn(
                          paymentChoice === "wire" && "bg-forest-soft/35"
                        )}
                      >
                        <label
                          htmlFor="payment-bulk-wire"
                          className="flex cursor-pointer flex-wrap items-center justify-between gap-2 p-4"
                        >
                          <span className="inline-flex items-center gap-2.5 text-sm font-medium text-ink">
                            <input
                              id="payment-bulk-wire"
                              type="radio"
                              name="paymentMethod"
                              value="wire"
                              checked={paymentChoice === "wire"}
                              onChange={() => setPaymentChoice("wire")}
                              className="size-4 accent-forest"
                            />
                            <Building2
                              className="size-4 text-ink-muted"
                              aria-hidden="true"
                            />
                            <span>Commercial Bank Wire / T/T (200 kg+ Bulk)</span>
                          </span>
                          <span className="font-measurement text-[11px] text-ink-muted">
                            Proforma invoice
                          </span>
                        </label>

                        {paymentChoice === "wire" ? (
                          <div className="border-t border-rule bg-paper px-5 py-4 text-xs leading-relaxed text-ink-muted">
                            <p>
                              Orders of <strong className="text-ink">200 kg or more</strong>{" "}
                              can settle by USD/EUR/GBP commercial bank wire
                              with custom pallet rates and up to $350 trial bale
                              credit.
                            </p>
                            <div className="mt-3 flex flex-wrap items-center gap-3">
                              <Link
                                href="/bulk"
                                className="inline-flex min-h-9 items-center gap-1.5 rounded-[2px] border border-forest bg-forest px-3.5 py-1.5 font-medium text-paper hover:bg-forest-hover"
                              >
                                <Ticket className="size-3.5" aria-hidden="true" />
                                <span>Request 200 kg+ wire quote</span>
                              </Link>
                              <button
                                type="button"
                                onClick={() => setPaymentChoice("card")}
                                className="font-medium text-ink underline underline-offset-4 hover:text-forest cursor-pointer"
                              >
                                Switch back to Oceanpayment card checkout
                              </button>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </section>

                  {/* SECTION 5: Billing Address (Shopify signature toggle) */}
                  <section aria-labelledby="checkout-billing-heading" className="space-y-3">
                    <div className="border-b border-rule pb-2.5">
                      <h2
                        id="checkout-billing-heading"
                        className="font-serif text-2xl font-medium text-ink"
                      >
                        Billing address
                      </h2>
                    </div>

                    <div className="divide-y divide-rule overflow-hidden rounded-[2px] border border-rule bg-paper-ledger">
                      <label
                        htmlFor="billing-same"
                        className={cn(
                          "flex cursor-pointer items-center gap-3 p-4 text-sm",
                          values.billingSameAsShipping && "bg-forest-soft/35"
                        )}
                      >
                        <input
                          id="billing-same"
                          type="radio"
                          name="billingAddressMode"
                          checked={values.billingSameAsShipping}
                          onChange={() =>
                            handleFieldChange("billingSameAsShipping", true)
                          }
                          className="size-4 accent-forest"
                        />
                        <span className="font-medium text-ink">
                          Same as shipping address
                        </span>
                      </label>

                      <div>
                        <label
                          htmlFor="billing-different"
                          className={cn(
                            "flex cursor-pointer items-center gap-3 p-4 text-sm",
                            !values.billingSameAsShipping && "bg-forest-soft/35"
                          )}
                        >
                          <input
                            id="billing-different"
                            type="radio"
                            name="billingAddressMode"
                            checked={!values.billingSameAsShipping}
                            onChange={() =>
                              handleFieldChange("billingSameAsShipping", false)
                            }
                            className="size-4 accent-forest"
                          />
                          <span className="font-medium text-ink">
                            Use a different billing address
                          </span>
                        </label>

                        {!values.billingSameAsShipping ? (
                          <div className="space-y-3 border-t border-rule bg-paper p-4">
                            <div className="space-y-1">
                              <label
                                htmlFor="checkout-billing-name"
                                className="block text-xs font-semibold text-ink"
                              >
                                Billing contact or company name
                              </label>
                              <Input
                                id="checkout-billing-name"
                                type="text"
                                autoComplete="billing name"
                                placeholder="Mercer Street Vintage LLC"
                                value={values.billingName}
                                onChange={(e) =>
                                  handleFieldChange(
                                    "billingName",
                                    e.target.value
                                  )
                                }
                                className="bg-paper-ledger"
                              />
                            </div>
                            <div className="space-y-1">
                              <label
                                htmlFor="checkout-billing-address"
                                className="block text-xs font-semibold text-ink"
                              >
                                Full billing address
                              </label>
                              <Textarea
                                id="checkout-billing-address"
                                autoComplete="billing street-address"
                                rows={2}
                                placeholder="Street, City, Postal Code, Country"
                                value={values.billingAddress}
                                onChange={(e) =>
                                  handleFieldChange(
                                    "billingAddress",
                                    e.target.value
                                  )
                                }
                                className="min-h-20 bg-paper-ledger"
                              />
                            </div>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </section>

                  {/* Submit Action Bar */}
                  <div className="space-y-3 pt-2">
                    <Button
                      type="submit"
                      size="lg"
                      disabled={
                        preview ||
                        submitting ||
                        isOutOfStock ||
                        isPaused ||
                        paymentChoice === "wire"
                      }
                      className="min-h-13 w-full text-base font-medium"
                    >
                      {preview
                        ? "Preview only — checkout disabled"
                        : isPaused
                          ? "Bale currently paused"
                          : isOutOfStock
                            ? "Sold out — restocking"
                            : paymentChoice === "wire"
                              ? "Select Oceanpayment Card above or use /bulk for wire"
                              : submitting
                                ? "Reserving lot & preparing terminal..."
                                : priceUpdatedNotice
                                  ? `Confirm updated total · ${formatUsd(calc.subtotalUsd)} USD`
                                  : `Complete order · ${formatUsd(calc.subtotalUsd)} USD`}
                    </Button>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                      <span className="inline-flex items-center gap-1.5">
                        <ShieldCheck
                          className="size-3.5 text-forest"
                          aria-hidden="true"
                        />
                        <span>
                          Pre-shipment bench video approval required before
                          dispatch
                        </span>
                      </span>
                      <Link
                        href="/guide"
                        className="underline underline-offset-4 hover:text-forest"
                      >
                        DDP &amp; grading terms
                      </Link>
                    </div>
                  </div>
                </fieldset>
              </form>
            )}

            {/* Minimalist Shopify-style Checkout Footer */}
            <footer className="mt-12 border-t border-rule pt-5">
              <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-ink-muted">
                <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                  <Link href="/guide" className="hover:text-forest">
                    Sizing &amp; DDP Guide
                  </Link>
                  <Link href="/bulk" className="hover:text-forest">
                    200 kg+ Wholesale
                  </Link>
                  <Link
                    href="/approve/demo-lot-260408"
                    className="hover:text-forest"
                  >
                    Sample Inspection Video
                  </Link>
                </div>
                <span className="font-measurement text-[11px]">
                  © {new Date().getFullYear()} realismthriftglobal.com
                </span>
              </div>
            </footer>
          </div>

          {/* Right Column: Desktop Sticky Order Summary (Shopify-style warm ledger panel) */}
          <aside
            aria-label="Order summary"
            className="hidden bg-paper-raised/85 px-8 py-10 lg:col-span-5 lg:block"
          >
            <div className="sticky top-8">{summaryPanel}</div>
          </aside>
        </div>
      </main>
    </div>
  );
}

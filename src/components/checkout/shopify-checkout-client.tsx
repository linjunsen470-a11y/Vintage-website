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
  Ticket,
  Truck,
  Video,
} from "lucide-react";
import type {
  CheckoutConflictBody,
  CheckoutRequestBody,
  CheckoutResponseBody,
} from "@/lib/api-types";
import {
  DELIVERY_COUNTRIES,
  type DeliveryCountryOption,
  buildWhatsAppUrl,
  calculateDdpPricing,
  formatUsd,
  getTierLabel,
  type BaleProduct,
  type DestinationRegion,
  type ShippingMethod,
} from "@/lib/catalog";
import {
  calculateMarketQuote,
  formatCurrencyMinor,
  getMarketByCountry,
  shippingMethodToSpeed,
} from "@/lib/market-pricing";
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
  initialCountryCode?: string;
  initialPostalCode?: string;
  gatewayStatus: CheckoutGatewayStatus;
  returnedFromGateway?: boolean;
  returnedOrderNumber?: string;
}

const DEFAULT_COUNTRY_BY_REGION: Record<DestinationRegion, string> = {
  US: "US",
  UK: "GB",
  EU: "DE",
};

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
}

type RequiredFieldKey =
  | "buyerEmail"
  | "buyerWhatsapp"
  | "buyerName"
  | "addressLine1"
  | "city"
  | "postalCode";

type FieldErrors = Partial<Record<RequiredFieldKey, string>>;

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
};

const FIELD_META: Record<RequiredFieldKey, { id: string; label: string }> = {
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
        return "Enter your full name for delivery and invoice records.";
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

function getCountryOption(code: string): DeliveryCountryOption {
  return (
    DELIVERY_COUNTRIES.find((c) => c.code === code) ?? DELIVERY_COUNTRIES[0]
  );
}

function composeShippingAddress(
  values: CheckoutFormValues,
  country: DeliveryCountryOption
): string {
  const parts = [
    values.addressLine1.trim(),
    values.addressLine2.trim(),
    [values.city.trim(), values.stateRegion.trim(), values.postalCode.trim()]
      .filter(Boolean)
      .join(", "),
    country.name,
  ].filter(Boolean);
  return parts.join(", ");
}

export function ShopifyCheckoutClient({
  products,
  initialSlug,
  initialQuantity = 1,
  initialShipping = "sea_truck_ddp",
  initialRegion = "US",
  initialCountryCode,
  initialPostalCode,
  gatewayStatus,
  returnedFromGateway = false,
  returnedOrderNumber,
}: ShopifyCheckoutClientProps) {
  const preview = process.env.NEXT_PUBLIC_READ_ONLY_PREVIEW === "true";

  const hasExplicitQuerySlug = initialSlug !== undefined;
  const defaultProduct = React.useMemo(() => {
    if (initialSlug !== undefined) {
      return products.find((p) => p.slug === initialSlug);
    }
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
  const [countryCodeOverride, setCountryCodeOverride] = React.useState<
    string | null
  >(
    initialCountryCode &&
      DELIVERY_COUNTRIES.some((c) => c.code === initialCountryCode)
      ? initialCountryCode
      : null
  );

  const selectedSlug =
    selectedSlugOverride ?? validDraft?.slug ?? defaultProduct?.slug ?? "";
  const quantity =
    quantityOverride ??
    validDraft?.quantity ??
    Math.max(1, Math.min(10, initialQuantity));
  const shippingMethod: ShippingMethod =
    shippingOverride ?? validDraft?.shippingMethod ?? initialShipping;

  const baseRegion: DestinationRegion =
    validDraft?.destinationRegion ?? initialRegion;
  const activeCountryCode =
    countryCodeOverride ??
    validDraft?.countryCode ??
    DEFAULT_COUNTRY_BY_REGION[baseRegion];
  const activeCountry = getCountryOption(activeCountryCode);
  const activeMarket = getMarketByCountry(activeCountry.code);
  const destinationRegion: DestinationRegion = activeCountry.region;

  const [productOverrides, setProductOverrides] = React.useState<
    Record<string, BaleProduct>
  >({});
  const [paymentChoice, setPaymentChoice] = React.useState<"card" | "wire">(
    "card"
  );

  const [values, setValues] = React.useState<CheckoutFormValues>(() => ({
    ...INITIAL_FORM,
    postalCode: initialPostalCode ?? "",
  }));

  // Persist user-driven selection so refreshing /checkout keeps the chosen bale & lane
  React.useEffect(() => {
    if (
      !selectedSlug ||
      (!hasExplicitQuerySlug &&
        selectedSlugOverride === null &&
        quantityOverride === null &&
        shippingOverride === null &&
        countryCodeOverride === null)
    ) {
      return;
    }
    saveCheckoutDraft({
      slug: selectedSlug,
      quantity,
      shippingMethod,
      destinationRegion,
      countryCode: activeCountry.code,
      postalCode: values.postalCode.trim() || undefined,
    });
  }, [
    hasExplicitQuerySlug,
    selectedSlug,
    quantity,
    shippingMethod,
    destinationRegion,
    activeCountry.code,
    values.postalCode,
    selectedSlugOverride,
    quantityOverride,
    shippingOverride,
    countryCodeOverride,
  ]);

  const liveProduct = React.useMemo(() => {
    if (selectedSlug && productOverrides[selectedSlug]) {
      return productOverrides[selectedSlug];
    }
    return products.find((p) => p.slug === selectedSlug) ?? defaultProduct;
  }, [selectedSlug, productOverrides, products, defaultProduct]);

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
    countryName: string;
    shippingAddress: string;
    buyerName: string;
    buyerEmail: string;
    buyerWhatsapp: string;
    totalUsd: number;
    totalWeightKg: number;
  } | null>(null);

  const [creditCode, setCreditCode] = React.useState("");
  const [creditMessage, setCreditMessage] = React.useState<string | null>(null);

  const errorSummaryRef = React.useRef<HTMLDivElement>(null);
  const confirmationRef = React.useRef<HTMLDivElement>(null);

  if (!liveProduct) {
    return (
      <div className="flex min-h-dvh flex-col bg-paper text-ink">
        <header className="border-b border-rule bg-paper-ledger">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
            <Link
              href="/"
              className="wordmark focus-visible:outline-2 focus-visible:outline-forest"
            >
              <Image
                src="/realism/mark.webp"
                width={36}
                height={36}
                alt=""
                priority
              />
              <span>
                RealismThrift
                <small>GLOBAL RETAIL · CHECKOUT</small>
              </span>
            </Link>
            <Link
              href="/bales"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-[2px] border border-rule bg-paper px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-ink hover:text-forest"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              <span>Return to shop</span>
            </Link>
          </div>
        </header>

        <main
          id="main-content"
          className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-4 py-16 text-center"
        >
          <h1 className="font-serif text-3xl font-medium text-ink">
            {hasExplicitQuerySlug
              ? "This bale is unavailable"
              : "No bales available for checkout"}
          </h1>
          <p className="mt-3 max-w-md text-sm text-ink-muted">
            Return to the catalog to inspect current Guangzhou floor stock and
            select an available vintage bale.
          </p>
          <Link
            href="/bales"
            className="mt-6 inline-flex min-h-11 items-center justify-center rounded-[2px] border border-forest bg-forest px-5 py-2.5 text-sm font-medium text-paper hover:bg-forest-hover"
          >
            Browse bale catalog
          </Link>
        </main>
      </div>
    );
  }

  const maxOrderableQuantity = Math.min(10, Math.max(1, liveProduct.stockCount));
  const effectiveQuantity = Math.min(quantity, maxOrderableQuantity);
  const isOutOfStock = liveProduct.stockCount <= 0;
  const isPaused = liveProduct.active === false;
  const checkoutUnavailable =
    preview ||
    gatewayStatus.mode === "unconfigured" ||
    gatewayStatus.configMismatch;

  const calc = calculateDdpPricing(
    liveProduct,
    shippingMethod,
    destinationRegion,
    effectiveQuantity
  );
  const selectedSpeed = shippingMethodToSpeed(shippingMethod);
  const marketQuote = calculateMarketQuote({
    countryCode: activeCountry.code,
    postalCode: values.postalCode,
    speed: selectedSpeed,
    items: [
      {
        weightKg: liveProduct.weightKg,
        baseProductPriceUsdCents: Math.round(liveProduct.exFactoryUsd * 100),
        quantity: effectiveQuantity,
        pieceCountMin: liveProduct.pieceCountMin,
        pieceCountMax: liveProduct.pieceCountMax,
      },
    ],
  });
  const expressSavingsMinor = Math.max(
    0,
    marketQuote.shippingExpressMinor - marketQuote.shippingStandardMinor
  );

  const gatewayBadgeLabel = gatewayStatus.configMismatch
    ? "Gateway Config Mismatch (Blocked)"
    : gatewayStatus.mode === "oceanpayment" && gatewayStatus.oceanpaymentReady
      ? gatewayStatus.oceanpaymentEnv === "production"
        ? "Oceanpayment Live Hosted Terminal"
        : "Oceanpayment Sandbox Terminal"
      : gatewayStatus.mode === "mock"
        ? "Demo Reservation Mode (No Card Charged)"
        : "Preview / Inquiry-Only Mode";

  const paymentBadgesCaption =
    gatewayStatus.mode === "oceanpayment" && gatewayStatus.oceanpaymentReady
      ? gatewayStatus.oceanpaymentEnv === "production"
        ? "Hosted checkout routed via Oceanpayment"
        : "Oceanpayment sandbox mode · Test cards only"
      : "Planned card & wallet methods via Oceanpayment (demo preview — live payment disabled)";

  const handleFieldChange = (
    field: keyof CheckoutFormValues,
    nextValue: string
  ) => {
    setValues((prev) => ({ ...prev, [field]: nextValue }));
    if (field in FIELD_META && fieldErrors[field as RequiredFieldKey]) {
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
    if (submitting || checkoutUnavailable || isOutOfStock || isPaused) return;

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

    const shippingAddress = composeShippingAddress(values, activeCountry);
    const composedNotes = [
      values.notes.trim(),
      creditCode.trim() ? `Ref/Credit code: ${creditCode.trim()}` : "",
    ]
      .filter(Boolean)
      .join(" | ");

    const payload: CheckoutRequestBody = {
      productSlug: liveProduct.slug,
      quantity: effectiveQuantity,
      shippingMethod,
      destinationRegion,
      destinationCountry: activeCountry.code,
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
        countryName: activeCountry.name,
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
    `Hi RealismThrift Global, I am at checkout for ${effectiveQuantity}x ${liveProduct.title} (${liveProduct.skuCode}, ${calc.totalWeightKg} kg, ${selectedSpeed === "express" ? "Express Delivery" : "Standard Delivery"} to ${activeCountry.name}).`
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
              {formatCurrencyMinor(
                marketQuote.productSubtotalMinor,
                marketQuote.currency
              )}
            </p>
            <p className="font-measurement text-[11px] text-ink-muted">
              {marketQuote.pricesIncludeTax ? "VAT incl." : "Pre-tax"}
            </p>
          </div>
        </div>

        {/* Inline Quantity Stepper & SKU Switcher */}
        {!confirmation ? (
          <div className="grid gap-3 border-t border-rule pt-4 sm:grid-cols-12">
            <div className="sm:col-span-8">
              <label
                htmlFor="checkout-sku-select"
                className="block text-[11px] font-medium text-ink-muted"
              >
                Selected vintage bale
              </label>
              <select
                id="checkout-sku-select"
                value={liveProduct.slug}
                onChange={(e) => {
                  setSelectedSlugOverride(e.target.value);
                  setQuantityOverride(1);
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
                  onClick={() =>
                    setQuantityOverride(Math.max(1, effectiveQuantity - 1))
                  }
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
                    setQuantityOverride(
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

      {/* Shopify-style Trial Reference Box */}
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
            Product ({effectiveQuantity} × {liveProduct.weightKg} kg
            {marketQuote.pricesIncludeTax ? " · VAT incl." : " · pre-tax"})
          </dt>
          <dd className="font-measurement font-medium text-ink">
            {formatCurrencyMinor(
              marketQuote.productSubtotalMinor,
              marketQuote.currency
            )}
          </dd>
        </div>

        <div className="flex items-center justify-between gap-3">
          <dt className="text-ink-muted">
            {selectedSpeed === "express"
              ? "Express Delivery (8–12 business days)"
              : "Standard Delivery (20–35 days)"}
          </dt>
          <dd className="font-measurement font-medium text-ink">
            {formatCurrencyMinor(
              marketQuote.selectedShippingMinor,
              marketQuote.currency
            )}
          </dd>
        </div>

        {marketQuote.remoteSurchargeMinor > 0 ? (
          <div className="flex items-center justify-between gap-3">
            <dt className="text-xs text-ink-muted">
              Includes extended delivery area ({marketQuote.postal.normalizedPostalCode})
            </dt>
            <dd className="font-measurement text-xs font-medium text-ink">
              {formatCurrencyMinor(
                marketQuote.remoteSurchargeMinor,
                marketQuote.currency
              )}
            </dd>
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-3">
          <dt className="text-ink-muted">{marketQuote.taxLabel}</dt>
          <dd className="font-measurement text-xs font-medium text-ink">
            {marketQuote.pricesIncludeTax
              ? formatCurrencyMinor(
                  marketQuote.taxAmountMinor,
                  marketQuote.currency
                )
              : marketQuote.postal.valid
                ? formatCurrencyMinor(
                    marketQuote.taxAmountMinor,
                    marketQuote.currency
                  )
                : "Enter ZIP"}
          </dd>
        </div>

        <div className="flex items-baseline justify-between gap-3 border-t border-rule-strong pt-4">
          <dt className="font-serif text-lg font-medium text-ink">
            Estimated total
          </dt>
          <dd className="text-right">
            <span className="mr-1.5 font-measurement text-xs text-ink-muted">
              {marketQuote.currency}
            </span>
            <span className="font-measurement text-2xl font-semibold text-ink">
              {formatCurrencyMinor(
                marketQuote.grandTotalMinor,
                marketQuote.currency
              )}
            </span>
          </dd>
        </div>
      </dl>

      {/* Per-piece Landed Economics */}
      <div className="rounded-[2px] border border-forest/30 bg-forest-soft/70 px-3.5 py-3">
        <div className="flex items-center justify-between gap-2 font-measurement text-xs">
          <span className="font-medium text-forest">
            Estimated cost per piece
          </span>
          <span className="font-semibold text-ink">
            ≈{" "}
            {formatCurrencyMinor(
              marketQuote.perPieceAvgMinor,
              marketQuote.currency,
              2
            )}{" "}
            / pc
          </span>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-ink-muted">
          Across {calc.estimatedPiecesMin}–{calc.estimatedPiecesMax}{" "}
          flat-measured US/EU pieces delivered to {activeCountry.name}.
          {marketQuote.currency !== "USD"
            ? ` Current preview reservation records ${formatUsd(calc.subtotalUsd)} USD until multi-currency Railway settlement is switched live.`
            : ""}
        </p>
      </div>

      {/* 200 kg+ Bulk Banner */}
      {calc.totalWeightKg >= 200 ? (
        <div className="rounded-[2px] border border-forest bg-paper-ledger p-3.5 text-xs text-ink">
          <p className="font-semibold text-forest">
            Your order reaches {calc.totalWeightKg} kg — wholesale volume
          </p>
          <p className="mt-1 text-ink-muted">
            Qualifies for custom pallet/container pricing and trial credit
            verification on{" "}
            <Link
              href="/bulk"
              className="font-medium text-forest underline underline-offset-2"
            >
              200 kg+ Wholesale
            </Link>
            .
          </p>
        </div>
      ) : null}

      {/* Video Guarantee & Payment Badges */}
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

        <PaymentBadges
          size="sm"
          showOceanpaymentNote
          caption={paymentBadgesCaption}
        />
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      {/* Distraction-Free Checkout Header Harmonized with RealismThrift Global Retail */}
      <header className="border-b border-rule bg-paper-ledger">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="wordmark focus-visible:outline-2 focus-visible:outline-forest"
          >
            <Image
              src="/realism/mark.webp"
              width={36}
              height={36}
              alt=""
              priority
            />
            <span>
              RealismThrift
              <small>GLOBAL RETAIL · CHECKOUT</small>
            </span>
          </Link>

          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-1.5 font-measurement text-xs text-forest sm:inline-flex">
              <Lock className="size-3.5" aria-hidden="true" />
              <span>Secure Checkout</span>
            </span>
            <Link
              href={`/bales/${liveProduct.slug}?region=${destinationRegion}&ship=${shippingMethod}`}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-[2px] border border-rule bg-paper px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-ink hover:text-forest"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              <span>Return to bale</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Mobile Collapsible Order Summary Bar (Native <details>/<summary>) */}
      <div className="border-b border-rule bg-paper-raised lg:hidden">
        <details className="checkout-summary-accordion mx-auto max-w-6xl">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 text-sm font-medium text-ink select-none sm:px-6">
            <span className="inline-flex items-center gap-2 text-forest">
              <ChevronDown
                className="checkout-summary-chevron size-4 transition-transform duration-200"
                aria-hidden="true"
              />
              <span>
                Order summary ({effectiveQuantity} bale
                {effectiveQuantity > 1 ? "s" : ""})
              </span>
            </span>
            <span className="font-measurement text-base font-semibold text-ink">
              {formatCurrencyMinor(
                marketQuote.grandTotalMinor,
                marketQuote.currency
              )}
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
                Shop
              </Link>
              <ChevronRight className="size-3.5" aria-hidden="true" />
              <span
                className={cn(
                  !confirmation ? "font-semibold text-ink" : "text-forest"
                )}
              >
                Delivery &amp; Tax
              </span>
              <ChevronRight className="size-3.5" aria-hidden="true" />
              <span
                className={cn(
                  !confirmation ? "font-semibold text-ink" : "text-forest"
                )}
              >
                Payment
              </span>
              <ChevronRight className="size-3.5" aria-hidden="true" />
              <span
                className={cn(
                  confirmation ? "font-semibold text-forest" : "text-ink-muted"
                )}
              >
                Video Review
              </span>
            </nav>

            {/* Safe Gateway Return Banner (non-secret backUrl from Oceanpayment) */}
            {returnedFromGateway && !confirmation ? (
              <div
                role="status"
                className="mb-6 rounded-[2px] border border-forest bg-forest-soft/75 p-4 text-sm text-ink"
              >
                <p className="font-semibold text-forest">
                  Payment return received
                  {returnedOrderNumber ? ` · Order ${returnedOrderNumber}` : ""}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                  Payment status is confirmed asynchronously via webhook. Your
                  private pre-shipment inspection video link is sent directly to
                  your WhatsApp and email once your bale is filmed on the floor
                  scale.
                </p>
              </div>
            ) : null}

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
                      Your vintage bale lot is reserved on our Guangzhou floor.
                      Next, our sorting team films your uncut rack pull and
                      floor-scale check and sends your private video review link
                      to WhatsApp and email.
                    </p>
                  </div>
                </div>

                {/* Oceanpayment Live Hosted Handoff (only active when Oceanpayment credentials & URL match) */}
                {confirmation.provider === "oceanpayment" &&
                confirmation.gatewayActionUrl &&
                confirmation.gatewayFormFields ? (
                  <div className="rounded-[2px] border border-forest bg-forest-soft/60 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-serif text-xl font-medium text-ink">
                        Complete payment on Oceanpayment
                      </h2>
                      <Badge variant="forest">
                        {gatewayStatus.oceanpaymentEnv === "production"
                          ? "Hosted Terminal"
                          : "Sandbox Terminal"}
                      </Badge>
                    </div>
                    <p className="mt-2 text-sm text-ink-muted">
                      Your order is awaiting payment authorization. Continue to
                      Oceanpayment’s hosted checkout page to authorize{" "}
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
                      <Button
                        type="submit"
                        size="lg"
                        className="w-full sm:w-auto"
                      >
                        <Lock className="size-4" aria-hidden="true" />
                        <span>
                          Continue to Oceanpayment (
                          {formatUsd(confirmation.amountUsd)})
                        </span>
                      </Button>
                    </form>
                  </div>
                ) : (
                  <div className="rounded-[2px] border border-rule bg-paper-ledger p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-serif text-xl font-medium text-ink">
                        Demo reservation confirmed (No live card charged)
                      </h2>
                      <Badge variant="default">
                        {confirmation.status.replaceAll("_", " ")}
                      </Badge>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                      Online payment is currently running in simulated/demo
                      reservation mode while Oceanpayment merchant onboarding is
                      staged. No card was charged; your reservation and private
                      video review portal are ready below.
                    </p>
                  </div>
                )}

                {/* Order Details Summary */}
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
                        Payment method
                      </dt>
                      <dd className="mt-1 text-ink">
                        <p>
                          {confirmation.provider === "oceanpayment"
                            ? "Oceanpayment Hosted Terminal"
                            : "Demo Reservation (Oceanpayment Pre-Wired)"}
                        </p>
                        <p className="font-measurement text-xs text-ink-muted">
                          {formatUsd(confirmation.amountUsd)} USD
                        </p>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-ink-muted">
                        Delivery address
                      </dt>
                      <dd className="mt-1 text-ink">
                        {submittedSnapshot.shippingAddress}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-ink-muted">
                        Delivery method
                      </dt>
                      <dd className="mt-1 text-ink">
                        {submittedSnapshot.shippingMethod === "air_ddp"
                          ? "Express Delivery (8–12 business days after dispatch)"
                          : "Standard Delivery (20–35 days after dispatch)"}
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
                    <span>Open pre-shipment video review portal</span>
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  </Link>
                  <a
                    href={buildWhatsAppUrl(
                      `Hi RealismThrift Global, I reserved order ${confirmation.orderNumber} (${submittedSnapshot.quantity}x ${submittedSnapshot.product.skuCode}, ${submittedSnapshot.totalWeightKg} kg to ${submittedSnapshot.countryName}). My WhatsApp is ${submittedSnapshot.buyerWhatsapp}.`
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
                    Continue shopping vintage bales
                  </Link>
                </div>
              </div>
            ) : (
              /* Main Shopify-Style Checkout Form */
              <form onSubmit={handleSubmit} noValidate className="space-y-8">
                {/* Honest Preview / Unconfigured / Config-Mismatch Notice */}
                {preview ? (
                  <div className="rounded-[2px] border border-rule-strong bg-paper-raised px-4 py-3 text-xs text-ink">
                    <strong className="font-semibold">
                      Read-only visual preview:
                    </strong>{" "}
                    Checkout layout and ZIP delivery/tax calculations are
                    interactive for review, while order submissions are
                    disabled. Please do not enter personal details.
                  </div>
                ) : gatewayStatus.configMismatch ? (
                  <div
                    role="alert"
                    className="rounded-[2px] border border-stamp bg-stamp-soft px-4 py-3 text-xs text-stamp"
                  >
                    <strong className="font-semibold">
                      Payment environment mismatch blocked:
                    </strong>{" "}
                    <code>OCEANPAYMENT_ENV={gatewayStatus.oceanpaymentEnv}</code>{" "}
                    conflicts with the configured{" "}
                    <code>OCEANPAYMENT_API_URL</code>. Checkout is paused until
                    the gateway environment matches.
                  </div>
                ) : gatewayStatus.mode === "unconfigured" ? (
                  <div className="rounded-[2px] border border-rule-strong bg-paper-raised px-4 py-3 text-xs text-ink">
                    <strong className="font-semibold">
                      Online payment staging:
                    </strong>{" "}
                    Oceanpayment credentials are not active in this environment
                    yet. Online submission is disabled; use the calculator to
                    check delivery and tax estimates or confirm via WhatsApp.
                  </div>
                ) : null}

                {/* Focusable Error Summary */}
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

                <fieldset
                  disabled={checkoutUnavailable || submitting}
                  className="space-y-8"
                >
                  {/* SECTION 1: Contact & Mandatory WhatsApp */}
                  <section
                    aria-labelledby="checkout-contact-heading"
                    className="space-y-4"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule pb-2.5">
                      <h1
                        id="checkout-contact-heading"
                        className="font-serif text-2xl font-medium text-ink"
                      >
                        Contact
                      </h1>
                      {!preview ? (
                        <a
                          href={whatsappHelpUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-forest underline underline-offset-4 hover:opacity-80"
                        >
                          <MessageCircle
                            className="size-3.5"
                            aria-hidden="true"
                          />
                          <span>Need sizing advice on WhatsApp?</span>
                        </a>
                      ) : null}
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
                          For commercial invoice &amp; private video link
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
                          Include country code (e.g. +1, +44, +33, +49)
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
                            Boolean(fieldErrors.buyerWhatsapp)
                              ? "true"
                              : "false"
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

                  {/* SECTION 2: Delivery Address (Explicit Country + Automatic Market/ZIP Pricing) */}
                  <section
                    aria-labelledby="checkout-delivery-heading"
                    className="space-y-4"
                  >
                    <div className="border-b border-rule pb-2.5">
                      <h2
                        id="checkout-delivery-heading"
                        className="font-serif text-2xl font-medium text-ink"
                      >
                        Delivery
                      </h2>
                    </div>

                    {/* Explicit Delivery Country Dropdown + Automatic Market Tax Mode */}
                    <div className="grid gap-4 sm:grid-cols-12">
                      <div className="space-y-1 sm:col-span-7">
                        <label
                          htmlFor="checkout-country"
                          className="block text-xs font-semibold text-ink"
                        >
                          Country / destination{" "}
                          <span aria-hidden="true" className="text-stamp">
                            *
                          </span>
                        </label>
                        <select
                          id="checkout-country"
                          name="destinationCountry"
                          autoComplete="country"
                          value={activeCountry.code}
                          onChange={(e) =>
                            setCountryCodeOverride(e.target.value)
                          }
                          className="h-11 w-full rounded-[2px] border border-input bg-paper-ledger px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-forest"
                        >
                          <optgroup label="United States (USD · Pre-tax)">
                            {DELIVERY_COUNTRIES.filter(
                              (c) => c.region === "US"
                            ).map((c) => (
                              <option key={c.code} value={c.code}>
                                {c.name} ({c.code})
                              </option>
                            ))}
                          </optgroup>
                          <optgroup label="United Kingdom (GBP · VAT included)">
                            {DELIVERY_COUNTRIES.filter(
                              (c) => c.region === "UK"
                            ).map((c) => (
                              <option key={c.code} value={c.code}>
                                {c.name} ({c.code})
                              </option>
                            ))}
                          </optgroup>
                          <optgroup label="European Union (EUR · VAT included)">
                            {DELIVERY_COUNTRIES.filter(
                              (c) => c.region === "EU"
                            ).map((c) => (
                              <option key={c.code} value={c.code}>
                                {c.name} ({c.code})
                              </option>
                            ))}
                          </optgroup>
                        </select>
                      </div>

                      <div className="flex flex-col justify-center rounded-[2px] border border-rule bg-paper-raised px-3.5 py-2 sm:col-span-5">
                        <span className="font-measurement text-[11px] font-semibold text-forest">
                          {activeMarket.currency} ·{" "}
                          {activeMarket.pricesIncludeTax
                            ? `${activeMarket.standardVatRatePercent}% VAT included`
                            : "Pre-tax USD pricing"}
                        </span>
                        <span className="mt-0.5 text-[11px] leading-snug text-ink-muted">
                          {activeMarket.pricesIncludeTax
                            ? "Local VAT included in displayed prices."
                            : "Enter your ZIP below to estimate state tax."}
                        </span>
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      {/* Full Name */}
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
                        placeholder={
                          activeCountry.code === "FR"
                            ? "42 Rue de Turenne"
                            : activeCountry.code === "GB"
                              ? "18 Brick Lane"
                              : "248 Wythe Ave"
                        }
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
                          placeholder={
                            activeCountry.code === "FR"
                              ? "Paris"
                              : activeCountry.code === "GB"
                                ? "London"
                                : "Brooklyn"
                          }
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
                          State / Region{" "}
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
                          placeholder={
                            activeCountry.code === "US" ? "NY" : "Region"
                          }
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
                          placeholder={activeMarket.postalPlaceholder}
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
                              : "checkout-postal-status"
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
                        ) : marketQuote.postal.valid ? (
                          <p
                            id="checkout-postal-status"
                            className="font-measurement text-[11px] text-forest"
                          >
                            {marketQuote.postal.stateCode
                              ? `${marketQuote.postal.stateCode} · `
                              : ""}
                            {marketQuote.postal.isRemote
                              ? "Extended area rate applied"
                              : "Standard delivery area"}
                          </p>
                        ) : values.postalCode.trim() &&
                          marketQuote.postal.error ? (
                          <p
                            id="checkout-postal-status"
                            className="text-[11px] text-stamp"
                          >
                            {marketQuote.postal.error}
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

                  {/* SECTION 3: Delivery Method */}
                  <section
                    aria-labelledby="checkout-shipping-heading"
                    className="space-y-3"
                  >
                    <div className="border-b border-rule pb-2.5">
                      <h2
                        id="checkout-shipping-heading"
                        className="font-serif text-2xl font-medium text-ink"
                      >
                        Delivery method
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
                          onChange={() => setShippingOverride("sea_truck_ddp")}
                          className="mt-1 size-4 shrink-0 accent-forest"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-ink">
                              <Truck
                                className="size-4 text-forest"
                                aria-hidden="true"
                              />
                              <span>Standard Delivery</span>
                              {expressSavingsMinor > 0 ? (
                                <span className="rounded-[2px] border border-forest/40 bg-forest-soft px-1.5 py-0.5 font-measurement text-[10px] font-semibold text-forest">
                                  Save{" "}
                                  {formatCurrencyMinor(
                                    expressSavingsMinor,
                                    marketQuote.currency
                                  )}
                                </span>
                              ) : null}
                            </span>
                            <span className="font-measurement text-sm font-semibold text-ink">
                              {formatCurrencyMinor(
                                marketQuote.shippingStandardMinor,
                                marketQuote.currency
                              )}
                            </span>
                          </div>
                          <p className="mt-1 font-measurement text-xs text-ink-muted">
                            {marketQuote.standardTransitLabel} · Tracked
                            door-to-door
                            {marketQuote.remoteSurchargeMinor > 0
                              ? " · Extended area included"
                              : ""}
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
                          onChange={() => setShippingOverride("air_ddp")}
                          className="mt-1 size-4 shrink-0 accent-forest"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-ink">
                              <Plane
                                className="size-4 text-forest"
                                aria-hidden="true"
                              />
                              <span>Express Delivery</span>
                            </span>
                            <span className="font-measurement text-sm font-semibold text-ink">
                              {formatCurrencyMinor(
                                marketQuote.shippingExpressMinor,
                                marketQuote.currency
                              )}
                            </span>
                          </div>
                          <p className="mt-1 font-measurement text-xs text-ink-muted">
                            {marketQuote.expressTransitLabel} · Fastest restock
                            {marketQuote.remoteSurchargeMinor > 0
                              ? " · Extended area included"
                              : ""}
                          </p>
                        </div>
                      </label>
                    </div>
                  </section>

                  {/* SECTION 4: Payment (Shopify-Style Oceanpayment Panel) */}
                  <section
                    aria-labelledby="checkout-payment-heading"
                    className="space-y-3"
                  >
                    <div className="border-b border-rule pb-2.5">
                      <h2
                        id="checkout-payment-heading"
                        className="font-serif text-2xl font-medium text-ink"
                      >
                        Payment
                      </h2>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        Hosted checkout prepared for Oceanpayment. Card numbers
                        are never collected or stored on our storefront.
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
                                  Oceanpayment Hosted Scaffold
                                </Badge>
                                <Badge
                                  variant={
                                    gatewayStatus.configMismatch
                                      ? "stamp"
                                      : "default"
                                  }
                                >
                                  {gatewayBadgeLabel}
                                </Badge>
                              </div>

                              <p className="text-xs leading-relaxed text-ink-muted">
                                {gatewayStatus.configMismatch
                                  ? "Gateway environment and endpoint URL conflict. Payment submission is blocked until OCEANPAYMENT_ENV and OCEANPAYMENT_API_URL align."
                                  : gatewayStatus.mode === "oceanpayment" &&
                                      gatewayStatus.oceanpaymentReady
                                    ? "After clicking Complete order, you will be redirected to Oceanpayment's hosted terminal to complete payment. Available card and wallet brands follow your verified merchant account."
                                    : gatewayStatus.mode === "mock"
                                      ? "Demo mode active: submitting reserves this bale lot locally and opens the sample pre-shipment video approval flow without charging a real card."
                                      : "Live Oceanpayment credentials are not configured in this preview environment. No payment or order submission is processed here."}
                              </p>

                              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-1 font-measurement text-[11px] text-ink-muted">
                                <span className="inline-flex items-center gap-1">
                                  <Check
                                    className="size-3 text-forest"
                                    aria-hidden="true"
                                  />
                                  Hosted redirect (zero card storage)
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <Check
                                    className="size-3 text-forest"
                                    aria-hidden="true"
                                  />
                                  Video sign-off before dispatch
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
                            <span>
                              Commercial Bank Wire / T/T (200 kg+ Wholesale)
                            </span>
                          </span>
                          <span className="font-measurement text-[11px] text-ink-muted">
                            Proforma invoice
                          </span>
                        </label>

                        {paymentChoice === "wire" ? (
                          <div className="border-t border-rule bg-paper px-5 py-4 text-xs leading-relaxed text-ink-muted">
                            <p>
                              Orders of{" "}
                              <strong className="text-ink">
                                200 kg or more
                              </strong>{" "}
                              can settle by USD/EUR/GBP commercial bank wire
                              with custom pallet rates and up to $350 trial bale
                              credit.
                            </p>
                            <div className="mt-3 flex flex-wrap items-center gap-3">
                              <Link
                                href="/bulk"
                                className="inline-flex min-h-9 items-center gap-1.5 rounded-[2px] border border-forest bg-forest px-3.5 py-1.5 font-medium text-paper hover:bg-forest-hover"
                              >
                                <Ticket
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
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

                    {/* Honest Billing Notice (matches shipping contact until live billing fields are wired) */}
                    <p className="text-xs text-ink-muted">
                      Billing contact and country ({activeCountry.name}) match
                      your delivery details above.
                    </p>
                  </section>

                  {/* Submit Action Bar */}
                  <div className="space-y-3 pt-2">
                    <Button
                      type="submit"
                      size="lg"
                      disabled={
                        checkoutUnavailable ||
                        submitting ||
                        isOutOfStock ||
                        isPaused ||
                        paymentChoice === "wire"
                      }
                      className="min-h-13 w-full text-base font-medium"
                    >
                      {preview
                        ? "Preview only — checkout disabled"
                        : gatewayStatus.configMismatch
                          ? "Checkout paused — fix payment env config"
                          : gatewayStatus.mode === "unconfigured"
                            ? "Online checkout not yet enabled"
                            : isPaused
                              ? "Bale currently paused"
                              : isOutOfStock
                                ? "Sold out — restocking"
                                : paymentChoice === "wire"
                                  ? "Select Oceanpayment Card above or use /bulk for wire"
                                  : submitting
                                    ? "Reserving lot & preparing session..."
                                    : priceUpdatedNotice
                                      ? `Confirm updated total · ${formatUsd(calc.subtotalUsd)} USD`
                                      : gatewayStatus.mode === "mock"
                                        ? `Reserve demo order · ${formatUsd(calc.subtotalUsd)} USD`
                                        : `Complete order · ${formatUsd(calc.subtotalUsd)} USD`}
                    </Button>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                      <span className="inline-flex items-center gap-1.5">
                        <ShieldCheck
                          className="size-3.5 text-forest"
                          aria-hidden="true"
                        />
                        <span>
                          See your actual bale on video and approve before
                          dispatch
                        </span>
                      </span>
                      <Link
                        href="/guide"
                        className="underline underline-offset-4 hover:text-forest"
                      >
                        Delivery &amp; grading terms
                      </Link>
                    </div>
                  </div>
                </fieldset>
              </form>
            )}

            {/* Minimalist Checkout Footer */}
            <footer className="mt-12 border-t border-rule pt-5">
              <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-ink-muted">
                <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                  <Link href="/guide" className="hover:text-forest">
                    Sizing &amp; Delivery Guide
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
                  <a
                    href="https://realismthrift.com/"
                    className="hover:text-forest"
                  >
                    RealismThrift.com
                  </a>
                </div>
                <span className="font-measurement text-[11px]">
                  © {new Date().getFullYear()} realismthriftglobal.com
                </span>
              </div>
            </footer>
          </div>

          {/* Right Column: Desktop Sticky Order Summary */}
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

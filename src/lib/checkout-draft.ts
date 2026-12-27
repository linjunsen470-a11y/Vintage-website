"use client";

import { useSyncExternalStore } from "react";
import type { DestinationRegion, ShippingMethod } from "@/lib/catalog";

const CHECKOUT_DRAFT_KEY = "rtg-checkout-draft-v1";

export interface CheckoutDraft {
  slug: string;
  quantity: number;
  shippingMethod: ShippingMethod;
  destinationRegion: DestinationRegion;
  countryCode?: string;
  postalCode?: string;
  updatedAt: string;
}

function readDraftRaw(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(CHECKOUT_DRAFT_KEY) ?? "";
  } catch {
    return "";
  }
}

function subscribeDraft(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(CHECKOUT_DRAFT_KEY, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(CHECKOUT_DRAFT_KEY, onStoreChange);
  };
}

export function parseCheckoutDraft(raw: string): CheckoutDraft | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CheckoutDraft>;
    if (!parsed.slug || typeof parsed.slug !== "string") return null;
    const quantity =
      typeof parsed.quantity === "number" &&
      Number.isInteger(parsed.quantity) &&
      parsed.quantity >= 1 &&
      parsed.quantity <= 20
        ? parsed.quantity
        : 1;
    const shippingMethod: ShippingMethod =
      parsed.shippingMethod === "air_ddp" ? "air_ddp" : "sea_truck_ddp";
    const destinationRegion: DestinationRegion =
      parsed.destinationRegion === "EU" || parsed.destinationRegion === "UK"
        ? parsed.destinationRegion
        : "US";
    const countryCode =
      typeof parsed.countryCode === "string" &&
      /^[A-Z]{2}$/i.test(parsed.countryCode.trim())
        ? parsed.countryCode.trim().toUpperCase()
        : undefined;
    const postalCode =
      typeof parsed.postalCode === "string"
        ? parsed.postalCode.trim().slice(0, 16)
        : undefined;
    return {
      slug: parsed.slug,
      quantity,
      shippingMethod,
      destinationRegion,
      countryCode,
      postalCode,
      updatedAt:
        typeof parsed.updatedAt === "string"
          ? parsed.updatedAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function useCheckoutDraft(): CheckoutDraft | null {
  const raw = useSyncExternalStore(subscribeDraft, readDraftRaw, () => "");
  return parseCheckoutDraft(raw);
}

export function saveCheckoutDraft(
  draft: Omit<CheckoutDraft, "updatedAt">
): void {
  if (typeof window === "undefined") return;
  try {
    const payload: CheckoutDraft = {
      ...draft,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(CHECKOUT_DRAFT_KEY, JSON.stringify(payload));
    window.dispatchEvent(new Event(CHECKOUT_DRAFT_KEY));
  } catch {
    // Ignore private-mode storage failures
  }
}

export function buildCheckoutHref(params: {
  slug: string;
  quantity?: number;
  shippingMethod?: ShippingMethod;
  destinationRegion?: DestinationRegion;
  countryCode?: string;
  postalCode?: string;
}): string {
  const search = new URLSearchParams();
  search.set("slug", params.slug);
  if (params.quantity && params.quantity > 1) {
    search.set("qty", String(params.quantity));
  }
  if (params.shippingMethod) {
    search.set("ship", params.shippingMethod);
  }
  if (params.destinationRegion) {
    search.set("region", params.destinationRegion);
  }
  if (params.countryCode) {
    search.set("country", params.countryCode.toUpperCase());
  }
  if (params.postalCode && params.postalCode.trim()) {
    search.set("zip", params.postalCode.trim());
  }
  return `/checkout?${search.toString()}`;
}

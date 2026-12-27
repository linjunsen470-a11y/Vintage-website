import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import {
  DomainError,
  createOrderWithApproval,
  generateApprovalToken,
  generateOrderNumber,
  getCfEnv,
  getProductBySlug,
  releaseExpiredPendingOrders,
} from "@/db";
import type {
  CheckoutConflictBody,
  CheckoutRequestBody,
  CheckoutResponseBody,
} from "@/lib/api-types";
import {
  calculateDdpPricing,
  type DestinationRegion,
  type ShippingMethod,
} from "@/lib/catalog";
import { sendOrderConfirmationEmail } from "@/lib/email";
import { getPaymentProvider } from "@/lib/payments";

const VALID_SHIPPING_METHODS = new Set<ShippingMethod>([
  "air_ddp",
  "sea_truck_ddp",
]);
const VALID_REGIONS = new Set<DestinationRegion>(["US", "EU", "UK"]);

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidWhatsapp(phone: string): boolean {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 18;
}

export async function POST(request: Request) {
  let body: Partial<CheckoutRequestBody>;
  try {
    body = (await request.json()) as Partial<CheckoutRequestBody>;
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const productSlug = body.productSlug?.trim() ?? "";
  const quantity = Number(body.quantity ?? 1);
  const shippingMethod = body.shippingMethod as ShippingMethod;
  const destinationRegion = body.destinationRegion as DestinationRegion;
  const destinationCountryRaw = body.destinationCountry?.trim().toUpperCase();
  const destinationCountry =
    destinationCountryRaw && /^[A-Z]{2}$/.test(destinationCountryRaw)
      ? destinationCountryRaw
      : undefined;
  const buyerName = body.buyerName?.trim() ?? "";
  const buyerEmail = body.buyerEmail?.trim() ?? "";
  const buyerWhatsapp = body.buyerWhatsapp?.trim() ?? "";
  const companyName = body.companyName?.trim() || undefined;
  const shippingAddress = body.shippingAddress?.trim() ?? "";
  const notes = body.notes?.trim() || undefined;
  const expectedTotalUsd =
    body.expectedTotalUsd !== undefined
      ? Number(body.expectedTotalUsd)
      : undefined;

  if (!productSlug) {
    return NextResponse.json(
      { error: "productSlug is required." },
      { status: 400 }
    );
  }
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
    return NextResponse.json(
      { error: "quantity must be an integer between 1 and 20." },
      { status: 400 }
    );
  }
  if (!VALID_SHIPPING_METHODS.has(shippingMethod)) {
    return NextResponse.json(
      { error: 'shippingMethod must be "air_ddp" or "sea_truck_ddp".' },
      { status: 400 }
    );
  }
  if (!VALID_REGIONS.has(destinationRegion)) {
    return NextResponse.json(
      { error: 'destinationRegion must be "US", "EU", or "UK".' },
      { status: 400 }
    );
  }
  if (
    expectedTotalUsd !== undefined &&
    (!Number.isFinite(expectedTotalUsd) || expectedTotalUsd <= 0)
  ) {
    return NextResponse.json(
      { error: "expectedTotalUsd must be a positive number when provided." },
      { status: 400 }
    );
  }
  if (buyerName.length < 2) {
    return NextResponse.json(
      { error: "buyerName is required." },
      { status: 400 }
    );
  }
  if (!isValidEmail(buyerEmail)) {
    return NextResponse.json(
      { error: "A valid buyerEmail is required." },
      { status: 400 }
    );
  }
  if (!buyerWhatsapp || !isValidWhatsapp(buyerWhatsapp)) {
    return NextResponse.json(
      {
        error:
          "A valid WhatsApp number with country code is required for pre-shipment inspection video delivery.",
      },
      { status: 400 }
    );
  }
  if (shippingAddress.length < 8) {
    return NextResponse.json(
      { error: "Complete door-to-door shippingAddress is required for DDP clearance." },
      { status: 400 }
    );
  }

  try {
    const env = await getCfEnv();
    const provider = getPaymentProvider(env);
    if (!provider) {
      return NextResponse.json(
        {
          error:
            "Online checkout is unavailable because no payment provider is configured for this environment.",
        },
        { status: 503 }
      );
    }

    const { item: lookup } = await getProductBySlug(productSlug, {
      includeInactive: true,
    });
    if (!lookup) {
      return NextResponse.json(
        { error: `Bale SKU "${productSlug}" was not found.` },
        { status: 404 }
      );
    }

    // Release expired unpaid reservations for this SKU before verifying available stock
    await releaseExpiredPendingOrders({ productId: lookup.id });

    const { item: product } = await getProductBySlug(productSlug, {
      includeInactive: true,
    });
    if (!product || product.active === false) {
      const conflict: CheckoutConflictBody = {
        error: `Bale SKU "${productSlug}" is currently paused and unavailable for checkout.`,
        code: "PRODUCT_INACTIVE",
      };
      return NextResponse.json(conflict, { status: 409 });
    }

    // Authoritative server-side DDP total calculation — never trust client totals
    const pricing = calculateDdpPricing(
      product,
      shippingMethod,
      destinationRegion,
      quantity
    );

    if (
      expectedTotalUsd !== undefined &&
      Math.abs(expectedTotalUsd - pricing.subtotalUsd) > 0.005
    ) {
      const conflict: CheckoutConflictBody = {
        error: `DDP pricing for ${product.skuCode} has updated from $${expectedTotalUsd.toFixed(0)} to $${pricing.subtotalUsd.toFixed(0)}. Review the refreshed quote and submit again to confirm.`,
        code: "PRICE_CHANGED",
        expectedTotalUsd,
        currentTotalUsd: pricing.subtotalUsd,
        updatedProduct: product,
      };
      return NextResponse.json(conflict, { status: 409 });
    }

    if (product.stockCount < quantity) {
      const conflict: CheckoutConflictBody = {
        error:
          product.stockCount === 0
            ? `${product.skuCode} is currently sold out.`
            : `Only ${product.stockCount} bale(s) remain in stock for ${product.skuCode}.`,
        code: "INSUFFICIENT_STOCK",
        availableStock: product.stockCount,
        updatedProduct: product,
      };
      return NextResponse.json(conflict, { status: 409 });
    }

    const requestOrigin = new URL(request.url).origin;
    const siteUrl = env.NEXT_PUBLIC_SITE_URL || requestOrigin;

    const orderId = `ord-${crypto.randomUUID()}`;
    const orderNumber = generateOrderNumber();
    const approvalToken = generateApprovalToken();

    const session = await provider.createCheckoutSession({
      orderId,
      orderNumber,
      amountUsd: pricing.subtotalUsd,
      currency: "USD",
      productSku: product.skuCode,
      productTitle: product.title,
      quantity: pricing.quantity,
      buyerName,
      buyerEmail,
      buyerWhatsapp,
      shippingAddress,
      destinationRegion,
      destinationCountry,
      approvalToken,
      siteUrl,
    });

    // Atomically create order + video_approval and reserve stock in one D1 batch
    const { order, storageMode } = await createOrderWithApproval({
      orderId,
      orderNumber,
      approvalToken,
      product,
      quantity: pricing.quantity,
      weightKg: pricing.totalWeightKg,
      shippingMethod,
      destinationRegion,
      totalUsd: pricing.subtotalUsd,
      buyerName,
      buyerEmail,
      buyerWhatsapp,
      companyName,
      shippingAddress,
      notes,
      paymentProvider: provider.name,
      paymentReference: session.paymentReference,
      status: session.initialStatus,
    });

    try {
      revalidatePath("/");
      revalidatePath("/bales");
      revalidatePath(`/bales/${product.slug}`);
    } catch {
      // Safe no-op outside Next.js request cache context
    }

    const approvalPath = `/approve/${encodeURIComponent(approvalToken)}`;
    const approvalUrl = `${siteUrl.replace(/\/+$/, "")}${approvalPath}`;

    // Notify buyer only after atomic persistence succeeds
    const emailResult = await sendOrderConfirmationEmail({
      orderNumber: order.orderNumber,
      buyerName,
      buyerEmail,
      buyerWhatsapp,
      productTitle: product.title,
      skuCode: product.skuCode,
      quantity: pricing.quantity,
      weightKg: pricing.totalWeightKg,
      shippingMethod,
      destinationRegion,
      totalUsd: pricing.subtotalUsd,
      approvalUrl,
    });

    const responseBody: CheckoutResponseBody = {
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      provider: session.provider,
      amountUsd: pricing.subtotalUsd,
      approvalToken,
      approvalUrl: approvalPath,
      paymentRedirectUrl: session.paymentRedirectUrl,
      gatewayActionUrl: session.gatewayActionUrl,
      gatewayFormFields: session.gatewayFormFields,
      emailSent: emailResult.sent,
      storageMode,
    };

    return NextResponse.json(responseBody, { status: 201 });
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json(
        {
          error: err.message,
          code: err.code,
          ...(err.details ?? {}),
        },
        { status: err.status }
      );
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to create checkout order.",
      },
      { status: 500 }
    );
  }
}

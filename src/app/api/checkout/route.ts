import { NextResponse } from "next/server";
import {
  createOrderWithApproval,
  getCfEnv,
  getProductBySlug,
} from "@/db";
import type {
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
  const buyerName = body.buyerName?.trim() ?? "";
  const buyerEmail = body.buyerEmail?.trim() ?? "";
  const buyerWhatsapp = body.buyerWhatsapp?.trim() ?? "";
  const companyName = body.companyName?.trim() || undefined;
  const shippingAddress = body.shippingAddress?.trim() ?? "";
  const notes = body.notes?.trim() || undefined;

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
    const { item: product } = await getProductBySlug(productSlug);
    if (!product) {
      return NextResponse.json(
        { error: `Bale SKU "${productSlug}" was not found.` },
        { status: 404 }
      );
    }

    // Authoritative server-side DDP total calculation — never trust client totals
    const pricing = calculateDdpPricing(
      product,
      shippingMethod,
      destinationRegion,
      quantity
    );

    const env = await getCfEnv();
    const provider = getPaymentProvider(env);
    const requestOrigin = new URL(request.url).origin;
    const siteUrl = env.NEXT_PUBLIC_SITE_URL || requestOrigin;

    const { order, storageMode } = await createOrderWithApproval({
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
      status: "pending_payment",
    });

    const approvalToken = order.approval?.token ?? "";
    const approvalPath = `/approve/${encodeURIComponent(approvalToken)}`;
    const approvalUrl = `${siteUrl.replace(/\/+$/, "")}${approvalPath}`;

    const session = await provider.createCheckoutSession({
      orderId: order.id,
      orderNumber: order.orderNumber,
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
      approvalToken,
      siteUrl,
    });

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
      status: session.initialStatus,
      provider: session.provider,
      amountUsd: pricing.subtotalUsd,
      approvalToken,
      approvalUrl: approvalPath,
      paymentRedirectUrl: session.paymentRedirectUrl,
      emailSent: emailResult.sent,
      storageMode,
    };

    return NextResponse.json(responseBody, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to create checkout order.",
      },
      { status: 500 }
    );
  }
}

import type { Metadata } from "next";
import { getCfEnv, listProducts } from "@/db";
import type { DestinationRegion, ShippingMethod } from "@/lib/catalog";
import { getCheckoutGatewayStatus } from "@/lib/payments";
import { ShopifyCheckoutClient } from "@/components/checkout/shopify-checkout-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Secure Bale Checkout",
  description:
    "Complete your factory-direct vintage bale reservation with door-to-door Air or Sea-Truck DDP pricing, mandatory WhatsApp pre-shipment video delivery, and Oceanpayment-ready checkout.",
  robots: { index: false, follow: false },
};

interface CheckoutPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function readSingleParam(
  value: string | string[] | undefined
): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export default async function CheckoutPage({
  searchParams,
}: CheckoutPageProps) {
  const [params, { items: products }, env] = await Promise.all([
    searchParams,
    listProducts(),
    getCfEnv(),
  ]);

  const slugParam = readSingleParam(params.slug)?.trim();
  const qtyParam = Number.parseInt(readSingleParam(params.qty) ?? "1", 10);
  const shipParam = readSingleParam(params.ship);
  const regionParam = readSingleParam(params.region);
  const returnedFromGateway = readSingleParam(params.returned) === "1";
  const returnedOrderNumber = readSingleParam(params.order)?.trim();

  const initialQuantity =
    Number.isFinite(qtyParam) && qtyParam >= 1 && qtyParam <= 10 ? qtyParam : 1;
  const initialShipping: ShippingMethod =
    shipParam === "air_ddp" ? "air_ddp" : "sea_truck_ddp";
  const initialRegion: DestinationRegion =
    regionParam === "EU" || regionParam === "UK" ? regionParam : "US";

  const gatewayStatus = getCheckoutGatewayStatus(env);

  return (
    <ShopifyCheckoutClient
      products={products}
      initialSlug={slugParam}
      initialQuantity={initialQuantity}
      initialShipping={initialShipping}
      initialRegion={initialRegion}
      gatewayStatus={gatewayStatus}
      hasExplicitQuerySlug={Boolean(slugParam)}
      returnedFromGateway={returnedFromGateway}
      returnedOrderNumber={returnedOrderNumber}
    />
  );
}

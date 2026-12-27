import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Save } from "./saved";
import {
  type BaleProduct,
  type DestinationRegion,
  type ShippingMethod,
} from "@/lib/catalog";
import {
  calculateMarketQuote,
  formatCurrencyMinor,
  getDefaultCountryForRegion,
  shippingMethodToSpeed,
} from "@/lib/market-pricing";

export interface BaleCardProps {
  bale: BaleProduct;
  shippingMethod?: ShippingMethod;
  region?: DestinationRegion;
  priorityImage?: boolean;
}

export function BaleCard({
  bale,
  shippingMethod = "sea_truck_ddp",
  region = "US",
  priorityImage = false,
}: BaleCardProps) {
  const quote = calculateMarketQuote({
    countryCode: getDefaultCountryForRegion(region),
    speed: shippingMethodToSpeed(shippingMethod),
    items: [
      {
        weightKg: bale.weightKg,
        baseProductPriceUsdCents: Math.round(bale.exFactoryUsd * 100),
        quantity: 1,
        pieceCountMin: bale.pieceCountMin,
        pieceCountMax: bale.pieceCountMax,
      },
    ],
  });
  return (
    <article className="product">
      <Link
        href={`/bales/${bale.slug}?region=${region}&ship=${shippingMethod}`}
      >
        <div className="product-shot">
          <Image
            src={bale.heroImage}
            alt={bale.title}
            width={1152}
            height={864}
            priority={priorityImage}
          />
          <span>
            {bale.stockCount <= 0 ? "Sold out" : `${bale.weightKg} kg`}
          </span>
          <div className="shop-arrow">
            <ArrowUpRight size={20} />
          </div>
        </div>
        <div className="product-meta">
          {bale.pieceCountMin}–{bale.pieceCountMax} pcs · {bale.grade}
        </div>
        <h3>{bale.title}</h3>
        <div className="price">
          {formatCurrencyMinor(quote.productSubtotalMinor, quote.currency)}{" "}
          <small>
            {quote.pricesIncludeTax ? "VAT incl." : "pre-tax"} · ≈{" "}
            {formatCurrencyMinor(quote.perPieceAvgMinor, quote.currency, 2)}/pc
            est.
          </small>
        </div>
      </Link>
      <Save slug={bale.slug} title={bale.title} />
    </article>
  );
}

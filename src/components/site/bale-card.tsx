import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Save } from "./saved";
import {
  calculateDdpPricing,
  formatUsd,
  type BaleProduct,
  type DestinationRegion,
  type ShippingMethod,
} from "@/lib/catalog";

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
  const quote = calculateDdpPricing(bale, shippingMethod, region);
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
          {formatUsd(quote.subtotalUsd)}{" "}
          <small>≈ {formatUsd(quote.landedPerPieceAvgUsd, 2)}/pc</small>
        </div>
      </Link>
      <Save slug={bale.slug} title={bale.title} />
    </article>
  );
}

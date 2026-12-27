import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Package, Scale, ShieldCheck } from "lucide-react";
import { SaveBaleButton } from "@/components/site/save-bale-button";
import { Badge } from "@/components/ui/badge";
import {
  calculateDdpPricing,
  formatUsd,
  type BaleProduct,
  type BaleTier,
  type DestinationRegion,
  type ShippingMethod,
} from "@/lib/catalog";
import { cn } from "@/lib/utils";

export interface BaleCardProps {
  bale: BaleProduct;
  shippingMethod?: ShippingMethod;
  region?: DestinationRegion;
  priorityImage?: boolean;
}

function getCompactTierLabel(tier: BaleTier): string {
  switch (tier) {
    case "trial":
      return "Trial · 15–20 kg";
    case "style":
      return "Style · 25 kg";
    case "standard":
      return "Standard · 45 kg";
  }
}

export function BaleCard({
  bale,
  shippingMethod = "sea_truck_ddp",
  region = "US",
  priorityImage = false,
}: BaleCardProps) {
  const seaCalc = calculateDdpPricing(bale, "sea_truck_ddp", region, 1);
  const airCalc = calculateDdpPricing(bale, "air_ddp", region, 1);
  const activeCalc = shippingMethod === "air_ddp" ? airCalc : seaCalc;
  const lowStock = bale.stockCount <= 5;
  const detailHref = `/bales/${bale.slug}?region=${region}&ship=${shippingMethod}`;
  const checkoutHref = `/checkout?slug=${encodeURIComponent(bale.slug)}&region=${region}&ship=${shippingMethod}`;

  return (
    <article className="group flex flex-col border border-rule bg-paper-ledger transition-colors hover:border-ink">
      <div className="flex items-center justify-between gap-2 border-b border-rule px-4 py-2.5">
        <span className="font-measurement text-xs font-medium text-ink">
          {bale.skuCode}
        </span>
        <div className="flex items-center gap-2">
          <Badge variant={bale.tier === "trial" ? "forest" : "default"}>
            {getCompactTierLabel(bale.tier)}
          </Badge>
          {bale.stockCount <= 0 ? (
            <span className="stamp-seal">Sold out</span>
          ) : lowStock ? (
            <span className="stamp-seal">{bale.stockCount} left</span>
          ) : (
            <span className="font-measurement text-xs text-ink-muted">
              {bale.stockCount} in stock
            </span>
          )}
        </div>
      </div>

      <div className="relative overflow-hidden border-b border-rule bg-paper-raised">
        <Link
          href={detailHref}
          className="block focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-forest"
        >
          <Image
            src={bale.heroImage}
            alt={`${bale.title} — ${bale.weightKg} kg graded vintage bale`}
            width={1152}
            height={864}
            priority={priorityImage}
            className="aspect-[4/3] w-full object-cover motion-safe:transition-transform motion-safe:duration-300 group-hover:scale-[1.03]"
          />
        </Link>
        <div className="absolute top-2.5 right-2.5">
          <SaveBaleButton slug={bale.slug} title={bale.title} />
        </div>
      </div>

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-serif text-xl leading-snug font-medium text-ink">
            <Link
              href={detailHref}
              className="hover:text-forest focus-visible:outline-2 focus-visible:outline-forest"
            >
              {bale.title}
            </Link>
          </h3>
        </div>

        <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
          {bale.subtitle}
        </p>

        <dl className="mt-4 grid grid-cols-3 divide-x divide-rule border border-rule bg-paper">
          <div className="px-2.5 py-2">
            <dt className="flex items-center gap-1 text-[11px] text-ink-muted">
              <Scale className="size-3 shrink-0" aria-hidden="true" />
              <span>Weight</span>
            </dt>
            <dd className="mt-0.5 font-measurement text-xs font-medium text-ink">
              {bale.weightKg} kg
            </dd>
          </div>
          <div className="px-2.5 py-2">
            <dt className="flex items-center gap-1 text-[11px] text-ink-muted">
              <Package className="size-3 shrink-0" aria-hidden="true" />
              <span>Est. yield</span>
            </dt>
            <dd className="mt-0.5 font-measurement text-xs font-medium text-ink">
              {bale.pieceCountMin}–{bale.pieceCountMax} pcs
            </dd>
          </div>
          <div className="px-2.5 py-2">
            <dt className="flex items-center gap-1 text-[11px] text-ink-muted">
              <ShieldCheck className="size-3 shrink-0" aria-hidden="true" />
              <span>Grade</span>
            </dt>
            <dd className="mt-0.5 font-measurement text-xs font-medium text-ink">
              {bale.grade}
            </dd>
          </div>
        </dl>

        <div className="mt-4 border-t border-rule pt-3.5">
          <div className="grid grid-cols-2 gap-2">
            <div
              className={cn(
                "rounded-[2px] border px-2.5 py-2",
                shippingMethod === "sea_truck_ddp"
                  ? "border-forest bg-forest-soft"
                  : "border-rule bg-paper"
              )}
            >
              <p className="text-[11px] font-medium text-ink-muted">
                Sea-Truck DDP (20–35d)
              </p>
              <p className="mt-0.5 font-measurement text-sm font-semibold text-ink">
                {formatUsd(seaCalc.landedPerPieceAvgUsd, 2)}
                <span className="text-xs font-normal text-ink-muted">/pc</span>
              </p>
              <p className="font-measurement text-[11px] text-ink-muted">
                {formatUsd(seaCalc.unitTotalUsd)} landed ({region})
              </p>
            </div>

            <div
              className={cn(
                "rounded-[2px] border px-2.5 py-2",
                shippingMethod === "air_ddp"
                  ? "border-forest bg-forest-soft"
                  : "border-rule bg-paper"
              )}
            >
              <p className="text-[11px] font-medium text-ink-muted">
                Air DDP (8–12d)
              </p>
              <p className="mt-0.5 font-measurement text-sm font-semibold text-ink">
                {formatUsd(airCalc.landedPerPieceAvgUsd, 2)}
                <span className="text-xs font-normal text-ink-muted">/pc</span>
              </p>
              <p className="font-measurement text-[11px] text-ink-muted">
                {formatUsd(airCalc.unitTotalUsd)} landed ({region})
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 pt-1">
          <Link
            href={detailHref}
            className="inline-flex min-h-10 flex-1 items-center justify-center rounded-[2px] border border-ink bg-transparent px-3 py-2 text-xs font-medium text-ink transition-colors hover:bg-paper-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
          >
            Inspect manifest
          </Link>
          {bale.stockCount > 0 ? (
            <Link
              href={checkoutHref}
              className="inline-flex min-h-10 items-center justify-center gap-1 rounded-[2px] border border-forest bg-forest px-3.5 py-2 text-xs font-medium text-paper transition-colors hover:bg-forest-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
            >
              <span>Checkout {formatUsd(activeCalc.unitTotalUsd)}</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          ) : (
            <span className="inline-flex min-h-10 items-center justify-center rounded-[2px] border border-rule bg-paper-raised px-3.5 py-2 font-measurement text-xs text-ink-muted">
              Sold out
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

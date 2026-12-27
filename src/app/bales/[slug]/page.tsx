import * as React from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowUpRight,
  Camera,
  Check,
  ChevronRight,
  ClipboardCheck,
  PackageCheck,
  Scale,
} from "lucide-react";
import {
  UNBOXING_EVIDENCE_CLIPS,
  calculateDdpPricing,
  formatUsd,
  getTierLabel,
  type BaleProduct,
} from "@/lib/catalog";
import { getProductBySlug, listProducts } from "@/db";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { Badge } from "@/components/ui/badge";
import { BaleGallery } from "@/components/bale/bale-gallery";
import { SizeDistributionCard } from "@/components/bale/size-distribution-card";
import { DdpCheckoutPanel } from "@/components/bale/ddp-checkout-panel";
import { SaveBaleButton } from "@/components/site/save-bale-button";
import type { DestinationRegion, ShippingMethod } from "@/lib/catalog";

export const dynamic = "force-dynamic";

interface BaleDetailPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({
  params,
}: BaleDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const { item: product } = await getProductBySlug(slug);

  if (!product) {
    return {
      title: "Bale Not Found",
      robots: { index: false, follow: false },
    };
  }

  const seaCalc = calculateDdpPricing(product, "sea_truck_ddp", "US", 1);

  return {
    title: `${product.title} (${product.weightKg} kg) — ${product.skuCode}`,
    description: `${product.subtitle}. ${product.pieceCountMin}–${product.pieceCountMax} pieces, flat-measured US/EU sizing, from ${formatUsd(seaCalc.landedPerPieceAvgUsd, 2)}/pc landed Sea-Truck DDP with pre-shipment video sign-off.`,
    openGraph: {
      title: `${product.title} — ${product.weightKg} kg Export Bale`,
      description: product.subtitle,
      images: [{ url: product.heroImage, width: 1200, height: 900 }],
    },
  };
}

function getRelatedBales(
  current: BaleProduct,
  allActive: BaleProduct[]
): BaleProduct[] {
  const sameCategory = allActive.filter(
    (item) => item.slug !== current.slug && item.category === current.category
  );
  const others = allActive.filter(
    (item) => item.slug !== current.slug && item.category !== current.category
  );
  return [...sameCategory, ...others].slice(0, 3);
}

export default async function BaleDetailPage({
  params,
  searchParams,
}: BaleDetailPageProps) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const [{ item: product }, { items: activeProducts }] = await Promise.all([
    getProductBySlug(slug),
    listProducts(),
  ]);

  if (!product) {
    notFound();
  }

  const rawRegion = Array.isArray(query.region) ? query.region[0] : query.region;
  const rawShip = Array.isArray(query.ship) ? query.ship[0] : query.ship;
  const initialRegion: DestinationRegion =
    rawRegion === "EU" || rawRegion === "UK" ? rawRegion : "US";
  const initialShipping: ShippingMethod =
    rawShip === "air_ddp" ? "air_ddp" : "sea_truck_ddp";

  const matchingClip = UNBOXING_EVIDENCE_CLIPS.find(
    (clip) => clip.id === product.unboxingClipId
  );
  const relatedBales = getRelatedBales(product, activeProducts);
  const airUs = calculateDdpPricing(product, "air_ddp", initialRegion, 1);
  const seaUs = calculateDdpPricing(product, "sea_truck_ddp", initialRegion, 1);

  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      <SiteHeader />

      <main
        id="main-content"
        className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8"
      >
        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="mb-6 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted"
        >
          <Link href="/" className="hover:text-forest">
            Home
          </Link>
          <ChevronRight className="size-3.5 text-rule-strong/50" aria-hidden="true" />
          <Link href="/bales" className="hover:text-forest">
            Bale Catalog
          </Link>
          <ChevronRight className="size-3.5 text-rule-strong/50" aria-hidden="true" />
          <span className="font-measurement text-ink" aria-current="page">
            {product.skuCode}
          </span>
        </nav>

        {/* Archival Lot Masthead */}
        <header className="border-b border-rule-strong pb-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="ink">{product.skuCode}</Badge>
              <Badge variant="forest">{getTierLabel(product.tier)}</Badge>
              <Badge variant="default">{product.grade}</Badge>
              {product.stockCount > 0 ? (
                <span className="font-measurement text-xs text-ink-muted">
                  {product.stockCount} bales staged in Guangzhou
                </span>
              ) : (
                <Badge variant="stamp">Sold Out · Restocking</Badge>
              )}
            </div>

            <SaveBaleButton slug={product.slug} title={product.title} showLabel />
          </div>

          <h1 className="mt-3 font-serif text-3xl font-medium tracking-tight text-ink sm:text-4xl">
            {product.title}
          </h1>
          <p className="mt-2 max-w-3xl text-base leading-relaxed text-ink-muted">
            {product.subtitle}
          </p>
        </header>

        {/* Main 2-Column Archival Layout (Mobile: Gallery -> Buy Box -> Spec Sheet; Desktop: 7/5 Sticky Split) */}
        <div className="mt-8 grid gap-10 lg:grid-cols-12 lg:items-start">
          {/* Gallery */}
          <div className="lg:col-span-7">
            <BaleGallery product={product} unboxingClip={matchingClip} />
          </div>

          {/* Sticky DDP Calculator & Checkout Launchpad (Above specs on mobile!) */}
          <div className="lg:col-span-5 lg:col-start-8 lg:row-span-2 lg:row-start-1">
            <div className="lg:sticky lg:top-28">
              <DdpCheckoutPanel
                key={`${slug}-${initialRegion}-${initialShipping}`}
                product={product}
                initialRegion={initialRegion}
                initialShipping={initialShipping}
              />
            </div>
          </div>

          {/* Editorial Spec Sheet, Sizing & Inspection Protocol */}
          <div className="space-y-10 lg:col-span-7">
            {/* Editorial Spec Sheet */}
            <section
              aria-labelledby="spec-sheet-heading"
              className="rounded-[2px] border border-rule bg-paper-ledger"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule bg-paper-raised px-5 py-3.5">
                <h2
                  id="spec-sheet-heading"
                  className="font-serif text-2xl font-medium text-ink"
                >
                  Export Bale Specification Sheet
                </h2>
                <span className="font-measurement text-xs text-ink-muted">
                  Baiyun Sorting Floor · Direct Export
                </span>
              </div>

              <dl className="grid divide-y divide-rule sm:grid-cols-2 sm:divide-y-0">
                <div className="border-b border-rule px-5 py-3.5 sm:border-r">
                  <dt className="text-xs text-ink-muted">SKU &amp; Lot Weight</dt>
                  <dd className="mt-1 font-measurement text-sm font-semibold text-ink">
                    {product.skuCode} · {product.weightKg} kg net
                  </dd>
                </div>
                <div className="border-b border-rule px-5 py-3.5">
                  <dt className="text-xs text-ink-muted">Expected Piece Yield</dt>
                  <dd className="mt-1 font-measurement text-sm font-semibold text-ink">
                    {product.pieceCountMin}–{product.pieceCountMax} pieces (avg{" "}
                    {seaUs.averagePieces})
                  </dd>
                </div>
                <div className="border-b border-rule px-5 py-3.5 sm:border-r">
                  <dt className="text-xs text-ink-muted">Garment Era Range</dt>
                  <dd className="mt-1 font-measurement text-sm font-semibold text-ink">
                    {product.eraRange}
                  </dd>
                </div>
                <div className="border-b border-rule px-5 py-3.5">
                  <dt className="text-xs text-ink-muted">Quality Grade</dt>
                  <dd className="mt-1 font-measurement text-sm font-semibold text-ink">
                    {product.grade} ({product.gradeBreakdown.gradeACleanPct}%
                    Clean A)
                  </dd>
                </div>
                <div className="border-b border-rule px-5 py-3.5 sm:col-span-2">
                  <dt className="text-xs text-ink-muted">
                    Fabric &amp; Construction Spec
                  </dt>
                  <dd className="mt-1 text-sm text-ink">{product.fabricSpec}</dd>
                </div>
                <div className="border-b border-rule px-5 py-3.5 sm:border-r sm:border-b-0">
                  <dt className="text-xs text-ink-muted">
                    Landed DDP Reference (US)
                  </dt>
                  <dd className="mt-1 font-measurement text-xs text-ink">
                    Sea-Truck: {formatUsd(seaUs.landedPerPieceAvgUsd, 2)}/pc ·
                    Air: {formatUsd(airUs.landedPerPieceAvgUsd, 2)}/pc
                  </dd>
                </div>
                <div className="px-5 py-3.5">
                  <dt className="text-xs text-ink-muted">
                    Ex-Factory Reference (200 kg+ bulk)
                  </dt>
                  <dd className="mt-1 font-measurement text-xs text-ink">
                    {formatUsd(product.exFactoryUsd)} / bale ex-Guangzhou
                  </dd>
                </div>
              </dl>
            </section>

            {/* Lot Highlights */}
            <section
              aria-labelledby="highlights-heading"
              className="rounded-[2px] border border-rule bg-paper-ledger p-5"
            >
              <h2
                id="highlights-heading"
                className="font-serif text-2xl font-medium text-ink"
              >
                What Buyers Receive in This Lot
              </h2>
              <ul className="mt-4 space-y-3">
                {product.highlights.map((highlight) => (
                  <li
                    key={highlight}
                    className="flex items-start gap-3 text-sm leading-relaxed text-ink"
                  >
                    <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-[2px] border border-forest/30 bg-forest-soft text-forest">
                      <Check className="size-3.5" aria-hidden="true" />
                    </span>
                    <span>{highlight}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Flat-Laid Size Distribution & Grade Breakdown */}
            <SizeDistributionCard
              skuCode={product.skuCode}
              category={product.category}
              weightKg={product.weightKg}
              pieceCountMin={product.pieceCountMin}
              pieceCountMax={product.pieceCountMax}
              sizeDistribution={product.sizeDistribution}
              gradeBreakdown={product.gradeBreakdown}
            />

            {/* Guangzhou Pre-Shipment Inspection Protocol */}
            <section
              aria-labelledby="protocol-heading"
              className="rounded-[2px] border border-rule bg-paper-ledger"
            >
              <div className="border-b border-rule bg-paper-raised px-5 py-4">
                <h2
                  id="protocol-heading"
                  className="font-serif text-2xl font-medium text-ink"
                >
                  Pre-Shipment Bench Inspection Protocol
                </h2>
                <p className="mt-1 text-sm text-ink-muted">
                  {product.inspectionNotes}
                </p>
              </div>

              <ol className="grid divide-y divide-rule sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                <li className="p-4">
                  <div className="flex items-center gap-2 font-measurement text-xs text-forest">
                    <Scale className="size-4" aria-hidden="true" />
                    <span>Step 1 · Bench Pull</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                    Every piece is laid flat on our Guangzhou table, tape-measured
                    for true US/EU fit, and verified for seam, cuff, and zipper
                    integrity.
                  </p>
                </li>
                <li className="p-4">
                  <div className="flex items-center gap-2 font-measurement text-xs text-forest">
                    <Camera className="size-4" aria-hidden="true" />
                    <span>Step 2 · Uncut Video</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                    We film your exact lot on the floor scale, pan through key
                    pieces, and send a private approval link to your WhatsApp and
                    email.
                  </p>
                </li>
                <li className="p-4">
                  <div className="flex items-center gap-2 font-measurement text-xs text-forest">
                    <ClipboardCheck className="size-4" aria-hidden="true" />
                    <span>Step 3 · Buyer Sign-Off</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                    Nothing straps or ships until you click{" "}
                    <strong className="font-medium text-ink">
                      Approve &amp; Ship
                    </strong>{" "}
                    in your private portal, logging a timestamped dispatch record.
                  </p>
                </li>
              </ol>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rule px-5 py-3 text-xs">
                <Link
                  href="/guide"
                  className="inline-flex items-center gap-1 font-medium text-forest underline underline-offset-4 hover:text-forest-hover"
                >
                  <span>Read full US/EU sizing &amp; DDP customs guide</span>
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </Link>
                <Link
                  href="/approve/demo-lot-260408"
                  className="inline-flex items-center gap-1 font-medium text-ink underline underline-offset-4 hover:text-forest"
                >
                  <span>View sample approval certificate</span>
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>
            </section>
          </div>
        </div>

        {/* Related Bales Strip (3 Matching SKUs) */}
        <section
          aria-labelledby="related-bales-heading"
          className="mt-16 border-t border-rule-strong pt-10"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <div>
              <h2
                id="related-bales-heading"
                className="font-serif text-2xl font-medium text-ink sm:text-3xl"
              >
                Related Staged Bales
              </h2>
              <p className="mt-1 text-sm text-ink-muted">
                Compare weight tiers and landed $/pc across our active Guangzhou
                inventory.
              </p>
            </div>
            <Link
              href="/bales"
              className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-forest underline underline-offset-4 hover:text-forest-hover"
            >
              <span>Browse all {activeProducts.length} bales</span>
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-6 grid gap-6 md:grid-cols-3">
            {relatedBales.map((bale) => {
              const relatedSea = calculateDdpPricing(
                bale,
                "sea_truck_ddp",
                "US",
                1
              );
              const relatedAir = calculateDdpPricing(bale, "air_ddp", "US", 1);

              return (
                <article
                  key={bale.slug}
                  className="flex flex-col overflow-hidden rounded-[2px] border border-rule bg-paper-ledger"
                >
                  <Link
                    href={`/bales/${bale.slug}`}
                    className="group block overflow-hidden border-b border-rule bg-paper-raised"
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden">
                      <Image
                        src={bale.heroImage}
                        alt={`${bale.title} — ${bale.weightKg} kg bale`}
                        width={640}
                        height={480}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                      <span className="font-measurement absolute top-2.5 left-2.5 rounded-[2px] border border-ink bg-ink px-2 py-0.5 text-[11px] text-paper">
                        {bale.skuCode}
                      </span>
                    </div>
                  </Link>

                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 font-measurement text-xs text-ink-muted">
                        <span>
                          {bale.weightKg} kg · {bale.pieceCountMin}–
                          {bale.pieceCountMax} pcs
                        </span>
                        <span className="text-forest">{bale.grade}</span>
                      </div>
                      <h3 className="mt-2 font-serif text-xl font-medium text-ink">
                        <Link
                          href={`/bales/${bale.slug}`}
                          className="hover:text-forest hover:underline hover:underline-offset-4"
                        >
                          {bale.title}
                        </Link>
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                        {bale.subtitle}
                      </p>
                    </div>

                    <div className="mt-4 border-t border-rule pt-3">
                      <div className="flex items-baseline justify-between gap-2 font-measurement text-xs">
                        <span className="text-ink-muted">Sea-Truck DDP</span>
                        <span className="font-semibold text-forest">
                          {formatUsd(relatedSea.landedPerPieceAvgUsd, 2)}/pc (
                          {formatUsd(relatedSea.subtotalUsd)})
                        </span>
                      </div>
                      <div className="mt-1 flex items-baseline justify-between gap-2 font-measurement text-xs">
                        <span className="text-ink-muted">Air DDP Express</span>
                        <span className="text-ink">
                          {formatUsd(relatedAir.landedPerPieceAvgUsd, 2)}/pc (
                          {formatUsd(relatedAir.subtotalUsd)})
                        </span>
                      </div>

                      <Link
                        href={`/bales/${bale.slug}`}
                        className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-[2px] border border-ink bg-paper px-3 py-2 text-xs font-medium text-ink transition-colors hover:bg-paper-raised"
                      >
                        <PackageCheck className="size-3.5 text-forest" aria-hidden="true" />
                        <span>Inspect Bale &amp; DDP Pricing</span>
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

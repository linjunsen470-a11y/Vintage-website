import * as React from "react";
import type { Metadata } from "next";
import { BaleCard } from "@/components/site/bale-card";
import { Save } from "@/components/site/saved";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  calculateDdpPricing,
  formatUsd,
  type BaleProduct,
} from "@/lib/catalog";
import { getProductBySlug, listProducts } from "@/db";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";

import { BaleGallery } from "@/components/bale/bale-gallery";
import { SizeDistributionCard } from "@/components/bale/size-distribution-card";
import { DdpCheckoutPanel } from "@/components/bale/ddp-checkout-panel";

export const dynamic = "force-dynamic";

interface BaleDetailPageProps {
  searchParams: Promise<{ region?: string; ship?: string }>;
  params: Promise<{ slug: string }>;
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
  allActive: BaleProduct[],
): BaleProduct[] {
  const sameCategory = allActive.filter(
    (item) => item.slug !== current.slug && item.category === current.category,
  );
  const others = allActive.filter(
    (item) => item.slug !== current.slug && item.category !== current.category,
  );
  return [...sameCategory, ...others].slice(0, 3);
}

export default async function BaleDetailPage({
  params,
  searchParams,
}: BaleDetailPageProps) {
  const { slug } = await params;
  const [{ item: product }, { items: activeProducts }] = await Promise.all([
    getProductBySlug(slug),
    listProducts(),
  ]);

  if (!product) {
    notFound();
  }

  const query = await searchParams;
  const region =
    query.region === "UK" || query.region === "EU" ? query.region : "US";
  const ship = query.ship === "air_ddp" ? "air_ddp" : "sea_truck_ddp";
  const relatedBales = getRelatedBales(product, activeProducts);

  return (
    <>
      <SiteHeader />
      <main id="main-content" className="wrap detail">
        <nav aria-label="Breadcrumb">
          <Link href="/bales">Shop all</Link> /{" "}
          <Link href={`/bales?category=${product.category}`}>
            {product.category}
          </Link>{" "}
          / {product.weightKg} kg
        </nav>
        <div className="detail-grid">
          <BaleGallery product={product} />
          <div className="order-panel">
            <div className="detail-name">
              <h1>{product.title}</h1>
              <Save slug={product.slug} title={product.title} />
            </div>
            <p>
              {product.weightKg} kg · {product.pieceCountMin}–
              {product.pieceCountMax} pieces · {product.grade}
            </p>
            <DdpCheckoutPanel
              key={`${slug}-${region}-${ship}`}
              product={product}
              initialRegion={region}
              initialShipping={ship}
            />
          </div>
          <div className="fine-print">
            <p>{product.subtitle}</p>
            <details open>
              <summary>What’s inside</summary>
              <p>
                {product.eraRange} · {product.fabricSpec}
              </p>
              <ul>
                {product.highlights.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
              <p>
                Photos show the style of the mix. The exact pieces, colors and
                labels vary by bale.
              </p>
            </details>
            <details>
              <summary>Size breakdown &amp; grading</summary>
              <SizeDistributionCard {...product} />
            </details>
            <details>
              <summary>How video approval works</summary>
              <p>{product.inspectionNotes}</p>
              <p>
                After payment, we’ll send a private video link. Check your bale
                and approve it before dispatch.
              </p>
              <Link href="/approve/demo-lot-260408">
                See a sample inspection
              </Link>
            </details>
            <details>
              <summary>Shipping &amp; duties</summary>
              <p>
                Air takes 8–12 business days. Sea-Truck takes 20–35 calendar
                days. Both include delivery and duties to your selected region.
              </p>
              <Link href="/guide">Read the guide</Link>
            </details>
          </div>
        </div>
        {relatedBales.length > 0 && (
          <section className="rack">
            <div className="section-title">
              <h2>You might also like</h2>
              <Link href="/bales">Shop all</Link>
            </div>
            <div className="products related">
              {relatedBales.map((bale) => (
                <BaleCard
                  key={bale.slug}
                  bale={bale}
                  region={region}
                  shippingMethod={ship}
                />
              ))}
            </div>
          </section>
        )}
      </main>
      <SiteFooter />
    </>
  );
}

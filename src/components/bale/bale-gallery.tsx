"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Film, Scale, ShieldCheck } from "lucide-react";
import type { BaleProduct, UnboxingEvidenceClip } from "@/lib/catalog";
import { UNBOXING_EVIDENCE_CLIPS } from "@/lib/catalog";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export interface BaleGalleryProps {
  product: Pick<
    BaleProduct,
    | "title"
    | "skuCode"
    | "heroImage"
    | "galleryImages"
    | "unboxingClipId"
    | "unboxingDuration"
    | "unboxingSummary"
    | "weightKg"
    | "pieceCountMin"
    | "pieceCountMax"
    | "grade"
    | "eraRange"
  >;
  unboxingClip?: UnboxingEvidenceClip;
}

const IMAGE_CAPTIONS: Record<string, string> = {
  "/images/hoodies-heavyweight-bale.jpg":
    "Strapped heavyweight fleece bale pulled from Guangzhou sorting bay",
  "/images/hoodies-collegiate-stack.jpg":
    "Stacked athletic & sun-faded fleece lots inspected before compression",
  "/images/grading-flatlay-measure.jpg":
    "Flat-laid bench verification using cloth tape for US/EU chest & waist sizing",
  "/images/hero-bale-warehouse.jpg":
    "Export staging floor — moisture-lined sacks weighed prior to strapping",
  "/images/trousers-workwear-bale.jpg":
    "Duck canvas and carpenter trouser lot sorted by flat waist measurement",
  "/images/cargo-fatigue-trousers.jpg":
    "Ripstop utility and fatigue trouser stack checked for pocket & hardware integrity",
  "/images/denim-corduroy-stack.jpg":
    "Rigid 90s wide-leg denim and wide-wale corduroy lot inspected under daylight lamps",
  "/images/inspection-video-still.jpg":
    "Pre-shipment video studio bench with digital floor scale and lot tag",
};

export function BaleGallery({ product, unboxingClip }: BaleGalleryProps) {
  const images = React.useMemo(() => {
    const unique: string[] = [];
    const candidates = [product.heroImage, ...product.galleryImages];
    for (const src of candidates) {
      if (src && !unique.includes(src)) {
        unique.push(src);
      }
    }
    return unique.length > 0 ? unique : ["/images/hero-bale-warehouse.jpg"];
  }, [product.heroImage, product.galleryImages]);

  const [activeIndex, setActiveIndex] = React.useState(0);
  const activeImage = images[activeIndex] ?? images[0];

  const resolvedClip = React.useMemo(
    () =>
      unboxingClip ??
      UNBOXING_EVIDENCE_CLIPS.find((clip) => clip.id === product.unboxingClipId),
    [unboxingClip, product.unboxingClipId]
  );

  const activeCaption =
    IMAGE_CAPTIONS[activeImage] ??
    `${product.title} — Guangzhou bench inspection photograph ${activeIndex + 1}`;

  return (
    <section aria-label="Bale photography and lot unboxing evidence" className="space-y-4">
      {/* Main Archival Plate */}
      <figure className="overflow-hidden rounded-[2px] border border-rule bg-paper-ledger">
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-paper-raised">
          <Image
            src={activeImage}
            alt={`${product.title} — ${activeCaption}`}
            width={1200}
            height={900}
            priority={activeIndex === 0}
            fetchPriority={activeIndex === 0 ? "high" : undefined}
            className="h-full w-full object-cover"
          />
          <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2">
            <Badge variant="ink">{product.skuCode}</Badge>
            <Badge variant="default">{product.grade}</Badge>
          </div>
        </div>

        <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-rule bg-paper-ledger px-4 py-2.5 text-xs text-ink-muted">
          <span className="max-w-prose">{activeCaption}</span>
          <span className="font-measurement shrink-0 text-ink">
            Plate {activeIndex + 1} / {images.length} · Era {product.eraRange}
          </span>
        </figcaption>
      </figure>

      {/* Thumbnail Strip (44px+ touch targets) */}
      {images.length > 1 ? (
        <div
          role="group"
          aria-label="Select bale photograph"
          className="grid grid-cols-3 gap-2.5 sm:grid-cols-4"
        >
          {images.map((src, index) => {
            const isActive = index === activeIndex;
            const thumbLabel =
              IMAGE_CAPTIONS[src] ?? `View photograph ${index + 1}`;
            return (
              <button
                key={src}
                type="button"
                aria-pressed={isActive}
                aria-label={`Show plate ${index + 1}: ${thumbLabel}`}
                onClick={() => setActiveIndex(index)}
                className={cn(
                  "group relative min-h-14 overflow-hidden rounded-[2px] border bg-paper-raised text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest cursor-pointer",
                  isActive
                    ? "border-ink"
                    : "border-rule opacity-80 hover:border-ink-muted hover:opacity-100"
                )}
              >
                <div className="aspect-[4/3] w-full overflow-hidden">
                  <Image
                    src={src}
                    alt=""
                    width={320}
                    height={240}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                </div>
                <span
                  aria-hidden="true"
                  className={cn(
                    "block h-1 w-full transition-colors",
                    isActive ? "bg-forest" : "bg-transparent group-hover:bg-rule"
                  )}
                />
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Lot Unboxing Evidence Card */}
      <div className="rounded-[2px] border border-rule bg-paper-ledger">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule bg-paper-raised px-4 py-2.5">
          <div className="flex items-center gap-2 text-sm font-medium text-ink">
            <Film className="size-4 text-forest" aria-hidden="true" />
            <span>Lot Unboxing Evidence</span>
          </div>
          <div className="flex items-center gap-2 font-measurement text-xs text-ink-muted">
            {resolvedClip ? <span>{resolvedClip.lotCode}</span> : null}
            <span className="rounded-[2px] border border-rule bg-paper-ledger px-2 py-0.5 text-ink">
              {product.unboxingDuration} uncut
            </span>
          </div>
        </div>

        <div className="grid gap-4 p-4 sm:grid-cols-12 sm:items-center">
          <div className="sm:col-span-5">
            <div className="relative aspect-[16/10] overflow-hidden rounded-[2px] border border-rule bg-paper-raised">
              <Image
                src="/images/inspection-video-still.jpg"
                alt={`Pre-shipment bench video still for ${product.title}`}
                width={640}
                height={400}
                loading="lazy"
                className="h-full w-full object-cover"
              />
              <span className="font-measurement absolute right-2 bottom-2 rounded-[2px] border border-ink bg-ink/90 px-2 py-0.5 text-[11px] text-paper">
                {product.unboxingDuration}
              </span>
            </div>
          </div>

          <div className="space-y-3 sm:col-span-7">
            <p className="text-sm leading-relaxed text-ink">
              {product.unboxingSummary}
            </p>

            <div className="flex flex-wrap gap-x-4 gap-y-1.5 font-measurement text-xs text-ink-muted">
              <span className="inline-flex items-center gap-1.5">
                <Scale className="size-3.5 text-forest" aria-hidden="true" />
                {resolvedClip
                  ? `${resolvedClip.weightKg.toFixed(1)} kg floor scale · ${resolvedClip.pieceCount} pcs counted`
                  : `${product.weightKg} kg nominal · ${product.pieceCountMin}–${product.pieceCountMax} pcs`}
              </span>
              {resolvedClip ? (
                <span>Shipped: {resolvedClip.destination}</span>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-3">
              <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
                <ShieldCheck className="size-3.5 text-forest" aria-hidden="true" />
                Every order gets its own private bench video before dispatch
              </span>
              <Link
                href="/approve/demo-lot-260408"
                className="inline-flex min-h-9 items-center gap-1 text-xs font-medium text-forest underline underline-offset-4 hover:text-forest-hover"
              >
                <span>Inspect sample approval portal</span>
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

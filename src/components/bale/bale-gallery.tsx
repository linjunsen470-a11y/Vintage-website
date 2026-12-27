"use client";

import * as React from "react";
import Image from "next/image";
import type { BaleProduct } from "@/lib/catalog";
import { cn } from "@/lib/utils";

export function BaleGallery({ product }: { product: BaleProduct }) {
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

  return (
    <section aria-label="Bale photographs" className="photos">
      <Image
        src={activeImage}
        alt={`${product.title}, photo ${activeIndex + 1}`}
        width={1152}
        height={864}
        priority
      />
      {/* Thumbnail Strip (44px+ touch targets) */}
      {images.length > 1 ? (
        <div
          role="group"
          aria-label="Select bale photograph"
          className="grid grid-cols-4 gap-2 mt-2"
        >
          {images.map((src, index) => {
            const isActive = index === activeIndex;
            const thumbLabel = `View photograph ${index + 1}`;
            return (
              <button
                key={src}
                type="button"
                aria-pressed={isActive}
                aria-label={`${thumbLabel}`}
                onClick={() => setActiveIndex(index)}
                className={cn(
                  "group relative min-h-14 overflow-hidden rounded-[2px] border bg-paper-raised text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest cursor-pointer",
                  isActive
                    ? "border-ink"
                    : "border-rule opacity-80 hover:border-ink-muted hover:opacity-100",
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
                    isActive
                      ? "bg-forest"
                      : "bg-transparent group-hover:bg-rule",
                  )}
                />
              </button>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}

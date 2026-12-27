"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ArrowUpRight, Shirt } from "lucide-react";
import { formatUsd, type BaleProduct } from "@/lib/catalog";

type Slide = Pick<
  BaleProduct,
  "title" | "slug" | "heroImage" | "weightKg" | "seaDdpUsd"
>;
export function ShopHero({ slides }: { slides: Slide[] }) {
  const [index, setIndex] = useState(0);
  const current = slides[index] ?? slides[0];
  if (!current) return null;
  return (
    <section className="hero" aria-label="Shop featured bales">
      <div className="hero-copy">
        <h1>
          Vintage,
          <br />
          <em>by the bale.</em>
        </h1>
        <p>
          Hand-sorted hoodies and trousers in 15–45 kg bundles. Pick your mix
          and see the full price delivered.
        </p>
        <Link className="buy" href="/bales">
          Shop all bales <ArrowRight size={21} />
        </Link>
      </div>
      <div className="hero-media">
        <Image
          key={current.slug}
          src={current.heroImage}
          alt={current.title}
          width={1152}
          height={864}
          priority
        />
        <svg className="seal" viewBox="0 0 120 120" aria-hidden="true">
          <defs>
            <path
              id="ring"
              d="M60 60m-43 0a43 43 0 1 1 86 0a43 43 0 1 1 -86 0"
            />
          </defs>
          <circle cx="60" cy="60" r="59" fill="#173c30" />
          <circle cx="60" cy="60" r="54" fill="none" stroke="currentColor" />
          <text>
            <textPath href="#ring" textLength="268">
              HAND SORTED ✦ REALISMTHRIFT ✦{" "}
            </textPath>
          </text>
          <Shirt x={36} y={36} width={48} height={48} strokeWidth={1.6} />
        </svg>
        <div className="hero-bottom">
          <Link href={`/bales/${current.slug}`} aria-live="polite">
            <span>
              {current.title}
              <small>
                {current.weightKg} kg · From {formatUsd(current.seaDdpUsd)}
              </small>
            </span>
            <ArrowUpRight size={20} />
          </Link>
          {slides.length > 1 && (
            <div className="slide-buttons">
              <button
                aria-label="Previous bale"
                onClick={() =>
                  setIndex((index + slides.length - 1) % slides.length)
                }
              >
                <ArrowLeft size={19} />
              </button>
              <button
                aria-label="Next bale"
                onClick={() => setIndex((index + 1) % slides.length)}
              >
                <ArrowRight size={19} />
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

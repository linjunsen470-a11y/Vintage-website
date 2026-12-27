"use client";
import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { measureName, type Piece } from "@/lib/b2c-catalog";
import { Grade } from "./cards";
import { AddToBag } from "@/components/retail/archive-shell";

export function PieceDetails({ piece: p }: { piece: Piece }) {
  const [photo, setPhoto] = useState(p.heroImage);
  const [cm, setCm] = useState(false);
  return (
    <div className="grid gap-8 md:grid-cols-2 lg:gap-16">
      <div>
        <div className="relative aspect-[4/5] bg-black/5">
          <Image
            src={photo}
            alt={p.title}
            fill
            priority
            className="object-cover"
          />
        </div>
        {p.galleryImages.length > 1 && (
          <div className="mt-3 flex gap-3">
            {p.galleryImages.map((src, i) => (
              <button
                type="button"
                className="relative h-20 w-16 cursor-pointer aria-pressed:ring-2 aria-pressed:ring-forest aria-pressed:ring-offset-2"
                key={src}
                aria-label={"View photo " + (i + 1)}
                aria-pressed={src === photo}
                onClick={() => setPhoto(src)}
              >
                <Image src={src} alt="" fill className="object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>
      <section>
        <p className="mb-4 font-mono text-xs">
          {p.brand} · {p.eraRange}
        </p>
        <h1 className="text-4xl leading-none tracking-tight lg:text-5xl">
          {p.title}
        </h1>
        <p className="my-3 text-xl font-medium">
          ${p.priceUsd}{" "}
          <del className="text-base text-black/60">${p.compareAtUsd}</del>{" "}
          <span className="text-xs">USD</span>
        </p>
        <p>{p.subtitle}</p>
        <div className="my-5 border border-black/15 p-4 text-sm">
          <Grade grade={p.conditionGrade} />
          <p className="mt-2">{p.flawDisclosure}</p>
        </div>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-2xl">Size & fit</h2>
          <div className="flex border border-forest">
            {["Inches", "CM"].map((label, i) => (
              <button
                type="button"
                key={label}
                aria-pressed={cm === Boolean(i)}
                className="cursor-pointer px-4 py-2 text-sm aria-pressed:bg-forest aria-pressed:text-white"
                onClick={() => setCm(Boolean(i))}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <p className="my-3 text-sm">
          <b>Tag {p.tagSize}</b> · {p.recommendedFit}
        </p>
        <table className="w-full text-sm">
          <caption className="sr-only">Flat measurements</caption>
          <tbody>
            {Object.entries(cm ? p.measurementsCm : p.measurementsIn).map(
              ([k, v]) => (
                <tr key={k} className="border-t border-black/15">
                  <th className="py-2 text-left font-normal">
                    {measureName(k)}
                  </th>
                  <td className="text-right font-mono">
                    {v} {cm ? "cm" : "in"}
                  </td>
                </tr>
              ),
            )}
          </tbody>
        </table>
        <Link
          className="text-sm underline underline-offset-4"
          href="/shop/guide"
        >
          Size & grade guide
        </Link>
        <p className="mt-6 mb-2 text-center text-sm text-forest">
          Single-piece demo · Photos are illustrative
        </p>
        <AddToBag piece={p} />
        <p className="my-3 text-center text-xs">
          Demo only · Sample photography · No checkout
        </p>
        <details className="border-y border-black/20 py-4 text-sm">
          <summary className="cursor-pointer font-semibold">
            Fabric & care
          </summary>
          <p className="mt-3">{p.fabricSpec}</p>
          <p>{p.careInstructions}</p>
        </details>
        <details className="border-b border-black/20 py-4 text-sm">
          <summary className="cursor-pointer font-semibold">
            Shipping & 30-day returns
          </summary>
          <p className="mt-3">
            Free US standard shipping on $65+. Return unworn pieces with their
            original tag within 30 days.
          </p>
        </details>
      </section>
    </div>
  );
}

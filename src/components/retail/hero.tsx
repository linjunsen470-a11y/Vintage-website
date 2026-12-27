"use client";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useState } from "react";
import { heroSlides } from "@/lib/b2c-catalog";

export function Hero() {
  const [index, setIndex] = useState(0);
  const slide = heroSlides[index];
  return (
    <section
      aria-label="Featured edits"
      className="relative isolate flex w-full aspect-[16/9] max-h-[72svh] min-h-[535px] sm:min-h-[510px] items-end bg-ink px-[6%] pb-22 text-white sm:items-center sm:pb-0 [&_:focus-visible]:outline-white"
    >
      <Image
        key={slide.id}
        src={slide.image}
        alt=""
        fill
        priority
        className="-z-20 object-cover object-[60%_center]"
      />
      <div className="absolute inset-0 -z-10 bg-linear-to-t from-black/85 via-black/55 to-black/10 sm:bg-linear-to-r sm:from-black/80 sm:via-black/50 sm:to-black/10" />
      <div aria-live="polite" className="max-w-[40rem]">
        <p className="mb-6 flex items-center gap-3 font-mono text-xs uppercase tracking-[.16em]">
          <span className="w-9 border-t" />
          The vintage edit
        </p>
        <h1 className="max-w-[12ch] text-[clamp(3rem,min(7.2vw,11svh),7.6rem)] leading-[.94] tracking-[-.055em] text-white">
          {slide.title}
        </h1>
        <p className="mt-4 max-w-[42ch] text-base text-pretty sm:text-lg">
          {slide.subtitle}
        </p>
        <Link
          href={slide.ctaHref}
          className="mt-7 inline-flex items-center gap-7 bg-paper px-6 py-4 text-sm font-semibold text-ink hover:bg-white"
        >
          {slide.ctaLabel}
          <ArrowRight size={18} />
        </Link>
      </div>
      <div className="absolute right-[5%] bottom-5 flex items-center gap-2 sm:bottom-9">
        <span className="mr-4 flex items-center gap-3 font-mono text-xs">
          0{index + 1}
          <span className="h-px w-16 bg-white/50">
            <span
              style={{ width: ((index + 1) * 100) / heroSlides.length + "%" }}
              className="block h-px bg-white"
            />
          </span>
          0{heroSlides.length}
        </span>
        {[ArrowLeft, ArrowRight].map((Icon, i) => (
          <button
            type="button"
            key={i}
            aria-label={i ? "Next slide" : "Previous slide"}
            onClick={() =>
              setIndex(
                (index + (i ? 1 : -1) + heroSlides.length) % heroSlides.length,
              )
            }
            className="grid size-11 cursor-pointer place-items-center rounded-full border border-white/80 bg-black/25 hover:bg-white hover:text-ink"
          >
            <Icon size={20} />
          </button>
        ))}
      </div>
    </section>
  );
}

import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, Fingerprint, Ruler, ScanEye, Truck } from "lucide-react";
import { categories, collectionUrl, pieces } from "@/lib/b2c-catalog";
import { Hero } from "@/components/retail/hero";
import { Cards, Grades } from "@/components/retail/cards";

export default function Home() {
  return (
    <>
      <Hero />
      <div className="grid grid-cols-2 gap-y-5 border-b border-black/15 px-[3%] py-6 md:grid-cols-4">
        {[Fingerprint, Ruler, ScanEye, Truck].map((Icon, i) => (
          <div
            key={i}
            className="flex items-center justify-center gap-2 text-xs font-medium md:border-r md:border-black/15 md:last:border-0 lg:gap-4 lg:text-base"
          >
            <Icon strokeWidth={1.5} className="size-5 text-forest lg:size-7" />
            {
              [
                "One-of-One Finds",
                "Bench-Measured Fit",
                "Honest Flaw Disclosure",
                "Free US Ship $65+",
              ][i]
            }
          </div>
        ))}
      </div>
      <div className="mx-auto max-w-[1700px] px-[4%] py-12 md:py-16">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-3xl tracking-tight md:text-5xl">
            Shop by category
          </h2>
          <Link href="/shop" className="text-sm underline underline-offset-4">
            Shop all
          </Link>
        </div>
        <div className="flex snap-x gap-4 overflow-x-auto pb-3">
          {categories.map((c) => (
            <Link
              key={c.slug}
              href={collectionUrl(c.slug)}
              className="group relative aspect-[4/5] w-[62%] shrink-0 snap-start overflow-hidden sm:w-[36%] lg:w-auto lg:flex-1"
            >
              <Image
                src={c.coverImage}
                alt=""
                fill
                className="object-cover transition-transform duration-300 motion-safe:group-hover:scale-[1.03]"
              />
              <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-1 bg-linear-to-t from-black/90 to-transparent px-4 pt-20 pb-5 font-serif text-2xl leading-tight text-white">
                {c.title}
                <ArrowUpRight size={19} className="mb-1 shrink-0" />
              </span>
            </Link>
          ))}
        </div>
        <div className="mt-14 mb-6 flex items-center justify-between">
          <h2 className="text-4xl md:text-5xl">Bestsellers</h2>
          <Link
            href={collectionUrl("bestsellers")}
            className="text-sm underline underline-offset-4"
          >
            View all
          </Link>
        </div>
        <Cards
          items={pieces
            .filter((p) => p.collectionSlugs.includes("bestsellers"))
            .slice(0, 8)}
        />
      </div>
      <div className="bg-[#e7e8de]">
        <Grades />
      </div>
    </>
  );
}

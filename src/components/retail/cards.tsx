import Image from "next/image";
import Link from "next/link";
import { fit, gradeNotes, pieceUrl, type Piece } from "@/lib/b2c-catalog";

export function Grade({ grade }: { grade: string }) {
  return (
    <span
      className={
        "inline-block rounded-full px-2.5 py-1 text-xs font-medium " +
        (grade === "Excellent"
          ? "bg-green-100 text-green-900"
          : grade === "Good"
            ? "bg-amber-100 text-amber-950"
            : grade === "Fair (Patina)"
              ? "bg-stamp/10 text-stamp"
              : "bg-slate-200 text-slate-800")
      }
    >
      {grade}
    </span>
  );
}

export function Cards({ items }: { items: Piece[] }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-10 md:grid-cols-3 md:gap-x-6 lg:grid-cols-4">
      {items.map((p) => (
        <Link key={p.id} href={pieceUrl(p)} className="group">
          <div className="relative mb-3 aspect-[4/5] overflow-hidden bg-black/5">
            <Image
              fill
              src={p.heroImage}
              alt={p.title}
              className="object-cover transition-transform duration-300 motion-safe:group-hover:scale-[1.03]"
            />
            <span className="absolute top-2 left-2 bg-paper/95 px-2 py-1 text-xs">
              1 of 1 · Sample
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
            <span>{p.eraRange}</span>
            <Grade grade={p.conditionGrade} />
          </div>
          <h3 className="my-2 font-sans text-sm font-semibold group-hover:underline md:text-base">
            {p.title}
          </h3>
          <p className="text-xs text-black/70">
            Tag {p.tagSize.split(" (")[0]} · {fit(p)}
          </p>
          <p className="mt-2 font-semibold">
            ${p.priceUsd}{" "}
            <del className="ml-1 text-sm font-normal text-black/60">
              ${p.compareAtUsd}
            </del>
          </p>
        </Link>
      ))}
    </div>
  );
}

export function Grades() {
  return (
    <section className="mx-auto grid max-w-7xl gap-8 px-[5%] py-16 md:grid-cols-2">
      <div>
        <h2 className="text-4xl md:text-5xl">How we grade vintage</h2>
        <p className="mt-4 max-w-sm">
          Every piece has a history. Read the wear notes alongside the grade to
          see where it shows.
        </p>
        <Link
          className="mt-5 inline-block underline underline-offset-4"
          href="/shop/guide#fit"
        >
          How to measure your fit →
        </Link>
      </div>
      <dl>
        {Object.entries(gradeNotes).map(([key, note]) => (
          <div
            key={key}
            className="grid grid-cols-[110px_1fr] items-start border-t border-black/20 py-4 text-sm"
          >
            <dt>
              <Grade grade={key} />
            </dt>
            <dd>{note}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

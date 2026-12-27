import { FilterPanel } from "@/components/retail/filter-panel";
import Link from "next/link";
import { collections, pieces } from "@/lib/b2c-catalog";
import { Cards } from "@/components/retail/cards";
type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
export async function generateMetadata({ searchParams }: Props) {
  const slug = (await searchParams).collection;
  const edit = collections.find((c) => c.slug === slug);
  return {
    title: edit?.title ?? "Shop all vintage",
    description:
      edit?.description ??
      "Browse the one-of-one archive by decade, category and condition.",
  };
}
export default async function Shop({ searchParams }: Props) {
  const params = await searchParams;
  function value(k: string) {
    const v = params[k];
    return typeof v === "string" ? v.trim() : "";
  }
  const edit = collections.find((c) => c.slug === value("collection"));
  const q = value("q");
  const filters = [
    ["collection", "Collection", collections.map((c) => [c.slug, c.title])],
    [
      "category",
      "Category",
      Array.from(new Set(pieces.map((p) => p.category))).map((x) => [
        x,
        x.replace("-", " & "),
      ]),
    ],
    [
      "grade",
      "Condition",
      ["Excellent", "Very Good", "Good"].map((g) => [g, g]),
    ],
    ["era", "Era", ["1980", "1990", "2000"].map((y) => [y, y + "s"])],
  ] as const;
  const items = pieces.filter((p) => {
    const [start, end] = p.eraRange.split("–").map(Number);
    return (
      (!edit || p.collectionSlugs.includes(edit.slug)) &&
      (!value("grade") || p.conditionGrade === value("grade")) &&
      (!value("category") || p.category === value("category")) &&
      (!value("era") ||
        (start <= Number(value("era")) + 9 && end >= Number(value("era")))) &&
      [p.title, p.subtitle, p.brand, p.skuCode, p.fabricSpec]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase())
    );
  });
  return (
    <div className="mx-auto min-h-[65vh] max-w-[1700px] px-[4%] py-8 md:py-12">
      <h1 className="text-4xl md:text-6xl">
        {edit?.title ?? "Shop all vintage"}
      </h1>
      {edit && <p className="mt-3 max-w-xl">{edit.description}</p>}
      <FilterPanel key={JSON.stringify(params)}>
        <form
          action="/shop"
          className="grid grid-cols-2 gap-3 pb-5 lg:pt-5 lg:flex lg:items-end"
        >
          <label className="col-span-2 grow text-sm">
            Search
            <input
              name="q"
              type="search"
              defaultValue={q}
              placeholder="Try leather"
              className="mt-1 block h-12 w-full border border-black/30 px-3"
            />
          </label>
          {filters.map(([k, label, options]) => (
            <label key={k} className="min-w-0 text-sm">
              {label}
              <select
                name={k}
                defaultValue={value(k)}
                className="mt-1 block h-12 w-full cursor-pointer border border-black/30 px-2 capitalize"
              >
                <option value="">All</option>
                {options.map(([v, t]) => (
                  <option key={v} value={v}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <button className="col-span-2 h-12 cursor-pointer bg-forest px-6 whitespace-nowrap text-white hover:bg-ink">
            Apply filters
          </button>
        </form>
      </FilterPanel>
      <div className="my-6 flex justify-between text-sm">
        <span>
          {items.length} {items.length === 1 ? "piece" : "pieces"} · USD
        </span>
        <Link href="/shop" className="underline">
          Clear filters
        </Link>
      </div>
      {items.length ? (
        <Cards items={items} />
      ) : (
        <p>
          No pieces match this selection. Try a different era or clear the
          filters.
        </p>
      )}
    </div>
  );
}

import Link from "next/link";
import { Grades } from "@/components/retail/cards";
export const metadata = { title: "Size & grade guide" };
export default function Guide() {
  return (
    <>
      <section id="fit" className="mx-auto max-w-7xl px-[5%] pt-16 pb-10">
        <h1 className="mb-5 text-5xl">Size & grade guide</h1>
        <p className="max-w-xl">
          Vintage tags can be misleading. Lay a favourite piece flat, smooth out
          any folds and compare it with the measurements on each listing. Switch
          between inches and centimetres as you go.
        </p>
        <div className="mt-10 grid gap-8 md:grid-cols-2">
          <div>
            <h2 className="mb-3 text-3xl">Tops & jackets</h2>Measure from pit to
            pit and double it for the full chest. Measure length from the collar
            seam to the hem, and sleeves from the shoulder seam to the cuff.
          </div>
          <div>
            <h2 className="mb-3 text-3xl">Jeans & trousers</h2>Double the flat
            waistband for the full waist. Measure from the crotch seam down to
            the hem for inseam and up to the waistband for rise. Measure the leg
            opening straight across the cuff.
          </div>
        </div>
      </section>
      <Grades />
      <div className="bg-[#e7e8de] px-[5%] py-14 text-center">
        <h2 className="text-3xl">From the sorting floor</h2>
        <p className="mx-auto my-5 max-w-lg">
          RealismThrift sorts vintage for independent shops around the world.
          The Archive brings individual finds from the same team straight to
          your wardrobe.
        </p>
        <Link href="/shop" className="underline">
          Explore the archive →
        </Link>
      </div>
    </>
  );
}

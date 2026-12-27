import products from "@/data/products.json";
import edits from "@/data/collections.json";

export type Piece = (typeof products)[number];
export const pieces = products.filter((p) => p.active && p.stockCount > 0);
export const { collections, heroSlides } = edits;
export const categories = collections.filter((c) => c.navLabel);
export const collectionUrl = (slug: string) => "/shop?collection=" + slug;
export const pieceUrl = (p: Piece) => "/shop/" + p.slug;
export const gradeNotes = {
  Excellent: "Crisp fabric, strong colour and no noticeable flaws.",
  "Very Good": "Gently worn, with subtle fading or softening at the seams.",
  Good: "Visible wear such as cuff patina or a small mark. Still structurally sound.",
  "Fair (Patina)":
    "Heavier fading, distressing or repairs. Read the individual wear notes.",
};
export function measureName(key: string) {
  return (
    (
      {
        chestPitToPit: "Pit to pit",
        chestFull: "Full chest",
        waist: "Full waist",
      } as Record<string, string>
    )[key] ??
    key.replace(/([A-Z])/g, " $1").replace(/^./, (s) => s.toUpperCase())
  );
}
export function fit(p: Piece) {
  const [key, value] = Object.entries(p.measurementsIn)[0];
  return measureName(key) + " " + value + "″";
}
export const archiveOrigin =
  process.env.NEXT_PUBLIC_SITE_URL || "https://realismthriftglobal.com";

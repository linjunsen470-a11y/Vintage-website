import { notFound } from "next/navigation";
import Link from "next/link";
import { pieces, pieceUrl, archiveOrigin, type Piece } from "@/lib/b2c-catalog";
import { Cards } from "@/components/retail/cards";
import { PieceDetails } from "@/components/retail/piece-details";

type Props = { params: Promise<{ slug: string }> };
export function generateStaticParams() {
  return pieces.map(({ slug }) => ({ slug }));
}
async function resolvePiece({ params }: Props) {
  const { slug } = await params;
  return pieces.find((p) => p.slug === slug) ?? notFound();
}
export async function generateMetadata(props: Props) {
  const p = await resolvePiece(props);
  return {
    title: p.title,
    description: p.subtitle,
    openGraph: {
      title: p.title,
      description: p.subtitle,
      images: [p.heroImage],
    },
  };
}
export default async function Product(props: Props) {
  const p = await resolvePiece(props);
  const related = p.stylingPairings
    .map((id) => pieces.find((piece) => piece.id === id))
    .filter((piece): piece is Piece => Boolean(piece));
  const structured = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.title,
    sku: p.skuCode,
    image: p.galleryImages.map((src) => new URL(src, archiveOrigin).href),
    description: p.subtitle + ". " + p.conditionGrade + ". " + p.flawDisclosure,
    brand: { "@type": "Brand", name: p.brand },
    offers: {
      "@type": "Offer",
      itemCondition: "https://schema.org/UsedCondition",
      priceCurrency: "USD",
      price: p.priceUsd.toFixed(2),
      availability: "https://schema.org/LimitedAvailability",
      url: new URL(pieceUrl(p), archiveOrigin).href,
    },
  };
  return (
    <div className="mx-auto max-w-7xl px-[4%] pb-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structured).replace(/</g, "\\u003c"),
        }}
      />
      <Link className="inline-block py-6 text-sm hover:underline" href="/shop">
        ← Shop all vintage
      </Link>
      <PieceDetails key={p.id} piece={p} />
      <h2 className="mt-16 mb-6 text-4xl">Complete the look</h2>
      <Cards items={related} />
    </div>
  );
}

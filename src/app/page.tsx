import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, ArrowRight, Truck, Ruler, Video } from "lucide-react";
import { listProducts } from "@/db";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { BaleCard } from "@/components/site/bale-card";
import { ShopHero } from "@/components/site/shop-hero";

export const dynamic = "force-dynamic";

export default async function Home() {
  const { items } = await listProducts();
  const available = items.filter((item) => item.stockCount > 0);
  const slides = ["RTG-HD-45CL", "RTG-TR-25DN", "RTG-TR-25CG"].flatMap((code) =>
    available.filter((item) => item.skuCode === code),
  );
  const featured = [
    "RTG-HD-18A",
    "RTG-TR-20DK",
    "RTG-HD-25Z",
    "RTG-TR-25CG",
  ].flatMap((code) => available.filter((item) => item.skuCode === code));
  const picks = [...new Set([...featured, ...available, ...items])].slice(0, 4);
  return (
    <>
      <SiteHeader />
      <main id="main-content">
        <ShopHero
          slides={(slides.length ? slides : available.slice(0, 3)).map(
            ({ title, slug, heroImage, weightKg, seaDdpUsd }) => ({
              title,
              slug,
              heroImage,
              weightKg,
              seaDdpUsd,
            }),
          )}
        />
        <div className="perks">
          <Link href="/guide">
            <Truck /> Delivery &amp; duties included
          </Link>
          <Link href="/guide">
            <Ruler /> US &amp; EU sizing
          </Link>
          <Link href="/approve/demo-lot-260408">
            <Video /> Video approval before shipping
          </Link>
        </div>
        <section className="wrap rack">
          <div className="section-title">
            <h2>Shop the edit</h2>
            <Link href="/bales">
              Shop all <ArrowRight size={18} />
            </Link>
          </div>
          <p>
            Prices per bale with US sea delivery. Choose your destination and
            shipping speed on the product page.
          </p>
          <div className="products">
            {picks.map((bale) => (
              <BaleCard key={bale.id} bale={bale} />
            ))}
          </div>
        </section>
        <section aria-label="Shop by category" className="category-pair">
          <Link href="/bales?category=hoodies">
            <Image
              src="/images/grading-flatlay-measure.jpg"
              alt="Flat-measured vintage hoodie"
              width={1152}
              height={864}
            />
            <span>
              Hoodies <ArrowUpRight />
            </span>
          </Link>
          <Link href="/bales?category=trousers">
            <Image
              src="/realism/denim.webp"
              alt="Denim at RealismThrift’s sorting floor"
              width={1050}
              height={788}
            />
            <span>
              Trousers <ArrowUpRight />
            </span>
          </Link>
        </section>
        <section className="wrap family">
          <div>
            <Image
              src="/realism/inspection.webp"
              alt="RealismThrift team member checking a garment"
              width={450}
              height={600}
            />
            <Image
              src="/realism/campus.webp"
              alt="RealismThrift facility"
              width={893}
              height={653}
            />
          </div>
          <div>
            <h2>From our sorting floor to your wardrobe.</h2>
            <p>
              RealismThrift started sorting secondhand clothing in Guangzhou in
              2012. This is our retail store, where you can start with one bale.
              Our wholesale team at RealismThrift.com handles larger orders.
            </p>
            <p>
              Each mix is different. Check the size breakdown and grade, then
              review a video of your actual bale before it ships.
            </p>
            <Link href="/bales?tier=trial" className="buy">
              Shop starter bales <ArrowRight size={19} />
            </Link>
            <a href="https://realismthrift.com/about-us">
              Meet the team <ArrowUpRight size={17} />
            </a>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

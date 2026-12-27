import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export function SiteFooter() {
  return (
    <footer className="store-foot">
      <div className="wrap">
        <div>
          <strong>RealismThrift Global</strong>
          <p>
            The retail sister store of RealismThrift Wholesale. One company, two
            ways to shop vintage.
          </p>
          <a
            href="https://realismthrift.com/"
            className="inline-flex items-center gap-1 underline"
          >
            Visit our wholesale site <ArrowUpRight size={16} />
          </a>
        </div>
        <div>
          <b>Shop</b>
          <Link href="/bales">All bales</Link>
          <Link href="/bales?category=hoodies">Hoodies</Link>
          <Link href="/bales?category=trousers">Trousers</Link>
          <Link href="/bales?saved=1">Saved bales</Link>
        </div>
        <div>
          <b>Help</b>
          <Link href="/guide">Sizing, grades &amp; shipping</Link>
          <Link href="/approve/demo-lot-260408">Sample inspection</Link>
          <Link href="/bulk">200 kg+ orders</Link>
          <a
            className="inline-flex items-center gap-1"
            href="https://realismthrift.com/about-us"
          >
            About RealismThrift <ArrowUpRight size={14} />
          </a>
        </div>
      </div>
    </footer>
  );
}

"use client";

import Link from "next/link";
import Image from "next/image";
import {
  ArrowUpRight,
  Heart,
  Menu,
  Search,
  ShoppingBag,
  X,
} from "lucide-react";
import { useState } from "react";
import { useSaved } from "./saved";

const links = [
  ["Shop all", "/bales"],
  ["Hoodies", "/bales?category=hoodies"],
  ["Trousers", "/bales?category=trousers"],
  ["Starter bales", "/bales?tier=trial"],
  ["Size & grade guide", "/guide"],
];
export function SiteHeader() {
  const [panel, setPanel] = useState<"menu" | "search" | null>(null);
  const count = useSaved().length;
  const preview = process.env.NEXT_PUBLIC_READ_ONLY_PREVIEW === "true";
  return (
    <header
      className="store-head"
      onKeyDown={(e) => {
        if (e.key === "Escape") setPanel(null);
      }}
    >
      <div className="announce" id="preview">
        <span>
          {preview
            ? "Preview only · Orders and inquiries are off"
            : "See your actual bale on video before dispatch · US, UK & EU delivery"}
        </span>
        <a href="https://realismthrift.com/">
          RealismThrift Wholesale <ArrowUpRight size={14} />
        </a>
      </div>
      <div className="store-nav wrap">
        <button
          className="menu-icon"
          aria-label="Menu"
          aria-expanded={panel === "menu"}
          onClick={() => setPanel(panel === "menu" ? null : "menu")}
        >
          {panel === "menu" ? <X /> : <Menu />}
        </button>
        <Link href="/" className="wordmark" onClick={() => setPanel(null)}>
          <Image src="/realism/mark.webp" width={38} height={38} alt="" />
          <span>
            RealismThrift<small>GLOBAL RETAIL</small>
          </span>
        </Link>
        <nav aria-label="Shop" data-open={panel === "menu"}>
          {links.map(([label, href]) => (
            <Link key={href} href={href} onClick={() => setPanel(null)}>
              {label}
            </Link>
          ))}
          <Link
            className="mobile-bulk"
            href="/checkout"
            onClick={() => setPanel(null)}
          >
            Checkout
          </Link>
          <Link
            className="mobile-bulk"
            href="/bulk"
            onClick={() => setPanel(null)}
          >
            Wholesale · 200 kg+
          </Link>
        </nav>
        <div className="actions">
          <button
            aria-label="Search"
            aria-expanded={panel === "search"}
            onClick={() => setPanel(panel === "search" ? null : "search")}
          >
            {panel === "search" ? <X /> : <Search />}
          </button>
          <Link
            href="/bales?saved=1"
            aria-label={`Saved bales (${count})`}
            onClick={() => setPanel(null)}
          >
            <Heart />
            {count > 0 && <sup>{count}</sup>}
          </Link>
          <Link
            href="/checkout"
            aria-label="Checkout"
            onClick={() => setPanel(null)}
          >
            <ShoppingBag />
          </Link>
        </div>
      </div>
      {panel === "search" && (
        <form action="/bales" role="search" className="shop-search">
          <input
            autoFocus
            type="search"
            name="q"
            aria-label="Search bales"
            placeholder="Search hoodies, denim, cargo…"
            required
          />
          <button>
            Search <Search size={17} />
          </button>
        </form>
      )}
    </header>
  );
}

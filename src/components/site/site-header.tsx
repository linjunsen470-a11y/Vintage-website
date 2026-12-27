"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Heart,
  Lock,
  Menu,
  MessageCircle,
  Search,
  X,
} from "lucide-react";
import { buildWhatsAppUrl } from "@/lib/catalog";
import { useSavedBales } from "@/lib/saved-bales";
import { cn } from "@/lib/utils";

const NAV_LINKS = [
  { href: "/bales", label: "Bale Catalog" },
  { href: "/bulk", label: "200 kg+ Bulk & Credit" },
  { href: "/guide", label: "Sizing & DDP Guide" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const savedBales = useSavedBales();
  const savedCount = savedBales.length;
  const preview = process.env.NEXT_PUBLIC_READ_ONLY_PREVIEW === "true";

  const [openPanel, setOpenPanel] = React.useState<{
    path: string;
    panel: "menu" | "search";
  } | null>(null);

  const activePanel = openPanel?.path === pathname ? openPanel.panel : null;
  const mobileOpen = activePanel === "menu";
  const searchOpen = activePanel === "search";

  const togglePanel = (panel: "menu" | "search") => {
    setOpenPanel((prev) =>
      prev?.path === pathname && prev.panel === panel
        ? null
        : { path: pathname, panel }
    );
  };

  const whatsappUrl = buildWhatsAppUrl(
    "Hi Realism Thrift Global team, I'd like to check current hoodie & trouser bale stock and DDP rates."
  );

  return (
    <header
      className="sticky top-0 z-40 border-b border-rule bg-paper/95 backdrop-blur-xs"
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpenPanel(null);
      }}
    >
      {/* Top Export Utility Strip */}
      <div className="border-b border-rule bg-forest text-paper">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs sm:px-6 lg:px-8">
          <p className="font-measurement">
            {preview
              ? "Read-Only Preview · Orders & Inquiries Disabled · Guangzhou Direct Export"
              : "Guangzhou Direct Floor · Air DDP 8–12d / Sea-Truck DDP 20–35d · Pre-Shipment Video"}
          </p>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 underline underline-offset-4 hover:opacity-85"
          >
            <MessageCircle className="size-3.5" aria-hidden="true" />
            <span>Factory Desk on WhatsApp</span>
          </a>
        </div>
      </div>

      {/* Main Navigation Bar */}
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="group flex flex-col focus-visible:outline-2 focus-visible:outline-forest"
          onClick={() => setOpenPanel(null)}
        >
          <span className="font-serif text-xl font-medium tracking-tight text-ink sm:text-2xl">
            Realism Thrift Global
          </span>
          <span className="font-measurement text-[11px] text-ink-muted">
            Archival Vintage Bale Export · Est. Guangzhou
          </span>
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-7 lg:flex">
          {NAV_LINKS.map((link) => {
            const active =
              pathname === link.href || pathname.startsWith(`${link.href}/`);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "text-sm transition-colors hover:text-forest",
                  active
                    ? "font-medium text-forest underline decoration-forest decoration-1 underline-offset-8"
                    : "text-ink"
                )}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {/* Search Toggle */}
          <button
            type="button"
            aria-label={searchOpen ? "Close bale search" : "Search bales"}
            aria-expanded={searchOpen}
            aria-controls="header-search-panel"
            onClick={() => togglePanel("search")}
            className={cn(
              "inline-flex h-10 w-10 items-center justify-center rounded-[2px] border border-rule bg-paper-ledger text-ink transition-colors hover:border-ink hover:text-forest cursor-pointer",
              searchOpen && "border-forest bg-forest-soft text-forest"
            )}
          >
            {searchOpen ? (
              <X className="size-4" aria-hidden="true" />
            ) : (
              <Search className="size-4" aria-hidden="true" />
            )}
          </button>

          {/* Saved Bales Link */}
          <Link
            href="/bales?saved=1"
            aria-label={`Saved bales (${savedCount})`}
            onClick={() => setOpenPanel(null)}
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-[2px] border border-rule bg-paper-ledger text-ink transition-colors hover:border-ink hover:text-stamp"
          >
            <Heart
              className="size-4"
              fill={savedCount > 0 ? "currentColor" : "none"}
              aria-hidden="true"
            />
            {savedCount > 0 ? (
              <span className="absolute -top-1.5 -right-1.5 inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-forest px-1 font-measurement text-[10px] font-semibold text-paper">
                {savedCount}
              </span>
            ) : null}
          </Link>

          {/* Checkout CTA (Desktop) */}
          <Link
            href="/checkout"
            className="hidden min-h-10 items-center justify-center gap-1.5 rounded-[2px] border border-forest bg-forest px-4 py-2 text-xs font-medium text-paper transition-colors hover:bg-forest-hover sm:inline-flex"
          >
            <Lock className="size-3.5" aria-hidden="true" />
            <span>Bale Checkout</span>
          </Link>

          {/* Mobile Menu Button */}
          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-[2px] border border-rule bg-paper-ledger text-ink lg:hidden cursor-pointer"
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-panel"
            aria-label={mobileOpen ? "Close menu" : "Open navigation menu"}
            onClick={() => togglePanel("menu")}
          >
            {mobileOpen ? (
              <X className="size-5" aria-hidden="true" />
            ) : (
              <Menu className="size-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Expandable Search Bar */}
      {searchOpen ? (
        <div
          id="header-search-panel"
          className="border-t border-rule bg-paper-ledger px-4 py-3.5 sm:px-6 lg:px-8"
        >
          <form
            action="/bales"
            role="search"
            className="mx-auto flex max-w-2xl items-center gap-2"
            onSubmit={() => setOpenPanel(null)}
          >
            <label htmlFor="header-bale-search" className="sr-only">
              Search vintage hoodie and trouser bales
            </label>
            <input
              id="header-bale-search"
              name="q"
              type="search"
              autoFocus
              placeholder="Search hoodies, double-knee, denim, cargo, 18 kg…"
              className="h-11 min-w-0 flex-1 rounded-[2px] border border-ink bg-paper px-3.5 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-forest"
            />
            <button
              type="submit"
              className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[2px] border border-forest bg-forest px-4 text-sm font-medium text-paper transition-colors hover:bg-forest-hover cursor-pointer"
            >
              <Search className="size-4" aria-hidden="true" />
              <span>Search</span>
            </button>
          </form>
        </div>
      ) : null}

      {/* Mobile Navigation Drawer */}
      {mobileOpen ? (
        <nav
          id="mobile-nav-panel"
          aria-label="Mobile navigation"
          className="border-t border-rule bg-paper-ledger px-4 py-4 lg:hidden"
        >
          <ul className="flex flex-col divide-y divide-rule">
            {NAV_LINKS.map((link) => {
              const active =
                pathname === link.href || pathname.startsWith(`${link.href}/`);
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setOpenPanel(null)}
                    className={cn(
                      "block py-3.5 text-base",
                      active ? "font-medium text-forest" : "text-ink"
                    )}
                  >
                    {link.label}
                  </Link>
                </li>
              );
            })}
            <li>
              <Link
                href="/bales?saved=1"
                onClick={() => setOpenPanel(null)}
                className="flex items-center justify-between py-3.5 text-base text-ink"
              >
                <span>Saved Bales</span>
                <span className="font-measurement text-xs text-ink-muted">
                  {savedCount}
                </span>
              </Link>
            </li>
            <li className="flex flex-col gap-2.5 pt-4">
              <Link
                href="/checkout"
                onClick={() => setOpenPanel(null)}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-[2px] bg-forest px-4 py-2.5 text-sm font-medium text-paper"
              >
                <Lock className="size-4" aria-hidden="true" />
                <span>Proceed to Bale Checkout</span>
              </Link>
              <Link
                href="/bales?tier=trial"
                onClick={() => setOpenPanel(null)}
                className="flex min-h-11 w-full items-center justify-center rounded-[2px] border border-ink bg-paper px-4 py-2.5 text-sm font-medium text-ink"
              >
                Browse 15–20 kg Trial Bales
              </Link>
            </li>
          </ul>
        </nav>
      ) : null}
    </header>
  );
}

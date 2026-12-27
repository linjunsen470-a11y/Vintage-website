"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, MessageCircle, X } from "lucide-react";
import { buildWhatsAppUrl } from "@/lib/catalog";
import { cn } from "@/lib/utils";

const NAV_LINKS = [
  { href: "/bales", label: "Bale Catalog" },
  { href: "/bulk", label: "200 kg+ Bulk & Credit" },
  { href: "/guide", label: "Sizing & DDP Guide" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [menuOpenedPath, setMenuOpenedPath] = React.useState<string | null>(
    null
  );
  const mobileOpen = menuOpenedPath === pathname;

  const whatsappUrl = buildWhatsAppUrl(
    "Hi Realism Thrift Global team, I'd like to check current hoodie & trouser bale stock and DDP rates."
  );

  return (
    <header className="sticky top-0 z-40 border-b border-rule bg-paper/95 backdrop-blur-xs">
      <div className="border-b border-rule bg-forest text-paper">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs sm:px-6 lg:px-8">
          <p className="font-measurement">
            Guangzhou Sorting Floor · Direct Export · Air DDP 8–12d / Sea-Truck DDP 20–35d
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

      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="group flex flex-col focus-visible:outline-2 focus-visible:outline-forest"
        >
          <span className="font-serif text-xl font-medium tracking-tight text-ink sm:text-2xl">
            Realism Thrift Global
          </span>
          <span className="font-measurement text-[11px] text-ink-muted">
            Archival Vintage Bale Export · Est. Guangzhou
          </span>
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-7 md:flex">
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

        <div className="hidden items-center gap-3 md:flex">
          <Link
            href="/bales?tier=trial"
            className="inline-flex min-h-10 items-center justify-center rounded-[2px] border border-forest bg-forest px-4 py-2 text-sm font-medium text-paper transition-colors hover:bg-forest-hover"
          >
            Order Trial Bale
          </Link>
        </div>

        <button
          type="button"
          className="inline-flex h-11 w-11 items-center justify-center rounded-[2px] border border-rule bg-paper-ledger text-ink md:hidden"
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav-panel"
          aria-label={mobileOpen ? "Close menu" : "Open navigation menu"}
          onClick={() =>
            setMenuOpenedPath((prev) => (prev === pathname ? null : pathname))
          }
        >
          {mobileOpen ? (
            <X className="size-5" aria-hidden="true" />
          ) : (
            <Menu className="size-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {mobileOpen ? (
        <nav
          id="mobile-nav-panel"
          aria-label="Mobile navigation"
          className="border-t border-rule bg-paper-ledger px-4 py-4 md:hidden"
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
            <li className="pt-4">
              <Link
                href="/bales?tier=trial"
                className="flex min-h-11 w-full items-center justify-center rounded-[2px] bg-forest px-4 py-2.5 text-sm font-medium text-paper"
              >
                Order Trial Bale (15–20 kg)
              </Link>
            </li>
          </ul>
        </nav>
      ) : null}
    </header>
  );
}

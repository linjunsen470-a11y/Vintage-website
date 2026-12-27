import type { Metadata } from "next";
import Link from "next/link";
import { BaleCatalogClient } from "@/components/site/bale-catalog-client";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { listProducts } from "@/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Bale Catalog — 12 Hoodie & Trouser SKUs",
  description:
    "Browse 12 factory-direct vintage hoodie and trouser bales graded by flat US/EU measurements. Compare live Sea-Truck DDP (20–35d) and Air DDP (8–12d) landed cost per piece.",
};

interface BalesPageProps {
  searchParams: Promise<{
    category?: string | string[];
    tier?: string | string[];
    q?: string | string[];
    saved?: string | string[];
  }>;
}

function firstParam(value?: string | string[]): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export default async function BalesPage({ searchParams }: BalesPageProps) {
  const [resolved, { items: activeBales }] = await Promise.all([
    searchParams,
    listProducts(),
  ]);
  const initialCategory = firstParam(resolved.category);
  const initialTier = firstParam(resolved.tier);
  const initialQuery = firstParam(resolved.q)?.trim() ?? "";
  const initialSavedOnly = firstParam(resolved.saved) === "1";

  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      <SiteHeader />

      <main id="main-content" className="flex-1">
        <section className="border-b border-rule bg-paper-raised">
          <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-12">
            <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
              <div className="max-w-2xl">
                <span className="font-measurement text-xs font-medium text-forest">
                  Guangzhou Export Floor · Live Bale Ledger
                </span>
                <h1 className="mt-2 font-serif text-4xl font-medium text-ink sm:text-5xl">
                  {initialSavedOnly
                    ? "Saved vintage bales"
                    : initialQuery
                      ? `Bale search: “${initialQuery}”`
                      : "Vintage hoodie and trouser bale catalog"}
                </h1>
                <p className="mt-3 text-base leading-relaxed text-ink-muted">
                  Twelve active export SKUs across Trial (15–20 kg), Style (25
                  kg), and Standard (45 kg) formats. Switch between Sea-Truck
                  DDP and Air DDP below to compare door-to-door landed cost per
                  piece before opening any bale manifest or proceeding to
                  checkout.
                </p>
              </div>

              <dl className="grid grid-cols-3 divide-x divide-rule border border-rule bg-paper-ledger text-xs">
                <div className="px-4 py-3">
                  <dt className="text-ink-muted">Active SKUs</dt>
                  <dd className="mt-1 font-measurement text-base font-semibold text-ink">
                    {activeBales.length} bales
                  </dd>
                </div>
                <div className="px-4 py-3">
                  <dt className="text-ink-muted">Weight range</dt>
                  <dd className="mt-1 font-measurement text-base font-semibold text-ink">
                    15–45 kg
                  </dd>
                </div>
                <div className="px-4 py-3">
                  <dt className="text-ink-muted">Sizing &amp; duties</dt>
                  <dd className="mt-1 font-measurement text-sm font-semibold text-forest">
                    Flat · DDP
                  </dd>
                </div>
              </dl>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-4 border-t border-rule pt-4 text-xs text-ink-muted">
              <span>
                Need flat pit-to-pit or waist conversion specs?{" "}
                <Link
                  href="/guide"
                  className="font-medium text-forest underline underline-offset-4 hover:opacity-80"
                >
                  Open US/EU Sizing &amp; DDP Guide
                </Link>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Ordering 200 kg+?{" "}
                <Link
                  href="/bulk"
                  className="font-medium text-forest underline underline-offset-4 hover:opacity-80"
                >
                  Apply up to $350 trial bale credit
                </Link>
              </span>
            </div>
          </div>
        </section>

        <section className="py-10 sm:py-12">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <BaleCatalogClient
              key={`${initialCategory ?? "all"}-${initialTier ?? "all"}-${initialQuery}-${initialSavedOnly}`}
              bales={activeBales}
              initialCategory={initialCategory}
              initialTier={initialTier}
              initialQuery={initialQuery}
              initialSavedOnly={initialSavedOnly}
            />
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

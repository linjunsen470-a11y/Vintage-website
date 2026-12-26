import type { Metadata } from "next";
import Link from "next/link";
import {
  CheckSquare,
  MessageCircle,
  PackageCheck,
  Scale,
} from "lucide-react";
import { BulkInquiryForm } from "@/components/site/bulk-inquiry-form";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { buildWhatsAppUrl } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "200 kg+ Bulk Wholesale & Trial Credit",
  description:
    "Factory-direct 200 kg to 1,000 kg+ vintage hoodie and trouser wholesale with custom size-curve tuning, Sea-Truck & Air DDP landed schedules, and up to $350 trial bale credit.",
};

const BULK_TIERS = [
  {
    tier: "200–499 kg",
    format: "4–11 Standard Bales (LCL Sea-Truck or Split Air)",
    hoodiesRate: "$11.20–$12.40 / kg",
    trousersRate: "$11.60–$12.90 / kg",
    customization: "Category split (hoodies/trousers) + era mix",
    leadTime: "3–5 days grading + DDP transit",
  },
  {
    tier: "500–999 kg",
    format: "Palletized Export Load (Sea-Truck DDP)",
    hoodiesRate: "$10.40–$11.50 / kg",
    trousersRate: "$10.80–$11.90 / kg",
    customization: "Custom size-curve bias (e.g. heavy L/XL) + wash palette",
    leadTime: "5–7 days grading + live WhatsApp rack checks",
  },
  {
    tier: "1,000 kg+",
    format: "Multi-Pallet / Dedicated 20 ft Container",
    hoodiesRate: "$9.40–$10.60 / kg",
    trousersRate: "$9.80–$10.95 / kg",
    customization: "Dedicated bench pull, custom SKU tags & retail packing",
    leadTime: "7–12 days floor pull + scheduled container booking",
  },
];

const CUSTOM_MANIFEST_SPECS = [
  {
    title: "Size-curve tuning by flat measurement",
    detail:
      "Request L/XL-heavy boxes for streetwear stores or balanced M/L/XL ratios for general vintage racks — verified with cloth tape on our bench.",
  },
  {
    title: "Category & fabric weighting",
    detail:
      "Split orders cleanly between 420–500 gsm hoodies, sun-faded zips, 12 oz double-knee duck trousers, 90s wide-leg denim, and ripstop cargos.",
  },
  {
    title: "Moisture-sealed export packaging",
    detail:
      "Compressed in breathable double-lined woven poly sacks with steel-free nylon strapping and an internal size tally sheet per bale.",
  },
  {
    title: "Live WhatsApp bench inspections",
    detail:
      "Review pallet scale readings, rack walkthrough clips, and lot codes before customs handoff — every pallet is signed off by your buyer.",
  },
];

export default function BulkPage() {
  const whatsappUrl = buildWhatsAppUrl(
    "Hi Realism Thrift Global export desk, I'd like current 200 kg+ bulk landed DDP pricing and stock availability for vintage hoodies and trousers."
  );

  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      <SiteHeader />

      <main id="main-content" className="flex-1">
        {/* Editorial Header */}
        <section className="border-b border-rule bg-paper-raised">
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
            <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
              <div className="lg:col-span-8">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="stamp-seal">200 kg+ Export Desk</span>
                  <span className="font-measurement text-xs text-ink-muted">
                    100% Trial Bale Credit (Up to $350)
                  </span>
                </div>
                <h1 className="mt-4 font-serif text-4xl font-medium text-ink sm:text-5xl">
                  Wholesale bulk orders and trial-to-bulk credit
                </h1>
                <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink-muted">
                  Scale straight from our Guangzhou sorting floor at pallet and
                  container rates. Every 200 kg+ order includes custom category
                  ratios, flat-laid US/EU sizing sheets, live WhatsApp rack
                  reviews, and full DDP customs clearance to the US, EU, or UK.
                </p>
              </div>

              <div className="lg:col-span-4 lg:flex lg:justify-end">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[2px] border border-forest bg-forest px-6 py-3 text-sm font-medium text-paper transition-colors hover:bg-forest-hover lg:w-auto"
                >
                  <MessageCircle className="size-4" aria-hidden="true" />
                  <span>Message WhatsApp Export Desk</span>
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Landed Rate Tiers Table */}
        <section className="border-b border-rule bg-paper py-12 sm:py-14">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col justify-between gap-3 border-b border-rule pb-5 sm:flex-row sm:items-end">
              <div>
                <h2 className="font-serif text-3xl font-medium text-ink">
                  Reference landed Sea-Truck DDP tiers
                </h2>
                <p className="mt-1.5 max-w-2xl text-sm text-ink-muted">
                  Indicative door-to-door Sea-Truck DDP per-kilogram bands
                  including Guangzhou grading, export packing, ocean/rail
                  freight, customs brokerage, and destination import duties.
                </p>
              </div>
              <span className="font-measurement text-xs text-ink-muted">
                Air DDP split available on request
              </span>
            </div>

            <div
              tabIndex={0}
              role="region"
              aria-labelledby="bulk-tiers-caption"
              className="ledger-table-wrapper mt-6 border border-rule bg-paper-ledger"
            >
              <table className="w-full min-w-[44rem] border-collapse text-left text-sm">
                <caption id="bulk-tiers-caption" className="sr-only">
                  Wholesale bulk landed Sea-Truck DDP rate tiers for 200 to 1,000
                  kilograms and above
                </caption>
                <thead>
                  <tr className="border-b border-rule-strong bg-paper-raised text-xs text-ink">
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Volume tier
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Shipment format
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Hoodies (DDP / kg)
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Trousers (DDP / kg)
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Floor customization
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Prep &amp; dispatch
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {BULK_TIERS.map((row) => (
                    <tr key={row.tier} className="align-top">
                      <th
                        scope="row"
                        className="px-4 py-4 font-measurement text-sm font-semibold text-forest whitespace-nowrap"
                      >
                        {row.tier}
                      </th>
                      <td className="px-4 py-4 text-xs text-ink">
                        {row.format}
                      </td>
                      <td className="px-4 py-4 font-measurement text-xs font-medium text-ink whitespace-nowrap">
                        {row.hoodiesRate}
                      </td>
                      <td className="px-4 py-4 font-measurement text-xs font-medium text-ink whitespace-nowrap">
                        {row.trousersRate}
                      </td>
                      <td className="px-4 py-4 text-xs text-ink-muted">
                        {row.customization}
                      </td>
                      <td className="px-4 py-4 font-measurement text-xs text-ink-muted">
                        {row.leadTime}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="mt-3 text-xs text-ink-muted">
              Final per-kg quotes depend on exact Grade A vs Cream/Grade A mix,
              destination postcode, and current ocean/air space. Submit the form
              below for a firm pro-forma invoice locked for 7 days.
            </p>
          </div>
        </section>

        {/* Trial Order Credit Deduction Ledger + Custom Manifest Specs */}
        <section className="border-b border-rule bg-paper-raised py-12 sm:py-14">
          <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
            <div className="lg:col-span-5">
              <div className="border border-rule-strong bg-paper-ledger p-6">
                <div className="flex items-center justify-between border-b border-rule pb-3">
                  <span className="font-measurement text-xs font-semibold text-ink">
                    SAMPLE CREDIT LEDGER
                  </span>
                  <span className="stamp-seal">100% Credited</span>
                </div>

                <h2 className="mt-4 font-serif text-2xl font-medium text-ink">
                  How your trial bale credit deducts on invoice
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                  First-time wholesale buyers who start with a 15–20 kg trial
                  bale receive 100% of their trial bale value (up to $350) back
                  on their first 200 kg+ order within 90 days.
                </p>

                <dl className="mt-5 divide-y divide-rule border-y border-rule text-sm">
                  <div className="flex items-center justify-between py-3">
                    <dt className="text-ink-muted">
                      Example 250 kg mixed Sea-Truck DDP
                    </dt>
                    <dd className="font-measurement font-medium text-ink">
                      $2,950.00
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-3">
                    <dt className="text-ink-muted">
                      Prior 18 kg trial bale credit (RTG-HD-18A)
                    </dt>
                    <dd className="font-measurement font-semibold text-forest">
                      − $278.00
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-3">
                    <dt className="font-medium text-ink">
                      Net bulk invoice balance (DDP)
                    </dt>
                    <dd className="font-measurement text-base font-semibold text-ink">
                      $2,672.00
                    </dd>
                  </div>
                </dl>

                <p className="mt-4 text-xs leading-relaxed text-ink-muted">
                  Haven&apos;t ordered a trial bale yet?{" "}
                  <Link
                    href="/bales?tier=trial"
                    className="font-medium text-forest underline underline-offset-4 hover:opacity-80"
                  >
                    Start with a 15–20 kg trial bale
                  </Link>{" "}
                  and keep your order number for automatic deduction.
                </p>
              </div>
            </div>

            <div className="lg:col-span-7">
              <h2 className="font-serif text-2xl font-medium text-ink sm:text-3xl">
                Custom manifest and floor pull specifications
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                Every 200 kg+ shipment is pulled to order on our Baiyun District
                floor rather than shipped from blind, unsorted rag sacks.
              </p>

              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                {CUSTOM_MANIFEST_SPECS.map((item) => (
                  <div
                    key={item.title}
                    className="border border-rule bg-paper-ledger p-5"
                  >
                    <div className="flex items-start gap-2.5">
                      <CheckSquare
                        className="mt-0.5 size-4 shrink-0 text-forest"
                        aria-hidden="true"
                      />
                      <div>
                        <h3 className="font-sans text-sm font-semibold text-ink">
                          {item.title}
                        </h3>
                        <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                          {item.detail}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Inquiry Form + Direct Export Desk Sidebar */}
        <section className="bg-paper py-12 sm:py-16">
          <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:items-start lg:px-8">
            <div className="lg:col-span-8">
              <BulkInquiryForm />
            </div>

            <aside className="space-y-5 lg:col-span-4">
              <div className="border border-rule bg-paper-ledger p-6">
                <span className="font-measurement text-xs font-medium text-forest">
                  Direct Floor Contact
                </span>
                <h2 className="mt-2 font-serif text-2xl font-medium text-ink">
                  Talk directly with our Guangzhou export desk
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                  Prefer to inspect current stock racks on a quick WhatsApp
                  video call before locking a 200 kg+ quote? Our floor team
                  answers Monday through Saturday.
                </p>

                <dl className="mt-4 space-y-2.5 border-y border-rule py-4 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="flex items-center gap-1.5 text-ink-muted">
                      <Scale className="size-3.5" aria-hidden="true" />
                      <span>Minimum bulk load</span>
                    </dt>
                    <dd className="font-measurement font-medium text-ink">
                      200 kg (approx. 300–340 pcs)
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="flex items-center gap-1.5 text-ink-muted">
                      <PackageCheck className="size-3.5" aria-hidden="true" />
                      <span>Floor hours (CST)</span>
                    </dt>
                    <dd className="font-measurement font-medium text-ink">
                      Mon–Sat · 09:00–19:30 UTC+8
                    </dd>
                  </div>
                </dl>

                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[2px] border border-forest bg-forest px-4 py-2.5 text-sm font-medium text-paper transition-colors hover:bg-forest-hover"
                >
                  <MessageCircle className="size-4" aria-hidden="true" />
                  <span>Open WhatsApp Export Desk</span>
                </a>
              </div>

              <div className="border border-rule bg-paper-raised p-5">
                <h3 className="font-serif text-lg font-medium text-ink">
                  Inspect how video approval works
                </h3>
                <p className="mt-1.5 text-sm text-ink-muted">
                  Preview a completed lot verification record with scale weight,
                  bench pull notes, and timestamped buyer sign-off.
                </p>
                <Link
                  href="/approve/demo-lot-260408"
                  className="mt-4 inline-flex min-h-10 items-center justify-center rounded-[2px] border border-ink bg-paper-ledger px-4 py-2 text-xs font-medium text-ink hover:bg-paper"
                >
                  View sample approval portal
                </Link>
              </div>
            </aside>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

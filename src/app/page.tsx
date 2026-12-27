import Image from "next/image";
import Link from "next/link";
import {
  Building2,
  ClipboardCheck,
  Ruler,
  Ship,
  Video,
} from "lucide-react";
import { BaleCard } from "@/components/site/bale-card";
import { PaymentBadges } from "@/components/site/payment-badges";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { UnboxingWall } from "@/components/site/unboxing-wall";
import { listProducts } from "@/db";
import { calculateDdpPricing, formatUsd } from "@/lib/catalog";

export const dynamic = "force-dynamic";

const FACTORY_SPECS = [
  {
    icon: Building2,
    title: "Guangzhou Direct Floor",
    detail:
      "Sorted, measured, and compressed in our Baiyun District warehouse with zero middleman markups.",
  },
  {
    icon: Ruler,
    title: "Flat-Laid US/EU Sizing",
    detail:
      "Every hoodie is graded by pit-to-pit width and every trouser by flat waist — Asian neck labels ignored.",
  },
  {
    icon: Ship,
    title: "Door-to-Door DDP Freight",
    detail:
      "Air DDP in 8–12 business days or Sea-Truck DDP in 20–35 calendar days with customs and duties paid.",
  },
  {
    icon: Video,
    title: "Pre-Shipment Video Sign-Off",
    detail:
      "Review an uncut rack pull and floor-scale video of your exact bale via WhatsApp before it dispatches.",
  },
];

const GRADE_TIERS = [
  {
    tier: "Cream / Grade A",
    cleanRatio: "84–90%",
    patinaAllowance: "8–14% natural wash fade",
    minorRepairCap: "≤ 2% light cuff wear",
    flatSizingRange: 'Hoodies 21–28"+ · Trousers W28–W40',
    bestFit: "Brick-and-mortar boutiques, curated Depop/Vinted shops",
  },
  {
    tier: "Grade A",
    cleanRatio: "84–91%",
    patinaAllowance: "8–13% era-correct fade",
    minorRepairCap: "≤ 3% minor stitch/fade",
    flatSizingRange: 'Hoodies 21–28"+ · Hem ≥ 21 cm denim',
    bestFit: "High-turnover vintage stores & weekly market racks",
  },
  {
    tier: "Grade A/B",
    cleanRatio: "72–78%",
    patinaAllowance: "18–22% honest jobsite fade",
    minorRepairCap: "≤ 6% faint marks or fray",
    flatSizingRange: "Heavy 750 g+ thermal workwear & duck canvas",
    bestFit: "Workwear specialists seeking distressed patina margin",
  },
];

const TRIAL_TO_BULK_STEPS = [
  {
    step: "01",
    title: "Order a 15–20 kg trial bale",
    metric: "21–36 pcs · From $258 landed",
    body: "Start with a single hoodie, trouser, or 50/50 split trial bale. Verify our 420–500 gsm cotton weight, flat US/EU sizing accuracy, and door-to-door DDP speed firsthand.",
  },
  {
    step: "02",
    title: "Approve your pre-shipment video",
    metric: "Filmed within 48h · Scale verified",
    body: "Before we strap your export sack, we film your bale on the Guangzhou sorting bench and send a private approval link to your WhatsApp and email. Nothing ships until you sign off.",
  },
  {
    step: "03",
    title: "Request trial credit on 200 kg+ orders",
    metric: "Up to $350 deducted on invoice",
    body: "Ready to scale into pallet or container volume? Quote your trial order number on your first 200 kg+ bulk shipment and we’ll verify eligibility for up to $350 in credit.",
  },
];

export default async function HomePage() {
  const { items: activeBales } = await listProducts();
  const featuredBales = activeBales.filter((bale) => bale.featured);
  const lowestSeaPerPiece = activeBales.reduce((min, bale) => {
    const sea = calculateDdpPricing(bale, "sea_truck_ddp", "US", 1);
    return Math.min(min, sea.landedPerPieceAvgUsd);
  }, Number.POSITIVE_INFINITY);
  const lowestSeaDisplay = Number.isFinite(lowestSeaPerPiece)
    ? `${formatUsd(lowestSeaPerPiece, 2)}+/pc`
    : "$6.83+/pc";

  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      <SiteHeader />

      <main id="main-content" className="flex-1">
        {/* Asymmetric Archival Editorial Hero */}
        <section className="border-b border-rule bg-paper">
          <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:items-start lg:gap-12 lg:px-8 lg:py-16">
            <div className="lg:col-span-7">
              <div className="flex flex-wrap items-center gap-3">
                <span className="stamp-seal">Baiyun Floor · Direct Export</span>
                <span className="font-measurement text-xs text-ink-muted">
                  {activeBales.length} Active Hoodie &amp; Trouser Bale SKUs
                </span>
              </div>

              <h1 className="mt-5 max-w-2xl font-serif text-4xl leading-[1.08] font-medium text-ink sm:text-5xl lg:text-[3.5rem]">
                Factory-direct vintage hoodies and trousers, graded flat in
                Guangzhou.
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-ink-muted sm:text-lg">
                Realism Thrift Global supplies independent US, EU, and UK
                vintage shops straight from our Mainland China sorting floor.
                Start with a 15–20 kg trial bale, verify every piece on video
                before shipment, and ship door-to-door DDP with duties paid.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <Link
                  href="/bales?tier=trial"
                  className="inline-flex min-h-12 items-center justify-center rounded-[2px] border border-forest bg-forest px-6 py-3 text-sm font-medium text-paper transition-colors hover:bg-forest-hover"
                >
                  Order a 15–20 kg trial bale
                </Link>
                <Link
                  href="/bulk"
                  className="inline-flex min-h-12 items-center justify-center rounded-[2px] border border-ink bg-transparent px-6 py-3 text-sm font-medium text-ink transition-colors hover:bg-paper-raised"
                >
                  200 kg+ bulk &amp; trial credit
                </Link>
              </div>

              <dl className="mt-10 grid grid-cols-2 gap-4 border-t border-rule pt-6 sm:grid-cols-4">
                <div>
                  <dt className="text-xs text-ink-muted">Trial entry</dt>
                  <dd className="mt-1 font-measurement text-base font-semibold text-ink">
                    15–20 kg
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-muted">Sea-Truck DDP</dt>
                  <dd className="mt-1 font-measurement text-base font-semibold text-ink">
                    {lowestSeaDisplay}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-muted">Air DDP transit</dt>
                  <dd className="mt-1 font-measurement text-base font-semibold text-ink">
                    8–12 days
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-muted">Bulk credit</dt>
                  <dd className="mt-1 font-measurement text-base font-semibold text-forest">
                    Up to $350
                  </dd>
                </div>
              </dl>
            </div>

            <div className="lg:col-span-5">
              <div className="border border-rule-strong bg-paper-ledger">
                <div className="flex items-center justify-between border-b border-rule px-4 py-2.5">
                  <span className="font-measurement text-xs font-medium text-ink">
                    MANIFEST SHEET · LOT #26-0408
                  </span>
                  <span className="font-measurement text-xs text-forest">
                    EXPORT READY
                  </span>
                </div>

                <div className="border-b border-rule bg-paper-raised">
                  <Image
                    src="/images/hero-bale-warehouse.jpg"
                    alt="Graded vintage hoodie and trouser bales stacked on the Realism Thrift Global export floor in Guangzhou"
                    width={1152}
                    height={864}
                    priority
                    className="aspect-[4/3] w-full object-cover"
                  />
                </div>

                <dl className="grid grid-cols-2 divide-x divide-y divide-rule text-xs">
                  <div className="p-3.5">
                    <dt className="text-ink-muted">Floor scale check</dt>
                    <dd className="mt-1 font-measurement font-medium text-ink">
                      15 / 18 / 20 / 25 / 45 kg
                    </dd>
                  </div>
                  <div className="p-3.5">
                    <dt className="text-ink-muted">Sizing standard</dt>
                    <dd className="mt-1 font-measurement font-medium text-ink">
                      Flat pit-to-pit &amp; waist
                    </dd>
                  </div>
                  <div className="p-3.5">
                    <dt className="text-ink-muted">Customs incoterm</dt>
                    <dd className="mt-1 font-measurement font-medium text-ink">
                      DDP · US / EU / UK
                    </dd>
                  </div>
                  <div className="p-3.5">
                    <dt className="text-ink-muted">Dispatch release</dt>
                    <dd className="mt-1 font-measurement font-medium text-forest">
                      Buyer video sign-off
                    </dd>
                  </div>
                </dl>

                <div className="border-t border-rule bg-paper-raised px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-measurement text-[11px] text-ink-muted">
                      SSL · Oceanpayment Ready
                    </span>
                    <PaymentBadges size="sm" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Trust & Transparency Ledger Bar */}
        <section
          aria-label="Factory sourcing and logistics specifications"
          className="border-b border-rule bg-paper-raised"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <ul className="grid divide-y divide-rule sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
              {FACTORY_SPECS.map((spec) => {
                const Icon = spec.icon;
                return (
                  <li key={spec.title} className="py-6 sm:px-5 lg:first:pl-0 lg:last:pr-0">
                    <div className="flex items-center gap-2.5 text-forest">
                      <Icon className="size-4 shrink-0" aria-hidden="true" />
                      <h2 className="font-sans text-sm font-semibold text-ink">
                        {spec.title}
                      </h2>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                      {spec.detail}
                    </p>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        {/* Featured Bales Grid */}
        <section className="border-b border-rule bg-paper py-14 sm:py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col justify-between gap-4 border-b border-rule pb-6 sm:flex-row sm:items-end">
              <div>
                <h2 className="font-serif text-3xl font-medium text-ink sm:text-4xl">
                  Featured hoodie and trouser bales
                </h2>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted sm:text-base">
                  Every listing below shows real landed cost per piece for both
                  Sea-Truck DDP (20–35 days) and Air DDP (8–12 days) to the US,
                  EU, and UK.
                </p>
              </div>
              <Link
                href="/bales"
                className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-[2px] border border-ink bg-paper-ledger px-5 py-2.5 text-sm font-medium text-ink transition-colors hover:border-forest hover:bg-forest hover:text-paper"
              >
                View all {activeBales.length} bales
              </Link>
            </div>

            <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {featuredBales.map((bale) => (
                <BaleCard key={bale.id} bale={bale} shippingMethod="sea_truck_ddp" />
              ))}
            </div>
          </div>
        </section>

        {/* Transparent Grading & Flat-Laid Measurement Comparison */}
        <section className="border-b border-rule bg-paper-raised py-14 sm:py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
              <div className="lg:col-span-5">
                <h2 className="font-serif text-3xl font-medium text-ink sm:text-4xl">
                  Measured flat on the bench, never guessed by neck tags
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-ink-muted sm:text-base">
                  Vintage cotton shrinks over thirty years and Asian-market tags
                  run one to two sizes small. Our graders lay hoodies and
                  trousers flat under cloth tape so every bale hits true US and
                  EU rack sizes.
                </p>

                <figure className="mt-6 border border-rule bg-paper-ledger">
                  <Image
                    src="/images/grading-flatlay-measure.jpg"
                    alt="Flat-laid heavyweight vintage hoodie measured pit-to-pit with cloth tape on our grading bench"
                    width={1152}
                    height={864}
                    className="aspect-[4/3] w-full object-cover"
                  />
                  <figcaption className="border-t border-rule px-4 py-3 font-measurement text-xs text-ink-muted">
                    Bench protocol: Pit-to-pit seam width for tops · Buttoned
                    flat waist × 2 &amp; leg opening hem for trousers
                  </figcaption>
                </figure>

                <div className="mt-5">
                  <Link
                    href="/guide"
                    className="inline-flex min-h-11 items-center justify-center rounded-[2px] border border-ink bg-paper-ledger px-5 py-2.5 text-sm font-medium text-ink transition-colors hover:border-forest hover:bg-forest hover:text-paper"
                  >
                    Read US/EU sizing &amp; DDP guide
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-7">
                <div className="border border-rule bg-paper-ledger p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-4">
                    <div className="flex items-center gap-2">
                      <ClipboardCheck
                        className="size-4 text-forest"
                        aria-hidden="true"
                      />
                      <h3 className="font-serif text-xl font-medium text-ink">
                        Honest grade &amp; measurement ledger
                      </h3>
                    </div>
                    <span className="font-measurement text-xs text-ink-muted">
                      Disclosed before baling
                    </span>
                  </div>

                  <div
                    tabIndex={0}
                    role="region"
                    aria-labelledby="home-grading-table-caption"
                    className="ledger-table-wrapper mt-4"
                  >
                    <table className="w-full min-w-[34rem] border-collapse text-left text-sm">
                      <caption
                        id="home-grading-table-caption"
                        className="sr-only"
                      >
                        Comparison of Cream / Grade A, Grade A, and Grade A/B
                        vintage bale condition tolerances and flat-laid sizing
                        ranges
                      </caption>
                      <thead>
                        <tr className="border-b border-rule-strong bg-paper-raised text-xs text-ink">
                          <th scope="col" className="px-3 py-2.5 font-semibold">
                            Grade tier
                          </th>
                          <th scope="col" className="px-3 py-2.5 font-semibold">
                            Clean Grade A
                          </th>
                          <th scope="col" className="px-3 py-2.5 font-semibold">
                            Vintage patina
                          </th>
                          <th scope="col" className="px-3 py-2.5 font-semibold">
                            Minor wear cap
                          </th>
                          <th scope="col" className="px-3 py-2.5 font-semibold">
                            Flat measurement spec
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-rule">
                        {GRADE_TIERS.map((row) => (
                          <tr key={row.tier} className="align-top">
                            <th
                              scope="row"
                              className="px-3 py-3.5 font-medium text-ink whitespace-nowrap"
                            >
                              {row.tier}
                            </th>
                            <td className="px-3 py-3.5 font-measurement text-xs font-medium text-forest whitespace-nowrap">
                              {row.cleanRatio}
                            </td>
                            <td className="px-3 py-3.5 text-xs text-ink-muted">
                              {row.patinaAllowance}
                            </td>
                            <td className="px-3 py-3.5 font-measurement text-xs text-ink">
                              {row.minorRepairCap}
                            </td>
                            <td className="px-3 py-3.5 font-measurement text-xs text-ink">
                              {row.flatSizingRange}
                              <p className="mt-1 font-sans text-xs text-ink-muted">
                                {row.bestFit}
                              </p>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <p className="mt-4 border-t border-rule pt-3 text-xs leading-relaxed text-ink-muted">
                    Zero structural blowouts, broken zipper sliders, or heavy
                    oil/paint rejects pass our bench. Every bale includes a
                    hand-tallied size breakdown sheet sealed inside the sack.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Unboxing Evidence Wall */}
        <section className="border-b border-rule bg-paper py-14 sm:py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl border-b border-rule pb-6">
              <h2 className="font-serif text-3xl font-medium text-ink sm:text-4xl">
                Recent floor unboxing evidence
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted sm:text-base">
                Inspect real lots weighed, counted, and filmed on our Guangzhou
                bench prior to US, EU, and UK dispatch. Select any lot to open
                the full inspection record.
              </p>
            </div>

            <div className="mt-8">
              <UnboxingWall />
            </div>
          </div>
        </section>

        {/* Trial-to-Bulk Credit Pathway */}
        <section className="bg-paper-raised py-14 sm:py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col justify-between gap-4 border-b border-rule pb-6 md:flex-row md:items-end">
              <div className="max-w-2xl">
                <h2 className="font-serif text-3xl font-medium text-ink sm:text-4xl">
                  Test one 15–20 kg trial bale, then request bulk credit
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted sm:text-base">
                  We built a low-risk path from first sample to container
                  replenishment so you never commit wholesale capital on trust
                  alone.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/bulk"
                  className="inline-flex min-h-11 items-center justify-center rounded-[2px] border border-forest bg-forest px-5 py-2.5 text-sm font-medium text-paper transition-colors hover:bg-forest-hover"
                >
                  Request trial credit on 200 kg+ bulk
                </Link>
                <Link
                  href="/bales?tier=trial"
                  className="inline-flex min-h-11 items-center justify-center rounded-[2px] border border-ink bg-paper-ledger px-5 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-paper"
                >
                  Browse trial bales
                </Link>
              </div>
            </div>

            <ol className="mt-8 grid gap-6 md:grid-cols-3">
              {TRIAL_TO_BULK_STEPS.map((item) => (
                <li
                  key={item.step}
                  className="flex flex-col border border-rule bg-paper-ledger p-6"
                >
                  <div className="flex items-baseline justify-between border-b border-rule pb-3">
                    <span className="font-measurement text-lg font-semibold text-forest">
                      Step {item.step}
                    </span>
                    <span className="font-measurement text-xs text-ink-muted">
                      {item.metric}
                    </span>
                  </div>
                  <h3 className="mt-4 font-serif text-2xl leading-snug font-medium text-ink">
                    {item.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-ink-muted">
                    {item.body}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

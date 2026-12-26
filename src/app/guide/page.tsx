import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  CheckSquare,
  ChevronDown,
  Plane,
  Ruler,
  ShieldCheck,
  Ship,
  Video,
} from "lucide-react";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";

export const metadata: Metadata = {
  title: "US/EU Flat-Laid Sizing & DDP Customs Guide",
  description:
    "How Realism Thrift Global measures vintage hoodies (pit-to-pit) and trousers (flat waist & leg opening), compares Air DDP (8–12d) vs Sea-Truck DDP (20–35d), and runs pre-shipment video approval.",
};

const HOODIE_SIZE_CHART = [
  {
    usEuSize: "S",
    pitToPitIn: '21.0–22.0"',
    pitToPitCm: "53–56 cm",
    backLength: '25.5–26.5" (65–67 cm)',
    asianTagNote: "Often tagged Asian M / L",
  },
  {
    usEuSize: "M",
    pitToPitIn: '22.5–23.5"',
    pitToPitCm: "57–60 cm",
    backLength: '26.5–27.5" (67–70 cm)',
    asianTagNote: "Often tagged Asian L / XL",
  },
  {
    usEuSize: "L",
    pitToPitIn: '24.0–25.5"',
    pitToPitCm: "61–65 cm",
    backLength: '27.5–28.5" (70–72 cm)',
    asianTagNote: "Often tagged Asian XL / 2XL",
  },
  {
    usEuSize: "XL",
    pitToPitIn: '26.0–27.5"',
    pitToPitCm: "66–70 cm",
    backLength: '28.5–30.0" (72–76 cm)',
    asianTagNote: "Often tagged Asian 2XL / 3XL",
  },
  {
    usEuSize: "XXL",
    pitToPitIn: '28.0"+',
    pitToPitCm: "71+ cm",
    backLength: '30.0"+ (76+ cm)',
    asianTagNote: "Oversized / Big & Tall pull",
  },
];

const TROUSER_SIZE_CHART = [
  {
    usWaist: "W28–W30",
    euTag: "EU 44–46",
    flatWaistIn: '14.0–15.0" (×2)',
    flatWaistCm: "35.5–38.0 cm (×2)",
    hemOpening: '≥ 8.2" (21 cm) relaxed/wide',
  },
  {
    usWaist: "W31–W33",
    euTag: "EU 48–50",
    flatWaistIn: '15.5–16.5" (×2)',
    flatWaistCm: "39.5–42.0 cm (×2)",
    hemOpening: '≥ 8.5" (21.5 cm) relaxed/wide',
  },
  {
    usWaist: "W34–W36",
    euTag: "EU 50–52",
    flatWaistIn: '17.0–18.0" (×2)',
    flatWaistCm: "43.0–46.0 cm (×2)",
    hemOpening: '≥ 8.8" (22.5 cm) relaxed/wide',
  },
  {
    usWaist: "W38",
    euTag: "EU 54",
    flatWaistIn: '19.0" (×2)',
    flatWaistCm: "48.0 cm (×2)",
    hemOpening: '≥ 9.0" (23 cm) workwear/baggy',
  },
  {
    usWaist: "W40",
    euTag: "EU 56",
    flatWaistIn: '20.0" (×2)',
    flatWaistCm: "51.0 cm (×2)",
    hemOpening: '≥ 9.2" (23.5 cm) workwear/baggy',
  },
];

const DDP_COMPARISON_ROWS = [
  {
    factor: "Door-to-door transit",
    air: "8–12 business days from approval",
    sea: "20–35 calendar days from approval",
  },
  {
    factor: "Incoterm & duties",
    air: "DDP (Delivered Duty Paid) — import tax, VAT & brokerage included",
    sea: "DDP (Delivered Duty Paid) — import tax, VAT & brokerage included",
  },
  {
    factor: "Customs clearance",
    air: "Commercial air courier + bonded customs broker",
    sea: "Consolidated ocean/rail container + local UPS/DPD/truck final mile",
  },
  {
    factor: "Typical landed $/pc (18–45 kg)",
    air: "$10.30–$17.12 / pc depending on weight & garment density",
    sea: "$6.83–$12.12 / pc — saves $100 to $290 per bale vs Air",
  },
  {
    factor: "Tracking milestones",
    air: "Waybill issued within 48h of video approval; live courier scans",
    sea: "Vessel departure log + local courier handoff scan upon port clearance",
  },
  {
    factor: "Best buyer fit",
    air: "First-time trial bales, seasonal drop restocks, urgent shop launches",
    sea: "45 kg standard bales, margin-focused replenishment, 200 kg+ bulk loads",
  },
];

const VIDEO_WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Order placed with WhatsApp contact",
    detail:
      "Every checkout records your WhatsApp number and email so our Guangzhou bench lead can reach you directly without inbox delays.",
  },
  {
    step: "02",
    title: "Bench pull, flat measurement & scale check",
    detail:
      "Within 48 hours we pull your bale, film the floor scale tare and gross weight, and run spot pit-to-pit or flat waist measurements on camera.",
  },
  {
    step: "03",
    title: "Private approval link sent before strapping",
    detail:
      "You review the inspection footage and lot manifest on your private approval page. Request any swap before we seal and strap the export sack.",
  },
  {
    step: "04",
    title: "Timestamped buyer sign-off & DDP dispatch",
    detail:
      "Once you click Approve for Shipment, we log the approval timestamp against your order, attach your DDP customs label, and dispatch.",
  },
];

const BUYER_FAQS = [
  {
    q: "Will I have to pay surprise customs duties or deal with a customs broker when my bale arrives?",
    a: "No. Both Air DDP (8–12 business days) and Sea-Truck DDP (20–35 calendar days) ship under Delivered Duty Paid terms to the United States, European Union, and United Kingdom. Export declaration, HS classification for used/vintage textiles, destination brokerage, and import duties/VAT are cleared before final-mile delivery to your shop or warehouse.",
  },
  {
    q: "Why do you require a WhatsApp number at checkout and on bulk inquiries?",
    a: "Pre-shipment bench videos and floor rack photos are easiest to review quickly on WhatsApp. If you want a couple of garments swapped before we compress and strap your bale, a two-minute WhatsApp exchange resolves it the same day instead of stalling your dispatch.",
  },
  {
    q: "How do garments look right after opening a compressed export bale?",
    a: "Bales are compressed into moisture-lined woven poly sacks to keep air and ocean volumetric freight affordable. Heavy cotton fleece and denim arrive creased from compression; 24 hours on a rack or a quick garment steam restores full boxy drape and pile loft.",
  },
  {
    q: "What happens if an item slips past grading with a broken zipper or major structural flaw?",
    a: "Every bale lists its exact Grade A / patina / minor-wear tolerance upfront (capped at 1–3% for Grade A and Cream/Grade A). If a bale ever arrives outside its documented spec or missing weight, send photos on WhatsApp within 5 days of delivery and we credit the verified variance on your next bale or refund the difference.",
  },
  {
    q: "How does the 200 kg+ trial bale credit work?",
    a: "Purchase any 15–20 kg trial bale to verify our grading and sizing firsthand. When you place your first 200 kg+ bulk order within 90 days, enter your trial order number on the bulk inquiry form and we deduct 100% of your trial bale value (up to $350) straight from your bulk invoice.",
  },
];

export default function GuidePage() {
  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      <SiteHeader />

      <main id="main-content" className="flex-1">
        {/* Header */}
        <section className="border-b border-rule bg-paper-raised">
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
            <span className="font-measurement text-xs font-medium text-forest">
              Buyer Technical Manual · Sizing, DDP &amp; Video QA
            </span>
            <h1 className="mt-2 max-w-3xl font-serif text-4xl font-medium text-ink sm:text-5xl">
              Measured US/EU sizing and DDP customs guide
            </h1>
            <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink-muted">
              The exact cloth-tape standards our Guangzhou graders use to sort
              hoodies and trousers for Western shops, plus a clear breakdown of
              Air DDP vs Sea-Truck DDP clearance and our pre-shipment video
              sign-off protocol.
            </p>
          </div>
        </section>

        {/* Why Flat-Laid Measurement Matters */}
        <section className="border-b border-rule bg-paper py-12 sm:py-16">
          <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:items-start lg:px-8">
            <div className="lg:col-span-6">
              <div className="flex items-center gap-2 text-forest">
                <Ruler className="size-4" aria-hidden="true" />
                <span className="font-measurement text-xs font-medium">
                  Bench Measurement Standard
                </span>
              </div>
              <h2 className="mt-2 font-serif text-3xl font-medium text-ink">
                Why we ignore Asian neck labels and measure every pull flat
              </h2>
              <div className="mt-4 space-y-3.5 text-sm leading-relaxed text-ink-muted sm:text-base">
                <p>
                  Buyers sourcing vintage wholesale from Asia run into one
                  recurring headache: neck tags lie. A 1990s hoodie tagged
                  &ldquo;XL&rdquo; for the Japanese domestic market frequently
                  measures 21.5 inches pit-to-pit — a snug US Small. Conversely,
                  a washed US Medium box-cut sweatshirt can stretch to 23.5
                  inches across the chest.
                </p>
                <p>
                  To protect your shop&apos;s rack sell-through, our Guangzhou
                  sorting floor grades exclusively by{" "}
                  <strong className="font-medium text-ink">
                    physical flat-laid cloth-tape measurements
                  </strong>
                  . Hoodies are laid flat and measured seam-to-seam under the
                  armpit (pit-to-pit). Trousers are buttoned flat across the top
                  waistband (doubled for true inch waist) and verified at the
                  leg opening hem so skinny cuts never slip into wide-leg denim
                  or workwear bales.
                </p>
              </div>

              <ul className="mt-5 space-y-2 border-t border-rule pt-4 text-sm text-ink">
                <li className="flex items-start gap-2.5">
                  <CheckSquare
                    className="mt-0.5 size-4 shrink-0 text-forest"
                    aria-hidden="true"
                  />
                  <span>
                    Missing or washed-out neck tags are never guessed — tape
                    determines the final size bucket
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckSquare
                    className="mt-0.5 size-4 shrink-0 text-forest"
                    aria-hidden="true"
                  />
                  <span>
                    Every bale ships with a printed size-tally sheet packed
                    inside the woven sack
                  </span>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-6">
              <figure className="border border-rule-strong bg-paper-ledger">
                <Image
                  src="/images/grading-flatlay-measure.jpg"
                  alt="Cloth measuring tape stretched across the flat chest of a heavyweight vintage cotton hoodie on our grading table"
                  width={1152}
                  height={864}
                  className="aspect-[4/3] w-full object-cover"
                />
                <figcaption className="border-t border-rule px-4 py-3 font-measurement text-xs text-ink-muted">
                  Flat-laid check: Seam-to-seam pit-to-pit width (1 inch below
                  armhole) and top-edge flat waistband × 2
                </figcaption>
              </figure>
            </div>
          </div>

          {/* Responsive Conversion Tables */}
          <div className="mx-auto mt-12 max-w-7xl space-y-10 px-4 sm:px-6 lg:px-8">
            <div className="border border-rule bg-paper-ledger p-5 sm:p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule pb-4">
                <h3 className="font-serif text-2xl font-medium text-ink">
                  Heavyweight hoodie flat-laid conversion chart (S–XXL)
                </h3>
                <span className="font-measurement text-xs text-ink-muted">
                  Measured flat across chest, 2.5 cm below armhole
                </span>
              </div>

              <div
                tabIndex={0}
                role="region"
                aria-labelledby="hoodie-size-caption"
                className="ledger-table-wrapper mt-4"
              >
                <table className="w-full min-w-[38rem] border-collapse text-left text-sm">
                  <caption id="hoodie-size-caption" className="sr-only">
                    US and EU vintage hoodie size conversion chart showing flat
                    pit-to-pit widths in inches and centimeters, back lengths,
                    and Asian tag equivalents
                  </caption>
                  <thead>
                    <tr className="border-b border-rule-strong bg-paper-raised text-xs text-ink">
                      <th scope="col" className="px-3.5 py-2.5 font-semibold">
                        Assigned US/EU size
                      </th>
                      <th scope="col" className="px-3.5 py-2.5 font-semibold">
                        Flat pit-to-pit (in)
                      </th>
                      <th scope="col" className="px-3.5 py-2.5 font-semibold">
                        Flat pit-to-pit (cm)
                      </th>
                      <th scope="col" className="px-3.5 py-2.5 font-semibold">
                        Typical back length
                      </th>
                      <th scope="col" className="px-3.5 py-2.5 font-semibold">
                        Why tag alone misleads
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule">
                    {HOODIE_SIZE_CHART.map((row) => (
                      <tr key={row.usEuSize}>
                        <th
                          scope="row"
                          className="px-3.5 py-3 font-measurement text-sm font-semibold text-forest"
                        >
                          {row.usEuSize}
                        </th>
                        <td className="px-3.5 py-3 font-measurement text-xs font-medium text-ink">
                          {row.pitToPitIn}
                        </td>
                        <td className="px-3.5 py-3 font-measurement text-xs text-ink">
                          {row.pitToPitCm}
                        </td>
                        <td className="px-3.5 py-3 font-measurement text-xs text-ink-muted">
                          {row.backLength}
                        </td>
                        <td className="px-3.5 py-3 text-xs text-ink-muted">
                          {row.asianTagNote}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="border border-rule bg-paper-ledger p-5 sm:p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule pb-4">
                <h3 className="font-serif text-2xl font-medium text-ink">
                  Trouser &amp; vintage denim flat-waist chart (W28–W40)
                </h3>
                <span className="font-measurement text-xs text-ink-muted">
                  Buttoned flat waist × 2 · Leg opening measured across hem
                </span>
              </div>

              <div
                tabIndex={0}
                role="region"
                aria-labelledby="trouser-size-caption"
                className="ledger-table-wrapper mt-4"
              >
                <table className="w-full min-w-[38rem] border-collapse text-left text-sm">
                  <caption id="trouser-size-caption" className="sr-only">
                    US and EU vintage trouser size conversion chart showing W28
                    to W40 waist measurements in inches and centimeters and
                    minimum leg openings
                  </caption>
                  <thead>
                    <tr className="border-b border-rule-strong bg-paper-raised text-xs text-ink">
                      <th scope="col" className="px-3.5 py-2.5 font-semibold">
                        Assigned US waist
                      </th>
                      <th scope="col" className="px-3.5 py-2.5 font-semibold">
                        EU equivalent
                      </th>
                      <th scope="col" className="px-3.5 py-2.5 font-semibold">
                        Flat waist across (in)
                      </th>
                      <th scope="col" className="px-3.5 py-2.5 font-semibold">
                        Flat waist across (cm)
                      </th>
                      <th scope="col" className="px-3.5 py-2.5 font-semibold">
                        Min. hem leg opening
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule">
                    {TROUSER_SIZE_CHART.map((row) => (
                      <tr key={row.usWaist}>
                        <th
                          scope="row"
                          className="px-3.5 py-3 font-measurement text-sm font-semibold text-forest"
                        >
                          {row.usWaist}
                        </th>
                        <td className="px-3.5 py-3 font-measurement text-xs text-ink">
                          {row.euTag}
                        </td>
                        <td className="px-3.5 py-3 font-measurement text-xs font-medium text-ink">
                          {row.flatWaistIn}
                        </td>
                        <td className="px-3.5 py-3 font-measurement text-xs text-ink">
                          {row.flatWaistCm}
                        </td>
                        <td className="px-3.5 py-3 font-measurement text-xs text-ink-muted">
                          {row.hemOpening}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        {/* Air DDP vs Sea-Truck DDP Customs Table */}
        <section className="border-b border-rule bg-paper-raised py-12 sm:py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <div className="flex items-center gap-2 text-forest">
                <ShieldCheck className="size-4" aria-hidden="true" />
                <span className="font-measurement text-xs font-medium">
                  Delivered Duty Paid Logistics
                </span>
              </div>
              <h2 className="mt-2 font-serif text-3xl font-medium text-ink sm:text-4xl">
                Air DDP (8–12 days) vs Sea-Truck DDP (20–35 days)
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted sm:text-base">
                Both freight lanes clear customs and settle destination duties
                before final-mile courier delivery. Choose speed for sample
                testing or sea-truck consolidation to maximize rack margin.
              </p>
            </div>

            <div
              tabIndex={0}
              role="region"
              aria-labelledby="ddp-comparison-caption"
              className="ledger-table-wrapper mt-6 border border-rule bg-paper-ledger"
            >
              <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
                <caption id="ddp-comparison-caption" className="sr-only">
                  Comparison of Air DDP and Sea-Truck DDP transit times, customs
                  incoterms, duties, tracking, and landed piece costs
                </caption>
                <thead>
                  <tr className="border-b border-rule-strong bg-paper text-xs text-ink">
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Logistics factor
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      <span className="inline-flex items-center gap-1.5">
                        <Plane className="size-3.5 text-forest" aria-hidden="true" />
                        <span>Air DDP (8–12 business days)</span>
                      </span>
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      <span className="inline-flex items-center gap-1.5">
                        <Ship className="size-3.5 text-forest" aria-hidden="true" />
                        <span>Sea-Truck DDP (20–35 calendar days)</span>
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {DDP_COMPARISON_ROWS.map((row) => (
                    <tr key={row.factor} className="align-top">
                      <th
                        scope="row"
                        className="px-4 py-3.5 text-xs font-semibold text-ink whitespace-nowrap"
                      >
                        {row.factor}
                      </th>
                      <td className="px-4 py-3.5 text-xs leading-relaxed text-ink-muted">
                        {row.air}
                      </td>
                      <td className="px-4 py-3.5 text-xs leading-relaxed text-ink">
                        {row.sea}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Pre-Shipment Video Sign-Off Workflow */}
        <section className="border-b border-rule bg-paper py-12 sm:py-16">
          <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:items-start lg:px-8">
            <div className="lg:col-span-7">
              <div className="flex items-center gap-2 text-forest">
                <Video className="size-4" aria-hidden="true" />
                <span className="font-measurement text-xs font-medium">
                  Pre-Shipment Verification Protocol
                </span>
              </div>
              <h2 className="mt-2 font-serif text-3xl font-medium text-ink sm:text-4xl">
                Every bale requires your video sign-off before export
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted sm:text-base">
                Instead of hoping a blind overseas shipment matches the listing
                photos, you review your actual lot on video and log an explicit
                release approval.
              </p>

              <ol className="mt-6 space-y-4">
                {VIDEO_WORKFLOW_STEPS.map((item) => (
                  <li
                    key={item.step}
                    className="flex gap-4 border border-rule bg-paper-ledger p-4"
                  >
                    <span className="font-measurement text-sm font-semibold text-forest">
                      {item.step}
                    </span>
                    <div>
                      <h3 className="font-sans text-sm font-semibold text-ink">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-sm leading-relaxed text-ink-muted">
                        {item.detail}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            <div className="lg:col-span-5">
              <div className="border border-rule-strong bg-paper-ledger">
                <div className="flex items-center justify-between border-b border-rule px-4 py-2.5">
                  <span className="stamp-seal">DEMO LOT #26-0408</span>
                  <span className="font-measurement text-xs text-ink-muted">
                    18.2 kg · 30 pcs
                  </span>
                </div>
                <Image
                  src="/images/inspection-video-still.jpg"
                  alt="Pre-shipment video inspection rack review on our Guangzhou sorting floor"
                  width={1344}
                  height={756}
                  className="aspect-video w-full object-cover border-b border-rule"
                />
                <div className="p-5">
                  <h3 className="font-serif text-xl font-medium text-ink">
                    Inspect a live buyer approval portal
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                    Walk through the exact sign-off screen buyers receive via
                    WhatsApp and email, complete with scale verification, lot
                    manifest, and timestamped approval audit.
                  </p>
                  <div className="mt-5 flex flex-wrap gap-3">
                    <Link
                      href="/approve/demo-lot-260408"
                      className="inline-flex min-h-11 items-center justify-center rounded-[2px] border border-forest bg-forest px-5 py-2.5 text-sm font-medium text-paper transition-colors hover:bg-forest-hover"
                    >
                      Open sample approval portal
                    </Link>
                    <Link
                      href="/bales?tier=trial"
                      className="inline-flex min-h-11 items-center justify-center rounded-[2px] border border-ink bg-transparent px-4 py-2.5 text-sm font-medium text-ink hover:bg-paper-raised"
                    >
                      Order a trial bale
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Buyer FAQ */}
        <section className="bg-paper-raised py-12 sm:py-16">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
            <h2 className="font-serif text-3xl font-medium text-ink">
              Buyer frequently asked questions
            </h2>
            <p className="mt-2 text-sm text-ink-muted">
              Straight answers on customs duties, grading tolerances, bale
              compression, and wholesale credit.
            </p>

            <div className="mt-6 divide-y divide-rule border-y border-rule bg-paper-ledger">
              {BUYER_FAQS.map((faq) => (
                <details key={faq.q} className="group px-5 py-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-sans text-sm font-semibold text-ink sm:text-base">
                    <span>{faq.q}</span>
                    <ChevronDown
                      className="size-4 shrink-0 text-ink-muted transition-transform group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </summary>
                  <p className="mt-3 pr-6 text-sm leading-relaxed text-ink-muted">
                    {faq.a}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

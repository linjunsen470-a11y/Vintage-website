import * as React from "react";
import { CheckCircle2, Ruler, ShieldAlert } from "lucide-react";
import type {
  BaleCategory,
  GradeBreakdown,
  SizeDistributionBucket,
} from "@/lib/catalog";

export interface SizeDistributionCardProps {
  skuCode: string;
  category: BaleCategory;
  weightKg: number;
  pieceCountMin: number;
  pieceCountMax: number;
  sizeDistribution: SizeDistributionBucket[];
  gradeBreakdown: GradeBreakdown;
}

function estimateBucketPieces(
  percent: number,
  minTotal: number,
  maxTotal: number
): string {
  const low = Math.max(1, Math.round((minTotal * percent) / 100));
  const high = Math.max(low, Math.round((maxTotal * percent) / 100));
  return low === high ? `~${low} pcs` : `${low}–${high} pcs`;
}

export function SizeDistributionCard({
  skuCode,
  category,
  weightKg,
  pieceCountMin,
  pieceCountMax,
  sizeDistribution,
  gradeBreakdown,
}: SizeDistributionCardProps) {
  const maxPct = Math.max(...sizeDistribution.map((b) => b.percent), 1);
  const tableCaptionId = `size-ledger-caption-${skuCode.toLowerCase()}`;
  const measureAxis =
    category === "trousers"
      ? "Flat waist (×2) & leg opening"
      : category === "mixed"
        ? "Pit-to-pit chest / flat waist"
        : "Pit-to-pit flat chest width";

  return (
    <section
      aria-labelledby={`sizing-heading-${skuCode.toLowerCase()}`}
      className="rounded-[2px] border border-rule bg-paper-ledger"
    >
      {/* Card Header */}
      <div className="border-b border-rule px-5 py-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2
            id={`sizing-heading-${skuCode.toLowerCase()}`}
            className="font-serif text-2xl font-medium text-ink"
          >
            Measured US/EU Size Curve &amp; Grade Split
          </h2>
          <span className="font-measurement text-xs text-ink-muted">
            {skuCode} · {weightKg} kg ({pieceCountMin}–{pieceCountMax} pcs)
          </span>
        </div>

        {/* Explicit Guangzhou Bench Flat-Measurement Notice */}
        <div className="mt-3 flex items-start gap-2.5 rounded-[2px] border border-forest/35 bg-forest-soft px-3.5 py-2.5 text-sm text-forest">
          <Ruler className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="leading-snug">
            <strong className="font-semibold">
              Measured flat on our Guangzhou bench — never sorted by Asian neck tags.
            </strong>{" "}
            Every garment is tape-checked for {measureAxis.toLowerCase()} and bucketed to true US/EU shop sizing.
          </p>
        </div>
      </div>

      {/* Visual Bar Chart */}
      <div className="px-5 py-5">
        <div className="flex items-baseline justify-between gap-2 pb-3">
          <h3 className="font-sans text-sm font-semibold text-ink">
            US/EU Shop Size Distribution
          </h3>
          <span className="font-measurement text-xs text-ink-muted">
            Share of lot (%)
          </span>
        </div>

        <ul className="space-y-3" aria-label="Size distribution chart">
          {sizeDistribution.map((bucket) => {
            const isCore =
              bucket.size === "M" || bucket.size === "L" || bucket.size === "XL";
            const relativeWidth = Math.max(
              10,
              Math.round((bucket.percent / maxPct) * 100)
            );
            return (
              <li
                key={bucket.size}
                className="grid grid-cols-12 items-center gap-3 text-sm"
              >
                <div className="col-span-2 flex items-center gap-1.5 font-measurement font-medium text-ink">
                  <span>{bucket.size}</span>
                </div>
                <div className="col-span-7 sm:col-span-8">
                  <div className="h-6 w-full rounded-[2px] border border-rule bg-paper-raised p-0.5">
                    <div
                      className={
                        isCore
                          ? "flex h-full items-center rounded-[1px] bg-forest px-2 font-measurement text-[11px] text-paper"
                          : "flex h-full items-center rounded-[1px] bg-ink-muted px-2 font-measurement text-[11px] text-paper"
                      }
                      style={{ width: `${relativeWidth}%` }}
                    >
                      <span className="sr-only">
                        Size {bucket.size}: {bucket.percent} percent
                      </span>
                    </div>
                  </div>
                </div>
                <div className="col-span-3 text-right font-measurement text-xs text-ink sm:col-span-2">
                  <span className="font-semibold">{bucket.percent}%</span>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Accessible Measurement Ledger Table */}
      <div className="border-t border-rule px-5 py-5">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-sans text-sm font-semibold text-ink">
            Bench Flat-Laid Measurement Ledger
          </h3>
          <span className="font-measurement text-xs text-ink-muted">
            {measureAxis}
          </span>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-labelledby={tableCaptionId}
          className="ledger-table-wrapper rounded-[2px] border border-rule"
        >
          <table className="w-full min-w-[460px] border-collapse text-left text-sm">
            <caption id={tableCaptionId} className="sr-only">
              Flat-laid US/EU size distribution and bench measurements for {skuCode}
            </caption>
            <thead className="border-b border-rule bg-paper-raised text-xs text-ink-muted">
              <tr>
                <th scope="col" className="px-3.5 py-2.5 font-medium">
                  US/EU Size
                </th>
                <th scope="col" className="px-3.5 py-2.5 font-medium">
                  Lot Share
                </th>
                <th scope="col" className="px-3.5 py-2.5 font-medium">
                  Est. Count
                </th>
                <th scope="col" className="px-3.5 py-2.5 font-medium">
                  Flat-Laid Spec (in / cm)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule bg-paper-ledger">
              {sizeDistribution.map((bucket) => (
                <tr key={bucket.size}>
                  <th
                    scope="row"
                    className="px-3.5 py-2.5 font-measurement font-semibold text-ink"
                  >
                    {bucket.size}
                  </th>
                  <td className="px-3.5 py-2.5 font-measurement text-ink">
                    {bucket.percent}%
                  </td>
                  <td className="px-3.5 py-2.5 font-measurement text-ink-muted">
                    {estimateBucketPieces(
                      bucket.percent,
                      pieceCountMin,
                      pieceCountMax
                    )}
                  </td>
                  <td className="px-3.5 py-2.5 font-measurement text-xs text-ink">
                    {bucket.flatSpec}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Grade Breakdown Bar */}
      <div className="border-t border-rule bg-paper-raised/60 px-5 py-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-sans text-sm font-semibold text-ink">
            Honest Grade Breakdown
          </h3>
          <span className="font-measurement text-xs text-ink-muted">
            100% hand-pulled · zero rag filler
          </span>
        </div>

        {/* Stacked Segmented Bar */}
        <div
          className="mt-3 flex h-4 w-full overflow-hidden rounded-[2px] border border-rule bg-paper-ledger"
          role="img"
          aria-label={`Grade breakdown: ${gradeBreakdown.gradeACleanPct}% Grade A Clean, ${gradeBreakdown.vintageFadePatinaPct}% Vintage Fade Patina, ${gradeBreakdown.minorWearRepairablePct}% Minor Wear Repairable`}
        >
          <div
            className="h-full bg-forest"
            style={{ width: `${gradeBreakdown.gradeACleanPct}%` }}
          />
          <div
            className="h-full border-l border-paper-ledger bg-ink-muted"
            style={{ width: `${gradeBreakdown.vintageFadePatinaPct}%` }}
          />
          <div
            className="h-full border-l border-paper-ledger bg-stamp"
            style={{ width: `${gradeBreakdown.minorWearRepairablePct}%` }}
          />
        </div>

        {/* Non-color-only Explicit Legend */}
        <dl className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-[2px] border border-rule bg-paper-ledger p-3">
            <dt className="flex items-center gap-2 text-xs font-medium text-ink">
              <span
                className="inline-block size-2.5 shrink-0 rounded-[1px] bg-forest"
                aria-hidden="true"
              />
              <span>Grade A Clean</span>
            </dt>
            <dd className="mt-1.5 font-measurement text-lg font-semibold text-ink">
              {gradeBreakdown.gradeACleanPct}%
            </dd>
            <dd className="mt-0.5 text-xs text-ink-muted">
              Rack-ready after steam. Intact seams, ribbing, and hardware.
            </dd>
          </div>

          <div className="rounded-[2px] border border-rule bg-paper-ledger p-3">
            <dt className="flex items-center gap-2 text-xs font-medium text-ink">
              <span
                className="inline-block size-2.5 shrink-0 rounded-[1px] bg-ink-muted"
                aria-hidden="true"
              />
              <span>Vintage Fade Patina</span>
            </dt>
            <dd className="mt-1.5 font-measurement text-lg font-semibold text-ink">
              {gradeBreakdown.vintageFadePatinaPct}%
            </dd>
            <dd className="mt-0.5 text-xs text-ink-muted">
              Authentic sun fade, soft print crackle, or gentle whiskering.
            </dd>
          </div>

          <div className="rounded-[2px] border border-rule bg-paper-ledger p-3">
            <dt className="flex items-center gap-2 text-xs font-medium text-ink">
              <span
                className="inline-block size-2.5 shrink-0 rounded-[1px] bg-stamp"
                aria-hidden="true"
              />
              <span>Minor Wear</span>
            </dt>
            <dd className="mt-1.5 font-measurement text-lg font-semibold text-ink">
              {gradeBreakdown.minorWearRepairablePct}%
            </dd>
            <dd className="mt-0.5 text-xs text-ink-muted">
              Pinholes, faint cuff fray, or light marks. No major blowouts.
            </dd>
          </div>
        </dl>

        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="size-3.5 text-forest" aria-hidden="true" />
            Structural tears &amp; broken zippers culled on bench
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldAlert className="size-3.5 text-stamp" aria-hidden="true" />
            Disclosed upfront — verified again on your lot video
          </span>
        </div>
      </div>
    </section>
  );
}

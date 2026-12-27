"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileCheck2,
  Film,
  Globe,
  MessageCircle,
  Monitor,
  Scale,
  ShieldCheck,
} from "lucide-react";
import type {
  ApprovalConfirmResponse,
  ApprovalPortalPayload,
} from "@/lib/api-types";
import { buildWhatsAppUrl, formatUsd } from "@/lib/catalog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export interface ApprovalPortalClientProps {
  token: string;
  initialData?: ApprovalPortalPayload | null;
  isDemo?: boolean;
}

function formatUtcTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "long",
    timeZone: "UTC",
  }).format(date);
}

function shippingMethodLabel(
  method: ApprovalPortalPayload["shippingMethod"]
): string {
  return method === "air_ddp"
    ? "Air DDP Express (8–12 business days)"
    : "Sea-Truck DDP (20–35 calendar days)";
}

export function ApprovalPortalClient({
  token,
  initialData = null,
  isDemo = false,
}: ApprovalPortalClientProps) {
  const [data, setData] = React.useState<ApprovalPortalPayload | null>(
    initialData
  );
  const [loading, setLoading] = React.useState<boolean>(!initialData);
  const [fetchError, setFetchError] = React.useState<string | null>(null);

  const [confirmedChecked, setConfirmedChecked] = React.useState<boolean>(false);
  const [validationError, setValidationError] = React.useState<string | null>(
    null
  );
  const [submitting, setSubmitting] = React.useState<boolean>(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const checkboxRef = React.useRef<HTMLInputElement>(null);
  const receiptRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    let cancelled = false;

    async function loadPortal() {
      try {
        const res = await fetch(
          `/api/approvals/${encodeURIComponent(token)}`,
          {
            method: "GET",
            cache: "no-store",
          }
        );

        if (!res.ok) {
          if (!cancelled && !initialData) {
            const body = (await res.json().catch(() => null)) as {
              error?: string;
            } | null;
            setFetchError(
              body?.error ||
                "Approval certificate not found. Confirm the private link sent to your WhatsApp or email."
            );
          }
          return;
        }

        const payload = (await res.json()) as ApprovalPortalPayload;
        if (!cancelled && payload && payload.orderNumber) {
          setData(payload);
          setFetchError(null);
        }
      } catch {
        if (!cancelled && !initialData) {
          setFetchError(
            "Unable to load your inspection certificate right now. Reload the page or contact our Guangzhou export desk."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadPortal();

    return () => {
      cancelled = true;
    };
  }, [token, initialData]);

  const handleApproveSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    if (submitting || !data) return;

    if (!confirmedChecked) {
      setValidationError(
        "Confirm the inspection statement above before authorizing carrier dispatch."
      );
      checkboxRef.current?.focus();
      return;
    }

    setValidationError(null);
    setSubmitError(null);
    setSubmitting(true);

    try {
      const res = await fetch(`/api/approvals/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmed: true }),
      });

      const body = (await res.json().catch(() => null)) as
        | ApprovalConfirmResponse
        | { error?: string; message?: string }
        | null;

      if (!res.ok || !body || !("approvedAt" in body)) {
        const msg =
          (body && "error" in body && body.error) ||
          (body && "message" in body && body.message) ||
          "Could not record dispatch sign-off. Please retry or message our WhatsApp export desk.";
        setSubmitError(msg);
        return;
      }

      setData((prev) =>
        prev
          ? {
              ...prev,
              orderStatus: body.orderStatus,
              approvedAt: body.approvedAt,
              approvedIp: body.approvedIp,
              approvedUserAgent: body.approvedUserAgent,
            }
          : prev
      );

      requestAnimationFrame(() => {
        receiptRef.current?.focus();
      });
    } catch {
      setSubmitError(
        "Network error while recording your sign-off. Please check your connection and try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="mx-auto max-w-4xl rounded-[2px] border border-rule bg-paper-ledger p-8 text-center"
      >
        <p className="font-serif text-2xl font-medium text-ink">
          Retrieving Export Inspection Certificate...
        </p>
        <p className="mt-2 font-measurement text-xs text-ink-muted">
          Token reference: {token}
        </p>
      </div>
    );
  }

  if (!data || fetchError) {
    const helpWhatsapp = buildWhatsAppUrl(
      `Hi Realism Thrift Global, I need help opening my pre-shipment approval link (token: ${token}).`
    );

    return (
      <div className="mx-auto max-w-2xl rounded-[2px] border border-rule-strong bg-paper-ledger p-8">
        <span className="stamp-seal">
          <AlertCircle className="size-3.5" aria-hidden="true" />
          CERTIFICATE NOT FOUND
        </span>
        <h1 className="mt-4 font-serif text-3xl font-medium text-ink">
          This inspection link could not be matched
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-muted">
          {fetchError ||
            "Private approval links are issued per order. Double-check the URL from your WhatsApp message or confirmation email."}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a
            href={helpWhatsapp}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-2 rounded-[2px] border border-forest bg-forest px-5 py-2.5 text-sm font-medium text-paper transition-colors hover:bg-forest-hover"
          >
            <MessageCircle className="size-4" aria-hidden="true" />
            <span>Message Guangzhou Export Desk</span>
          </a>
          <Link
            href="/approve/demo-lot-260408"
            className="inline-flex min-h-11 items-center gap-2 rounded-[2px] border border-ink bg-paper px-5 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-paper-raised"
          >
            <span>Open Demo Inspection Certificate</span>
          </Link>
        </div>
      </div>
    );
  }

  const isApproved =
    Boolean(data.approvedAt) ||
    data.orderStatus === "approved_to_ship" ||
    data.orderStatus === "shipped";

  const canSignOff =
    !isApproved &&
    data.orderStatus === "video_ready" &&
    Boolean(data.videoUrl);

  const signOffBlockedReason =
    data.orderStatus === "pending_payment"
      ? "Payment has not settled yet. Pre-shipment sign-off unlocks after payment clears and bench inspection footage is uploaded."
      : data.orderStatus === "cancelled"
        ? "This order has been cancelled and can no longer be approved for dispatch."
        : !data.videoUrl || data.orderStatus === "paid_awaiting_video"
          ? "Waiting for our Guangzhou sorting floor to upload your private R2 inspection video before dispatch sign-off opens."
          : null;

  const flagIssueUrl = buildWhatsAppUrl(
    `Hi Realism Thrift Global export desk, I am reviewing Pre-Shipment Certificate ${data.orderNumber} (${data.skuCode}, token ${token}) and want to flag a question before dispatch.`
  );

  const trackingWhatsappUrl = buildWhatsAppUrl(
    `Hi Realism Thrift Global, I just approved dispatch for order ${data.orderNumber} (${data.skuCode}). Please share the carrier waybill once handed over.`
  );

  const scaleWeightDisplay =
    data.lotScaleWeightKg !== null
      ? `${data.lotScaleWeightKg.toFixed(1)} kg verified`
      : `${data.weightKg} kg nominal`;

  const pieceCountDisplay =
    data.pieceCountVerified !== null
      ? `${data.pieceCountVerified} pieces verified`
      : "Count logged on bench recording";

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {isDemo ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-forest/40 bg-forest-soft px-4 py-2.5 text-xs text-forest">
          <span>
            Sample Pre-Shipment Approval Portal — demonstrates how buyers verify
            floor-scale weight, garment grade, and uncut bench footage before
            dispatch.
          </span>
          <Link
            href="/bales"
            className="font-semibold underline underline-offset-4 hover:text-forest-hover"
          >
            Browse live bales
          </Link>
        </div>
      ) : null}

      {/* Archival Export Inspection Certificate Header */}
      <section
        aria-labelledby="certificate-heading"
        className="rounded-[2px] border border-rule-strong bg-paper-ledger"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule bg-paper-raised px-5 py-4 sm:px-6">
          <div>
            <p className="font-measurement text-xs text-ink-muted">
              Guangzhou Export Floor · Private Inspection Certificate
            </p>
            <h1
              id="certificate-heading"
              className="mt-1 font-serif text-2xl font-medium text-ink sm:text-3xl"
            >
              Order {data.orderNumber} — {data.productTitle}
            </h1>
          </div>

          <div className="shrink-0">
            {isApproved ? (
              <span className="inline-flex items-center gap-1.5 rounded-[2px] border-2 border-forest bg-forest-soft px-3 py-1.5 font-measurement text-xs font-semibold text-forest">
                <CheckCircle2 className="size-4" aria-hidden="true" />
                <span>APPROVED &amp; CLEARED TO SHIP</span>
              </span>
            ) : (
              <span className="stamp-seal px-3 py-1.5 text-xs font-semibold">
                <Clock className="size-3.5" aria-hidden="true" />
                <span>AWAITING SIGN-OFF</span>
              </span>
            )}
          </div>
        </div>

        {/* Certificate Spec Ledger */}
        <dl className="grid divide-y divide-rule sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          <div className="px-5 py-4">
            <dt className="text-xs text-ink-muted">SKU &amp; Quantity</dt>
            <dd className="mt-1 font-measurement text-sm font-semibold text-ink">
              {data.skuCode} · {data.quantity}{" "}
              {data.quantity === 1 ? "bale" : "bales"}
            </dd>
            <dd className="mt-0.5 font-measurement text-xs text-ink-muted">
              Total DDP: {formatUsd(data.totalUsd)}
            </dd>
          </div>

          <div className="px-5 py-4">
            <dt className="text-xs text-ink-muted">Verified Scale Weight</dt>
            <dd className="mt-1 flex items-center gap-1.5 font-measurement text-sm font-semibold text-forest">
              <Scale className="size-3.5 shrink-0" aria-hidden="true" />
              <span>{scaleWeightDisplay}</span>
            </dd>
            <dd className="mt-0.5 font-measurement text-xs text-ink-muted">
              Nominal spec: {data.weightKg} kg
            </dd>
          </div>

          <div className="px-5 py-4">
            <dt className="text-xs text-ink-muted">Verified Piece Count</dt>
            <dd className="mt-1 font-measurement text-sm font-semibold text-ink">
              {pieceCountDisplay}
            </dd>
            <dd className="mt-0.5 font-measurement text-xs text-ink-muted">
              {shippingMethodLabel(data.shippingMethod)}
            </dd>
          </div>

          <div className="px-5 py-4">
            <dt className="text-xs text-ink-muted">Buyer &amp; Destination</dt>
            <dd className="mt-1 text-sm font-medium text-ink">
              {data.buyerName}
            </dd>
            <dd className="mt-0.5 font-measurement text-xs text-ink-muted">
              {data.buyerWhatsapp} · {data.destinationRegion}
            </dd>
          </div>
        </dl>
      </section>

      {/* Main Content Grid: Video Player + Sign-Off / Audit Receipt */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Embedded Pre-Shipment Inspection Video + Lot Log */}
        <section
          aria-labelledby="video-evidence-heading"
          className="space-y-4 lg:col-span-7"
        >
          <div className="overflow-hidden rounded-[2px] border border-rule bg-paper-ledger">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule bg-paper-raised px-4 py-3">
              <h2
                id="video-evidence-heading"
                className="flex items-center gap-2 text-sm font-semibold text-ink"
              >
                <Film className="size-4 text-forest" aria-hidden="true" />
                <span>Pre-Shipment Bench Inspection Footage</span>
              </h2>
              <Badge variant={data.videoUrl ? "forest" : "default"}>
                {data.videoUrl
                  ? "Private R2 Stream Ready"
                  : isDemo
                    ? "Demo Inspection Frame"
                    : "Awaiting R2 Upload"}
              </Badge>
            </div>

            <div className="p-4">
              {data.videoUrl ? (
                <video
                  controls
                  poster={data.videoPosterUrl || "/images/inspection-video-still.jpg"}
                  preload="metadata"
                  playsInline
                  className="aspect-video w-full rounded-[2px] border border-rule-strong bg-ink"
                >
                  <source src={data.videoUrl} />
                  Your browser does not support embedded inspection video
                  playback.
                </video>
              ) : (
                <figure className="overflow-hidden rounded-[2px] border border-rule bg-paper-raised">
                  <div className="relative aspect-video w-full overflow-hidden">
                    <Image
                      src={
                        data.videoPosterUrl ||
                        "/images/inspection-video-still.jpg"
                      }
                      alt={`Guangzhou bench inspection studio frame for order ${data.orderNumber}`}
                      width={1280}
                      height={720}
                      priority
                      fetchPriority="high"
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-0 border-t border-rule-strong bg-ink/90 px-4 py-2.5 text-xs text-paper">
                      <p className="font-measurement">
                        {isDemo
                          ? "Sample Factory Bench Frame · Private R2 video streams here once an operator uploads lot footage in /admin"
                          : "Bench video upload pending · Our Guangzhou floor operator will upload your private MP4 clip shortly and ping your WhatsApp"}
                      </p>
                    </div>
                  </div>
                </figure>
              )}

              {/* Lot Inspection Log Notes */}
              <div className="mt-4 rounded-[2px] border border-rule bg-paper p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-2">
                  <h3 className="text-xs font-semibold text-ink">
                    Guangzhou Bench Inspector Log
                  </h3>
                  <span className="font-measurement text-[11px] text-ink-muted">
                    Logged {formatUtcTimestamp(data.createdAt)}
                  </span>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-ink">
                  {data.videoNotes ||
                    "Garments laid flat on the Guangzhou inspection bench, checked for seam and hardware integrity, tape-measured to US/EU shop sizing, and weighed on the calibrated floor scale prior to moisture-lined compression."}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Right: Irreversible Buyer Sign-Off OR Stamped Audit Receipt */}
        <section
          aria-labelledby="signoff-heading"
          className="lg:col-span-5"
        >
          {isApproved && data.approvedAt ? (
            <div
              ref={receiptRef}
              tabIndex={-1}
              role="status"
              aria-live="polite"
              className="rounded-[2px] border-2 border-forest bg-paper-ledger p-5 focus:outline-none"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-4">
                <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-forest bg-forest px-2.5 py-1 font-measurement text-xs font-semibold text-paper">
                  <FileCheck2 className="size-3.5" aria-hidden="true" />
                  <span>APPROVED FOR DISPATCH</span>
                </span>
                <span className="stamp-seal">RECORDED IN LEDGER</span>
              </div>

              <h2
                id="signoff-heading"
                className="mt-4 font-serif text-2xl font-medium text-ink"
              >
                Dispatch Clearance Audit Receipt
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                Your lot is cleared for strapping and carrier handover under{" "}
                {shippingMethodLabel(data.shippingMethod)}. The permanent
                sign-off metadata below is stored against order{" "}
                <span className="font-measurement text-ink">
                  {data.orderNumber}
                </span>
                .
              </p>

              {/* Permanent Audit Metadata */}
              <dl className="mt-4 divide-y divide-rule rounded-[2px] border border-rule bg-paper px-3.5 text-xs">
                <div className="py-2.5">
                  <dt className="flex items-center gap-1.5 text-ink-muted">
                    <Clock className="size-3.5 text-forest" aria-hidden="true" />
                    <span>Recorded UTC Timestamp</span>
                  </dt>
                  <dd className="mt-1 font-measurement text-xs font-semibold text-ink">
                    {formatUtcTimestamp(data.approvedAt)}
                  </dd>
                  <dd className="mt-0.5 font-measurement text-[11px] text-ink-muted">
                    ISO: {data.approvedAt}
                  </dd>
                </div>

                <div className="py-2.5">
                  <dt className="flex items-center gap-1.5 text-ink-muted">
                    <Globe className="size-3.5 text-forest" aria-hidden="true" />
                    <span>Verified Client IP Address</span>
                  </dt>
                  <dd className="mt-1 font-measurement text-xs font-semibold text-ink">
                    {data.approvedIp || "Recorded on server"}
                  </dd>
                </div>

                <div className="py-2.5">
                  <dt className="flex items-center gap-1.5 text-ink-muted">
                    <Monitor className="size-3.5 text-forest" aria-hidden="true" />
                    <span>Recorded Browser User-Agent</span>
                  </dt>
                  <dd className="mt-1 break-all font-measurement text-[11px] leading-relaxed text-ink">
                    {data.approvedUserAgent || "Recorded on server"}
                  </dd>
                </div>
              </dl>

              <div className="mt-5 space-y-2.5">
                <a
                  href={trackingWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-[2px] border border-forest bg-forest px-4 py-2.5 text-sm font-medium text-paper transition-colors hover:bg-forest-hover"
                >
                  <MessageCircle className="size-4" aria-hidden="true" />
                  <span>Request Carrier Waybill on WhatsApp</span>
                </a>
                <Link
                  href="/bales"
                  className="flex min-h-11 w-full items-center justify-center rounded-[2px] border border-rule bg-paper-raised px-4 py-2.5 text-xs font-medium text-ink transition-colors hover:border-ink"
                >
                  Return to Bale Catalog
                </Link>
              </div>
            </div>
          ) : (
            <div className="rounded-[2px] border border-rule-strong bg-paper-ledger p-5">
              <div className="flex items-center gap-2 border-b border-rule pb-3">
                <ClipboardCheck
                  className="size-5 text-forest"
                  aria-hidden="true"
                />
                <h2
                  id="signoff-heading"
                  className="font-serif text-2xl font-medium text-ink"
                >
                  Buyer Pre-Shipment Sign-Off
                </h2>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-ink-muted">
                Review the floor-scale weight, garment grade, and flat-measured
                US/EU sizing shown in the bench inspection above. Once approved,
                your bale is strapped, sealed, and released to our DDP freight
                forwarder.
              </p>

              <form
                onSubmit={handleApproveSubmit}
                noValidate
                className="mt-5 space-y-4"
              >
                {submitError ? (
                  <div
                    role="alert"
                    aria-live="polite"
                    className="flex items-start gap-2 rounded-[2px] border border-stamp bg-stamp-soft px-3 py-2.5 text-xs text-stamp"
                  >
                    <AlertCircle
                      className="mt-0.5 size-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{submitError}</span>
                  </div>
                ) : null}

                <div className="rounded-[2px] border border-rule bg-paper p-3.5">
                  <div className="flex items-start gap-3">
                    <input
                      ref={checkboxRef}
                      id="confirm-inspection-checkbox"
                      name="confirmInspection"
                      type="checkbox"
                      checked={confirmedChecked}
                      onChange={(e) => {
                        setConfirmedChecked(e.target.checked);
                        if (e.target.checked && validationError) {
                          setValidationError(null);
                        }
                      }}
                      aria-invalid={validationError ? "true" : "false"}
                      aria-describedby={
                        validationError
                          ? "confirm-inspection-error"
                          : "confirm-inspection-note"
                      }
                      className="mt-0.5 size-5 shrink-0 accent-forest cursor-pointer"
                    />
                    <label
                      htmlFor="confirm-inspection-checkbox"
                      className="cursor-pointer text-xs leading-relaxed text-ink"
                    >
                      I confirm that I have inspected the verified scale weight (
                      <span className="font-measurement font-medium">
                        {scaleWeightDisplay}
                      </span>
                      ), garment grade, and flat-measured US/EU sizing for lot{" "}
                      <span className="font-measurement font-medium">
                        {data.skuCode}
                      </span>
                      , and I authorize irreversible dispatch under{" "}
                      <span className="font-medium">
                        {shippingMethodLabel(data.shippingMethod)}
                      </span>
                      .
                    </label>
                  </div>

                  {validationError ? (
                    <p
                      id="confirm-inspection-error"
                      role="alert"
                      aria-live="polite"
                      className="mt-2.5 pl-8 text-xs font-medium text-stamp"
                    >
                      {validationError}
                    </p>
                  ) : (
                    <p
                      id="confirm-inspection-note"
                      className="mt-2.5 pl-8 font-measurement text-[11px] text-ink-muted"
                    >
                      Sign-off logs your UTC timestamp, IP address, and browser
                      User-Agent as permanent dispatch evidence.
                    </p>
                  )}
                </div>

                {signOffBlockedReason ? (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-[2px] border border-rule-strong bg-paper-raised px-3 py-2.5 text-xs text-ink-muted"
                  >
                    <Clock
                      className="mt-0.5 size-4 shrink-0 text-forest"
                      aria-hidden="true"
                    />
                    <span>{signOffBlockedReason}</span>
                  </div>
                ) : null}

                <Button
                  type="submit"
                  size="lg"
                  disabled={submitting || !canSignOff}
                  className="w-full"
                >
                  <ShieldCheck className="size-4" aria-hidden="true" />
                  <span>
                    {submitting
                      ? "Recording Dispatch Sign-Off..."
                      : canSignOff
                        ? "Approve & Ship"
                        : "Awaiting Verified Inspection Video"}
                  </span>
                </Button>
              </form>

              {/* Secondary Issue-Flagging Escape Valve */}
              <div className="mt-5 border-t border-rule pt-4">
                <p className="text-xs leading-relaxed text-ink-muted">
                  Spotted a garment you want swapped, or want a closer flat-tape
                  measurement on camera before we strap the bale? Hold dispatch
                  and tell us directly:
                </p>
                <a
                  href={flagIssueUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-[2px] border border-stamp bg-stamp-soft px-4 py-2.5 text-xs font-semibold text-stamp transition-colors hover:bg-stamp hover:text-paper-ledger"
                >
                  <MessageCircle className="size-4" aria-hidden="true" />
                  <span>Flag Issue on WhatsApp Before Dispatch</span>
                </a>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

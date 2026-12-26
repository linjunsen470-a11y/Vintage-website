import { Resend } from "resend";
import { getCfEnv } from "@/db";
import { formatUsd, type ShippingMethod } from "@/lib/catalog";

export interface EmailSendResult {
  sent: boolean;
  id?: string;
  reason?: string;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatShippingLabel(method: ShippingMethod | "both"): string {
  if (method === "air_ddp") return "Air DDP (8–12 business days)";
  if (method === "sea_truck_ddp") return "Sea-Truck DDP (20–35 calendar days)";
  return "Air DDP & Sea-Truck DDP Quote";
}

function wrapArchivalEmailHtml(params: {
  stamp: string;
  heading: string;
  intro: string;
  rows: Array<{ label: string; value: string }>;
  ctaLabel?: string;
  ctaUrl?: string;
  footerNote: string;
}): string {
  const rowsHtml = params.rows
    .map(
      (row) => `
      <tr>
        <td style="padding:10px 12px;border-bottom:1px solid #d6d1c4;font-family:'IBM Plex Mono',Menlo,monospace;font-size:12px;color:#57534b;width:40%;vertical-align:top;">${escapeHtml(row.label)}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #d6d1c4;font-family:'DM Sans',Helvetica,Arial,sans-serif;font-size:14px;color:#1b1a18;font-weight:500;vertical-align:top;">${escapeHtml(row.value)}</td>
      </tr>`
    )
    .join("");

  const ctaHtml =
    params.ctaLabel && params.ctaUrl
      ? `<p style="margin:24px 0 8px 0;">
           <a href="${escapeHtml(params.ctaUrl)}" style="display:inline-block;background:#1f3b2e;color:#f6f4ee;text-decoration:none;font-family:'DM Sans',Helvetica,Arial,sans-serif;font-size:14px;font-weight:600;padding:12px 20px;border-radius:2px;">
             ${escapeHtml(params.ctaLabel)}
           </a>
         </p>`
      : "";

  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background-color:#f6f4ee;color:#1b1a18;font-family:'DM Sans',Helvetica,Arial,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;margin:0 auto;background-color:#faf9f5;border:1px solid #1b1a18;">
      <tr>
        <td style="padding:20px 24px;border-bottom:1px solid #d6d1c4;background-color:#efece3;">
          <div style="font-family:Georgia,'Times New Roman',serif;font-size:20px;color:#1b1a18;">Realism Thrift Global</div>
          <div style="margin-top:4px;font-family:'IBM Plex Mono',Menlo,monospace;font-size:11px;color:#57534b;">Guangzhou Direct Vintage Bale Export · realismthriftglobal.com</div>
        </td>
      </tr>
      <tr>
        <td style="padding:24px;">
          <div style="display:inline-block;border:1px solid #b54836;background-color:#f6e7e3;color:#b54836;font-family:'IBM Plex Mono',Menlo,monospace;font-size:11px;padding:4px 8px;border-radius:2px;">
            ${escapeHtml(params.stamp)}
          </div>
          <h1 style="margin:16px 0 10px 0;font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:500;line-height:1.25;color:#1b1a18;">
            ${escapeHtml(params.heading)}
          </h1>
          <p style="margin:0 0 20px 0;font-size:14px;line-height:1.6;color:#57534b;">
            ${escapeHtml(params.intro)}
          </p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-top:1px solid #1b1a18;border-left:1px solid #d6d1c4;border-right:1px solid #d6d1c4;background-color:#faf9f5;">
            ${rowsHtml}
          </table>
          ${ctaHtml}
          <p style="margin:20px 0 0 0;font-size:12px;line-height:1.55;color:#57534b;">
            ${escapeHtml(params.footerNote)}
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

async function dispatchResendEmail(params: {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
}): Promise<EmailSendResult> {
  const env = await getCfEnv();
  if (!env.RESEND_API_KEY) {
    return {
      sent: false,
      reason: "RESEND_API_KEY is not configured; skipped live email send.",
    };
  }

  try {
    const resend = new Resend(env.RESEND_API_KEY);
    const { data, error } = await resend.emails.send({
      from: env.RESEND_FROM_EMAIL,
      to: params.to,
      subject: params.subject,
      html: params.html,
      text: params.text,
    });

    if (error) {
      return { sent: false, reason: error.message || "Resend API rejected email." };
    }

    return { sent: true, id: data?.id };
  } catch (err) {
    return {
      sent: false,
      reason: err instanceof Error ? err.message : "Unexpected Resend error.",
    };
  }
}

export async function sendOrderConfirmationEmail(params: {
  orderNumber: string;
  buyerName: string;
  buyerEmail: string;
  buyerWhatsapp: string;
  productTitle: string;
  skuCode: string;
  quantity: number;
  weightKg: number;
  shippingMethod: ShippingMethod;
  destinationRegion: string;
  totalUsd: number;
  approvalUrl: string;
}): Promise<EmailSendResult> {
  const shippingLabel = formatShippingLabel(params.shippingMethod);
  const subject = `Order ${params.orderNumber} received — ${params.skuCode} (${params.weightKg} kg)`;

  const html = wrapArchivalEmailHtml({
    stamp: `ORDER RECEIVED · ${params.orderNumber}`,
    heading: "Your vintage bale lot is queued on our Guangzhou sorting floor.",
    intro: `Hi ${params.buyerName}, we have logged your order. Before any bale is strapped or dispatched, our bench team films your exact garments on the floor scale and sends your private video approval link here and to WhatsApp (${params.buyerWhatsapp}).`,
    rows: [
      { label: "Order Number", value: params.orderNumber },
      { label: "Bale Lot", value: `${params.productTitle} (${params.skuCode})` },
      {
        label: "Quantity & Weight",
        value: `${params.quantity} bale(s) · ${params.weightKg} kg gross`,
      },
      {
        label: "DDP Channel",
        value: `${shippingLabel} · ${params.destinationRegion}`,
      },
      { label: "Total Landed DDP", value: formatUsd(params.totalUsd, 2) },
      { label: "WhatsApp Contact", value: params.buyerWhatsapp },
    ],
    ctaLabel: "Open Pre-Shipment Approval Portal",
    ctaUrl: params.approvalUrl,
    footerNote:
      "Your approval portal activates as soon as your bench inspection video is uploaded. Reply to this email or message our Guangzhou export desk on WhatsApp with any sizing notes.",
  });

  const text = [
    `Realism Thrift Global — Order ${params.orderNumber}`,
    ``,
    `Hi ${params.buyerName},`,
    `Your order has been logged on our Guangzhou sorting floor.`,
    `Bale: ${params.productTitle} (${params.skuCode})`,
    `Quantity & Weight: ${params.quantity} bale(s), ${params.weightKg} kg`,
    `Channel: ${shippingLabel} (${params.destinationRegion})`,
    `Total Landed DDP: ${formatUsd(params.totalUsd, 2)}`,
    `WhatsApp: ${params.buyerWhatsapp}`,
    ``,
    `Pre-Shipment Approval Portal: ${params.approvalUrl}`,
  ].join("\n");

  return dispatchResendEmail({
    to: params.buyerEmail,
    subject,
    html,
    text,
  });
}

export async function sendInspectionVideoReadyEmail(params: {
  orderNumber: string;
  buyerName: string;
  buyerEmail: string;
  productTitle: string;
  skuCode: string;
  lotScaleWeightKg: number | null;
  pieceCountVerified: number | null;
  videoNotes: string | null;
  approvalUrl: string;
}): Promise<EmailSendResult> {
  const subject = `Inspection video ready for sign-off — Order ${params.orderNumber}`;

  const html = wrapArchivalEmailHtml({
    stamp: `VIDEO READY · ${params.orderNumber}`,
    heading: "Your pre-shipment bench inspection video is ready for approval.",
    intro: `Hi ${params.buyerName}, we have pulled, weighed, and filmed your lot on our Guangzhou floor. Review the private video below and click "Approve & Ship" to authorize customs strapping and dispatch.`,
    rows: [
      { label: "Order Number", value: params.orderNumber },
      { label: "SKU", value: `${params.productTitle} (${params.skuCode})` },
      {
        label: "Verified Scale Weight",
        value:
          params.lotScaleWeightKg !== null
            ? `${params.lotScaleWeightKg.toFixed(1)} kg`
            : "Shown on bench scale in video",
      },
      {
        label: "Verified Piece Count",
        value:
          params.pieceCountVerified !== null
            ? `${params.pieceCountVerified} pieces`
            : "Counted on camera",
      },
      ...(params.videoNotes
        ? [{ label: "Grader Bench Notes", value: params.videoNotes }]
        : []),
    ],
    ctaLabel: "Watch Video & Approve Dispatch",
    ctaUrl: params.approvalUrl,
    footerNote:
      "We do not ship until you review and sign off. If you want a garment swapped before strapping, message our export desk on WhatsApp directly from the approval portal.",
  });

  const text = [
    `Realism Thrift Global — Pre-Shipment Video Ready (${params.orderNumber})`,
    ``,
    `Hi ${params.buyerName},`,
    `Your pre-shipment inspection video for ${params.productTitle} (${params.skuCode}) is ready.`,
    params.lotScaleWeightKg !== null
      ? `Verified Scale Weight: ${params.lotScaleWeightKg.toFixed(1)} kg`
      : "",
    params.pieceCountVerified !== null
      ? `Verified Piece Count: ${params.pieceCountVerified} pieces`
      : "",
    params.videoNotes ? `Notes: ${params.videoNotes}` : "",
    ``,
    `Watch and sign off here: ${params.approvalUrl}`,
  ]
    .filter(Boolean)
    .join("\n");

  return dispatchResendEmail({
    to: params.buyerEmail,
    subject,
    html,
    text,
  });
}

export async function sendVideoApprovedEmail(params: {
  orderNumber: string;
  buyerName: string;
  buyerEmail: string | null;
  productTitle: string;
  skuCode: string;
  approvedAt: string;
  approvedIp: string;
}): Promise<EmailSendResult> {
  const env = await getCfEnv();
  const recipients = [params.buyerEmail, env.ADMIN_NOTIFY_EMAIL].filter(
    (email): email is string => Boolean(email && email.includes("@"))
  );

  if (recipients.length === 0) {
    return { sent: false, reason: "No recipient email addresses provided." };
  }

  const subject = `Cleared for dispatch — Order ${params.orderNumber} approved`;

  const html = wrapArchivalEmailHtml({
    stamp: `APPROVED FOR DISPATCH · ${params.orderNumber}`,
    heading: "Pre-shipment inspection sign-off recorded.",
    intro: `Order ${params.orderNumber} has been approved by ${params.buyerName} and released to our Guangzhou export dispatch desk for final strapping and DDP waybill issuance.`,
    rows: [
      { label: "Order Number", value: params.orderNumber },
      { label: "Lot", value: `${params.productTitle} (${params.skuCode})` },
      { label: "Approval Timestamp (UTC)", value: params.approvedAt },
      { label: "Recorded Client IP", value: params.approvedIp },
    ],
    footerNote:
      "Keep this archival audit receipt for your records. Your DDP tracking number will be sent over WhatsApp and email once handed to the carrier.",
  });

  const text = [
    `Realism Thrift Global — Approved for Dispatch (${params.orderNumber})`,
    `Lot: ${params.productTitle} (${params.skuCode})`,
    `Approved At (UTC): ${params.approvedAt}`,
    `Recorded IP: ${params.approvedIp}`,
  ].join("\n");

  return dispatchResendEmail({
    to: recipients,
    subject,
    html,
    text,
  });
}

export async function sendBulkInquiryAlertEmail(params: {
  inquiryId: string;
  contactName: string;
  email: string;
  whatsapp: string;
  businessName: string;
  destinationCountry: string;
  targetWeightKg: number;
  categoryFocus: string;
  shippingPreference: ShippingMethod | "both";
  priorTrialOrderNumber: string | null;
  estimatedCreditUsd: number;
  notes: string | null;
}): Promise<EmailSendResult> {
  const env = await getCfEnv();
  const subject = `200 kg+ Bulk Inquiry (${params.targetWeightKg} kg) — ${params.businessName}`;

  const html = wrapArchivalEmailHtml({
    stamp: `BULK INQUIRY · ${params.targetWeightKg} KG`,
    heading: `New wholesale quote request from ${params.businessName}`,
    intro:
      "A buyer submitted a 200 kg+ wholesale inquiry via realismthriftglobal.com. Follow up via WhatsApp with live factory per-kg pricing and DDP transit windows.",
    rows: [
      { label: "Inquiry ID", value: params.inquiryId },
      { label: "Contact", value: `${params.contactName} (${params.email})` },
      { label: "WhatsApp", value: params.whatsapp },
      { label: "Business", value: params.businessName },
      { label: "Destination", value: params.destinationCountry },
      { label: "Target Volume", value: `${params.targetWeightKg} kg` },
      { label: "Category Focus", value: params.categoryFocus },
      {
        label: "Shipping Preference",
        value: formatShippingLabel(params.shippingPreference),
      },
      {
        label: "Prior Trial Order",
        value: params.priorTrialOrderNumber ?? "None supplied",
      },
      {
        label: "Estimated Trial Credit",
        value: formatUsd(params.estimatedCreditUsd, 0),
      },
      ...(params.notes ? [{ label: "Buyer Notes", value: params.notes }] : []),
    ],
    ctaLabel: "Open Operations Console",
    ctaUrl: `${env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}/admin`,
    footerNote: "Logged automatically in Cloudflare D1 bulk_inquiries.",
  });

  const text = [
    `New 200 kg+ Bulk Inquiry (${params.inquiryId})`,
    `Business: ${params.businessName}`,
    `Contact: ${params.contactName} | ${params.email} | WhatsApp: ${params.whatsapp}`,
    `Destination: ${params.destinationCountry}`,
    `Volume: ${params.targetWeightKg} kg (${params.categoryFocus})`,
    `Shipping: ${formatShippingLabel(params.shippingPreference)}`,
    `Prior Trial Order: ${params.priorTrialOrderNumber ?? "None"}`,
    `Estimated Credit: ${formatUsd(params.estimatedCreditUsd, 0)}`,
    params.notes ? `Notes: ${params.notes}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  return dispatchResendEmail({
    to: env.ADMIN_NOTIFY_EMAIL,
    subject,
    html,
    text,
  });
}

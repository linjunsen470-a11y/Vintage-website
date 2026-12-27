import { NextResponse } from "next/server";
import { DomainError, createBulkInquiry } from "@/db";
import type {
  BulkInquiryRequestBody,
  BulkInquiryResponseBody,
} from "@/lib/api-types";
import { sendBulkInquiryAlertEmail } from "@/lib/email";

const VALID_CATEGORIES = new Set(["hoodies", "trousers", "mixed"]);
const VALID_SHIPPING = new Set(["air_ddp", "sea_truck_ddp", "both"]);

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidWhatsapp(phone: string): boolean {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 18;
}

export async function POST(request: Request) {
  let body: Partial<BulkInquiryRequestBody>;
  try {
    body = (await request.json()) as Partial<BulkInquiryRequestBody>;
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const contactName = body.contactName?.trim() ?? "";
  const email = body.email?.trim() ?? "";
  const whatsapp = body.whatsapp?.trim() ?? "";
  const businessName = body.businessName?.trim() ?? "";
  const destinationCountry = body.destinationCountry?.trim() ?? "";
  const targetWeightKg = Number(body.targetWeightKg);
  const categoryFocus = body.categoryFocus ?? "mixed";
  const shippingPreference = body.shippingPreference ?? "sea_truck_ddp";
  const priorTrialOrderNumber = body.priorTrialOrderNumber?.trim() || undefined;
  const notes = body.notes?.trim() || undefined;

  if (contactName.length < 2) {
    return NextResponse.json(
      { error: "contactName is required." },
      { status: 400 }
    );
  }
  if (!isValidEmail(email)) {
    return NextResponse.json(
      { error: "A valid email address is required." },
      { status: 400 }
    );
  }
  if (!whatsapp || !isValidWhatsapp(whatsapp)) {
    return NextResponse.json(
      {
        error:
          "A valid WhatsApp number with country code is required for bulk quoting.",
      },
      { status: 400 }
    );
  }
  if (businessName.length < 2) {
    return NextResponse.json(
      { error: "businessName is required." },
      { status: 400 }
    );
  }
  if (destinationCountry.length < 2) {
    return NextResponse.json(
      { error: "destinationCountry is required." },
      { status: 400 }
    );
  }
  if (!Number.isFinite(targetWeightKg) || targetWeightKg < 200) {
    return NextResponse.json(
      {
        error:
          "Bulk inquiries require a targetWeightKg of at least 200 kg. For smaller runs, order a 15–45 kg bale directly from the catalog.",
      },
      { status: 400 }
    );
  }
  if (!VALID_CATEGORIES.has(categoryFocus)) {
    return NextResponse.json(
      { error: 'categoryFocus must be "hoodies", "trousers", or "mixed".' },
      { status: 400 }
    );
  }
  if (!VALID_SHIPPING.has(shippingPreference)) {
    return NextResponse.json(
      {
        error:
          'shippingPreference must be "air_ddp", "sea_truck_ddp", or "both".',
      },
      { status: 400 }
    );
  }

  // Trial-to-bulk credit rule: up to $350 for 200-499 kg, up to $500 for 500 kg+ when a prior trial order is supplied
  const estimatedCreditUsd = priorTrialOrderNumber
    ? targetWeightKg >= 500
      ? 500
      : 350
    : 0;

  try {
    const { inquiry, storageMode } = await createBulkInquiry({
      contactName,
      email,
      whatsapp,
      businessName,
      destinationCountry,
      targetWeightKg,
      categoryFocus,
      shippingPreference,
      priorTrialOrderNumber,
      estimatedCreditUsd,
      notes,
    });

    const emailResult = await sendBulkInquiryAlertEmail({
      inquiryId: inquiry.id,
      contactName: inquiry.contactName,
      email: inquiry.email,
      whatsapp: inquiry.whatsapp,
      businessName: inquiry.businessName,
      destinationCountry: inquiry.destinationCountry,
      targetWeightKg: inquiry.targetWeightKg,
      categoryFocus: inquiry.categoryFocus,
      shippingPreference: inquiry.shippingPreference,
      priorTrialOrderNumber: inquiry.priorTrialOrderNumber,
      estimatedCreditUsd: inquiry.estimatedCreditUsd,
      notes: inquiry.notes,
    });

    const responseBody: BulkInquiryResponseBody = {
      id: inquiry.id,
      receivedAt: inquiry.createdAt,
      estimatedCreditUsd: inquiry.estimatedCreditUsd,
      emailSent: emailResult.sent,
      storageMode,
    };

    return NextResponse.json(responseBody, { status: 201 });
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to record bulk wholesale inquiry.",
      },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { DomainError, getApprovalByToken, recordVideoApproval } from "@/db";
import type { ApprovalConfirmResponse } from "@/lib/api-types";
import { sendVideoApprovedEmail } from "@/lib/email";

function extractClientIp(request: Request): string {
  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  return "127.0.0.1";
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const trimmed = token?.trim();
    if (!trimmed) {
      return NextResponse.json(
        { error: "Approval token is required." },
        { status: 400 }
      );
    }

    const { approval, isLatest } = await getApprovalByToken(trimmed);
    if (approval && !isLatest) {
      return NextResponse.json(
        { error: "This inspection has been replaced. Open the latest link." },
        { status: 409, headers: { "Cache-Control": "private, no-store" } }
      );
    }
    if (!approval) {
      return NextResponse.json(
        { error: "Pre-shipment approval link not found or expired." },
        { status: 404 }
      );
    }

    return NextResponse.json(approval, {
      status: 200,
      headers: {
        "Cache-Control": "private, no-store",
      },
    });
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
            : "Failed to load approval record.",
      },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const trimmed = token?.trim();
    if (!trimmed) {
      return NextResponse.json(
        { error: "Approval token is required." },
        { status: 400 }
      );
    }

    const body = await request.json().catch(() => null);
    if (body?.confirmed !== true) {
      return NextResponse.json({ error: "Confirm the inspection first." }, { status: 400 });
    }
    const ip = extractClientIp(request);
    const userAgent =
      request.headers.get("user-agent")?.trim().slice(0, 500) ||
      "Unknown User-Agent";

    const { approval, orderEmail, alreadyApproved } = await recordVideoApproval(
      {
        token: trimmed,
        ip,
        userAgent,
      }
    );

    if (!approval) {
      return NextResponse.json(
        { error: "Pre-shipment approval link not found." },
        { status: 404 }
      );
    }

    let emailSent = false;
    if (!alreadyApproved && approval.approvedAt && approval.approvedIp) {
      const emailResult = await sendVideoApprovedEmail({
        orderNumber: approval.orderNumber,
        buyerName: approval.buyerName,
        buyerEmail: orderEmail,
        productTitle: approval.productTitle,
        skuCode: approval.skuCode,
        approvedAt: approval.approvedAt,
        approvedIp: approval.approvedIp,
      });
      emailSent = emailResult.sent;
    }

    const responseBody: ApprovalConfirmResponse = {
      token: approval.token,
      orderNumber: approval.orderNumber,
      approvedAt: approval.approvedAt ?? new Date().toISOString(),
      approvedIp: approval.approvedIp ?? ip,
      approvedUserAgent: approval.approvedUserAgent ?? userAgent,
      orderStatus: approval.orderStatus,
      emailSent,
    };

    return NextResponse.json(responseBody, {
      status: 200,
      headers: {
        "Cache-Control": "private, no-store",
      },
    });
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
            : "Failed to record pre-shipment video approval.",
      },
      { status: 500 }
    );
  }
}

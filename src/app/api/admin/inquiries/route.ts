import { NextResponse } from "next/server";
import {
  DomainError,
  listBulkInquiries,
  updateBulkInquiryStatus,
  type BulkInquiryStatus,
} from "@/db";
import { requireAdminAccess } from "@/lib/auth/cf-access";

const ALLOWED_INQUIRY_STATUSES = new Set<BulkInquiryStatus>([
  "new",
  "contacted",
  "quoted",
  "won",
  "archived",
]);

export async function GET(request: Request) {
  const auth = await requireAdminAccess(request);
  if (!auth.ok) return auth.response;

  try {
    const { items, storageMode } = await listBulkInquiries();
    return NextResponse.json(
      { items, storageMode, operator: auth.identity },
      { status: 200, headers: { "Cache-Control": "private, no-store" } }
    );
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
            : "Failed to load bulk wholesale inquiries.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const auth = await requireAdminAccess(request);
  if (!auth.ok) return auth.response;

  let body: { id?: string; status?: BulkInquiryStatus };
  try {
    body = (await request.json()) as { id?: string; status?: BulkInquiryStatus };
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const id = body.id?.trim();
  const status = body.status;

  if (!id || !status || !ALLOWED_INQUIRY_STATUSES.has(status)) {
    return NextResponse.json(
      { error: "Valid inquiry id and status are required." },
      { status: 400 }
    );
  }

  try {
    const { inquiry, storageMode } = await updateBulkInquiryStatus(id, status);
    if (!inquiry) {
      return NextResponse.json(
        { error: "Bulk inquiry not found." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { inquiry, storageMode },
      { status: 200, headers: { "Cache-Control": "private, no-store" } }
    );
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
            : "Failed to update inquiry status.",
      },
      { status: 500 }
    );
  }
}

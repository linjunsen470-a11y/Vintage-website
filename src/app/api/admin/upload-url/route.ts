import { NextResponse } from "next/server";
import type { AdminUploadUrlRequest } from "@/lib/api-types";
import { requireAdminAccess } from "@/lib/auth/cf-access";
import {
  createPresignedUploadUrl,
  validateVideoUploadParams,
} from "@/lib/r2";

export async function POST(request: Request) {
  const auth = await requireAdminAccess(request);
  if (!auth.ok) return auth.response;

  let body: Partial<AdminUploadUrlRequest>;
  try {
    body = (await request.json()) as Partial<AdminUploadUrlRequest>;
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const orderId = body.orderId?.trim() ?? "";
  const filename = body.filename?.trim() ?? "";
  const contentType = body.contentType?.trim() || "video/mp4";
  const fileSizeBytes =
    typeof body.fileSizeBytes === "number" ? body.fileSizeBytes : undefined;

  const validated = validateVideoUploadParams({
    orderId,
    filename,
    contentType,
    fileSizeBytes,
  });

  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  try {
    const result = await createPresignedUploadUrl({
      orderId,
      filename,
      contentType,
      fileSizeBytes,
      expiresInSeconds: 600,
    });

    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to generate R2 presigned upload URL.",
      },
      { status: 500 }
    );
  }
}

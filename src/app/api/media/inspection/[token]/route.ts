import { NextResponse } from "next/server";
import { DomainError, getApprovalByToken, getCfEnv } from "@/db";
import { streamR2Object } from "@/lib/r2";

/**
 * Private inspection media streaming endpoint.
 * Inspection videos are never served from public R2 URLs; they are streamed
 * through this Worker route after verifying the secret approval token.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const trimmed = token?.trim();
    if (!trimmed) {
      return NextResponse.json(
        { error: "Approval token is required." },
        { status: 400, headers: { "Cache-Control": "private, no-store" } }
      );
    }

    const { approval, r2ObjectKey, isLatest } = await getApprovalByToken(trimmed);
    if (approval && !isLatest) {
      return NextResponse.json(
        { error: "This inspection has been replaced. Open the latest link." },
        { status: 409, headers: { "Cache-Control": "private, no-store" } }
      );
    }
    if (!approval) {
      return NextResponse.json(
        { error: "Invalid approval token." },
        { status: 404, headers: { "Cache-Control": "private, no-store" } }
      );
    }

    if (!r2ObjectKey) {
      return NextResponse.json(
        { error: "Inspection video has not been uploaded for this lot yet." },
        { status: 404, headers: { "Cache-Control": "private, no-store" } }
      );
    }

    const env = await getCfEnv();
    if (!env.MEDIA) {
      return NextResponse.json(
        {
          error:
            "Private R2 MEDIA binding is not attached in this local runtime. Attach R2 bucket realism-thrift-media in Cloudflare Workers to stream uploaded inspection videos.",
          objectKey: r2ObjectKey,
        },
        { status: 503, headers: { "Cache-Control": "private, no-store" } }
      );
    }

    return streamR2Object(env.MEDIA, r2ObjectKey, request);
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status, headers: { "Cache-Control": "private, no-store" } }
      );
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to stream private inspection video.",
      },
      { status: 500, headers: { "Cache-Control": "private, no-store" } }
    );
  }
}

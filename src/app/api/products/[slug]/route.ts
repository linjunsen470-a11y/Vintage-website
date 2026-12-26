import { NextResponse } from "next/server";
import { getProductBySlug } from "@/db";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const trimmed = slug?.trim();
    if (!trimmed) {
      return NextResponse.json(
        { error: "Product slug is required." },
        { status: 400 }
      );
    }

    const { item, storageMode } = await getProductBySlug(trimmed);
    if (!item) {
      return NextResponse.json(
        { error: `Bale SKU "${trimmed}" was not found.` },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { item, storageMode },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, max-age=30, stale-while-revalidate=60",
        },
      }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to load bale details.",
      },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { listProducts } from "@/db";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const category = url.searchParams.get("category") ?? undefined;
    const tier = url.searchParams.get("tier") ?? undefined;

    const { items, storageMode } = await listProducts({ category, tier });

    return NextResponse.json(
      { items, count: items.length, storageMode },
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
          err instanceof Error ? err.message : "Failed to load bale catalog.",
      },
      { status: 500 }
    );
  }
}

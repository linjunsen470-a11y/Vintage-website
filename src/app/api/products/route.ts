import { NextResponse } from "next/server";
import { DomainError, listProducts } from "@/db";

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
          "Cache-Control": "no-store",
        },
      }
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
          err instanceof Error ? err.message : "Failed to load bale catalog.",
      },
      { status: 500 }
    );
  }
}

import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import {
  DomainError,
  listProducts,
  upsertProduct,
  type UpsertProductInput,
} from "@/db";
import { requireAdminAccess } from "@/lib/auth/cf-access";

export async function GET(request: Request) {
  const auth = await requireAdminAccess(request);
  if (!auth.ok) return auth.response;

  try {
    const { items, storageMode } = await listProducts({ includeInactive: true });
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
          err instanceof Error ? err.message : "Failed to load admin products.",
      },
      { status: 500 }
    );
  }
}

async function handleUpsert(request: Request, statusCode: 200 | 201) {
  const auth = await requireAdminAccess(request);
  if (!auth.ok) return auth.response;

  let body: Partial<UpsertProductInput>;
  try {
    body = (await request.json()) as Partial<UpsertProductInput>;
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const slug = body.slug?.trim();
  if (!slug) {
    return NextResponse.json(
      { error: "Product slug is required." },
      { status: 400 }
    );
  }

  if (
    body.stockCount !== undefined &&
    (!Number.isInteger(body.stockCount) || body.stockCount < 0)
  ) {
    return NextResponse.json(
      { error: "stockCount must be a non-negative integer." },
      { status: 400 }
    );
  }

  if (body.active !== undefined && typeof body.active !== "boolean") {
    return NextResponse.json(
      { error: "active must be a boolean." },
      { status: 400 }
    );
  }

  for (const field of ["exFactoryUsd", "airDdpUsd", "seaDdpUsd"] as const) {
    const val = body[field];
    if (val !== undefined && (!Number.isFinite(val) || val <= 0)) {
      return NextResponse.json(
        { error: `${field} must be a positive number.` },
        { status: 400 }
      );
    }
  }

  try {
    const { item, storageMode } = await upsertProduct({
      ...body,
      slug,
    });

    try {
      revalidatePath("/");
      revalidatePath("/bales");
      revalidatePath(`/bales/${slug}`);
    } catch {
      // Safe no-op outside Next.js cache context
    }

    return NextResponse.json(
      { item, storageMode },
      { status: statusCode, headers: { "Cache-Control": "private, no-store" } }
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
          err instanceof Error ? err.message : "Failed to save product changes.",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  return handleUpsert(request, 201);
}

export async function PATCH(request: Request) {
  return handleUpsert(request, 200);
}

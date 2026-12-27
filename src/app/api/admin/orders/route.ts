import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import {
  DomainError,
  attachInspectionVideo,
  getCfEnv,
  listOrdersWithApprovals,
  markOrderPaid,
  releaseExpiredPendingOrders,
  updateOrderStatus,
} from "@/db";
import type { OrderStatus } from "@/lib/api-types";
import { requireAdminAccess } from "@/lib/auth/cf-access";
import { sendInspectionVideoReadyEmail } from "@/lib/email";

const ALLOWED_STATUSES = new Set<OrderStatus>([
  "pending_payment",
  "paid_awaiting_video",
  "video_ready",
  "approved_to_ship",
  "shipped",
  "cancelled",
]);

interface AdminOrderPatchBody {
  orderId?: string;
  action?: "mark_paid" | "attach_video" | "update_status";
  paymentReference?: string;
  status?: OrderStatus;
  r2ObjectKey?: string | null;
  lotScaleWeightKg?: number | null;
  pieceCountVerified?: number | null;
  videoNotes?: string | null;
  notifyBuyer?: boolean;
  replaceApprovedVideo?: boolean;
}

export async function GET(request: Request) {
  const auth = await requireAdminAccess(request);
  if (!auth.ok) return auth.response;

  try {
    await releaseExpiredPendingOrders();
    const { items, storageMode } = await listOrdersWithApprovals();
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
          err instanceof Error ? err.message : "Failed to load admin orders.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const auth = await requireAdminAccess(request);
  if (!auth.ok) return auth.response;

  let body: AdminOrderPatchBody;
  try {
    body = (await request.json()) as AdminOrderPatchBody;
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const orderId = body.orderId?.trim();
  if (!orderId) {
    return NextResponse.json(
      { error: "orderId is required." },
      { status: 400 }
    );
  }

  const action = body.action ?? "attach_video";

  try {
    if (action === "mark_paid") {
      const { order, alreadyPaid, storageMode } = await markOrderPaid({
        orderId,
        paymentReference: body.paymentReference,
      });
      if (!order) {
        return NextResponse.json({ error: "Order not found." }, { status: 404 });
      }
      return NextResponse.json(
        { order, alreadyPaid, storageMode, emailSent: false },
        { status: 200, headers: { "Cache-Control": "private, no-store" } }
      );
    }

    if (action === "update_status") {
      if (!body.status || !ALLOWED_STATUSES.has(body.status)) {
        return NextResponse.json(
          { error: "Valid order status is required." },
          { status: 400 }
        );
      }
      const { order, storageMode } = await updateOrderStatus(
        orderId,
        body.status
      );
      if (!order) {
        return NextResponse.json({ error: "Order not found." }, { status: 404 });
      }
      if (body.status === "cancelled") {
        try {
          revalidatePath("/");
          revalidatePath("/bales");
          revalidatePath(`/bales/${order.productSlug}`);
        } catch {
          // Safe no-op outside Next.js cache context
        }
      }
      return NextResponse.json(
        { order, storageMode, emailSent: false },
        { status: 200, headers: { "Cache-Control": "private, no-store" } }
      );
    }

    // Default: attach verified R2 inspection video or save draft bench notes
    const scaleWeight =
      body.lotScaleWeightKg === null || body.lotScaleWeightKg === undefined
        ? undefined
        : Number(body.lotScaleWeightKg);
    const pieceCount =
      body.pieceCountVerified === null || body.pieceCountVerified === undefined
        ? undefined
        : Number(body.pieceCountVerified);

    if (
      scaleWeight !== undefined &&
      (!Number.isFinite(scaleWeight) || scaleWeight <= 0)
    ) {
      return NextResponse.json(
        { error: "lotScaleWeightKg must be a positive number." },
        { status: 400 }
      );
    }
    if (
      pieceCount !== undefined &&
      (!Number.isInteger(pieceCount) || pieceCount <= 0)
    ) {
      return NextResponse.json(
        { error: "pieceCountVerified must be a positive integer." },
        { status: 400 }
      );
    }

    const {
      order,
      videoReady,
      shouldNotifyReady,
      replacedApprovedRecord,
      storageMode,
    } = await attachInspectionVideo({
      orderId,
      r2ObjectKey: body.r2ObjectKey,
      lotScaleWeightKg: scaleWeight,
      pieceCountVerified: pieceCount,
      videoNotes: body.videoNotes,
      replaceApprovedVideo: Boolean(body.replaceApprovedVideo),
    });

    if (!order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    let emailSent = false;
    let emailReason: string | undefined;
    if (
      body.notifyBuyer !== false &&
      shouldNotifyReady &&
      order.status === "video_ready" &&
      order.approval?.r2ObjectKey
    ) {
      const env = await getCfEnv();
      const baseUrl = env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "");
      const approvalUrl = `${baseUrl}/approve/${encodeURIComponent(
        order.approval.token
      )}`;

      const emailResult = await sendInspectionVideoReadyEmail({
        orderNumber: order.orderNumber,
        buyerName: order.buyerName,
        buyerEmail: order.buyerEmail,
        productTitle: order.productTitle,
        skuCode: order.skuCode,
        lotScaleWeightKg: order.approval.lotScaleWeightKg,
        pieceCountVerified: order.approval.pieceCountVerified,
        videoNotes: order.approval.videoNotes,
        approvalUrl,
      });
      emailSent = emailResult.sent;
      emailReason = emailResult.reason;
    }

    return NextResponse.json(
      {
        order,
        videoReady,
        replacedApprovedRecord,
        storageMode,
        emailSent,
        emailReason,
      },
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
          err instanceof Error ? err.message : "Failed to update order.",
      },
      { status: 500 }
    );
  }
}

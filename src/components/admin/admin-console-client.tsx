"use client";

import * as React from "react";
import Link from "next/link";
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageCircle,
  Package,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Upload,
  Video,
  Warehouse,
} from "lucide-react";
import type {
  BulkInquiryRecord,
  BulkInquiryStatus,
  IntegrationStatus,
  OrderWithApproval,
} from "@/db";
import type { AdminUploadUrlResponse, OrderStatus } from "@/lib/api-types";
import type { AdminIdentity } from "@/lib/auth/cf-access";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { type BaleProduct, formatUsd } from "@/lib/catalog";
import { cn } from "@/lib/utils";

interface AdminConsoleClientProps {
  operator: AdminIdentity;
  integration: IntegrationStatus;
  initialOrders: OrderWithApproval[];
  initialProducts: BaleProduct[];
  initialInquiries: BulkInquiryRecord[];
  siteUrl: string;
}

type AdminTab = "orders" | "products" | "inquiries";

const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; variant: "default" | "forest" | "stamp" | "ink" | "outline" }
> = {
  pending_payment: { label: "Pending Payment", variant: "stamp" },
  paid_awaiting_video: { label: "Paid · Awaiting Video", variant: "outline" },
  video_ready: { label: "Video Ready · Awaiting Sign-Off", variant: "default" },
  approved_to_ship: { label: "Approved · Clear to Ship", variant: "forest" },
  shipped: { label: "Shipped", variant: "ink" },
  cancelled: { label: "Cancelled", variant: "stamp" },
};

const INQUIRY_STATUS_OPTIONS: BulkInquiryStatus[] = [
  "new",
  "contacted",
  "quoted",
  "won",
  "archived",
];

function sanitizeWhatsappDigits(phone: string): string {
  return phone.replace(/\D/g, "");
}

function buildBuyerWhatsAppLink(
  whatsapp: string,
  message: string
): string {
  const digits = sanitizeWhatsappDigits(whatsapp);
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

function uploadFileDirectToR2(
  uploadUrl: string,
  file: File,
  contentType: string,
  onProgress: (pct: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl, true);
    xhr.setRequestHeader("Content-Type", contentType);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
      } else {
        reject(
          new Error(
            `R2 direct upload failed (HTTP ${xhr.status}). Verify bucket CORS allows PUT from this origin.`
          )
        );
      }
    };

    xhr.onerror = () => {
      reject(
        new Error(
          "Network/CORS error during direct PUT to R2 presigned URL. Verify R2 bucket CORS configuration."
        )
      );
    };

    xhr.send(file);
  });
}

interface OrderEditorState {
  file: File | null;
  lotScaleWeightKg: string;
  pieceCountVerified: string;
  videoNotes: string;
  notifyBuyer: boolean;
  replaceApprovedVideo: boolean;
  uploading: boolean;
  progressPct: number;
  message: string | null;
  error: string | null;
}

interface ProductDraft {
  stockCount: string;
  exFactoryUsd: string;
  airDdpUsd: string;
  seaDdpUsd: string;
  active: boolean;
  saving: boolean;
  saved: boolean;
  error: string | null;
}

export function AdminConsoleClient({
  operator,
  integration,
  initialOrders,
  initialProducts,
  initialInquiries,
  siteUrl,
}: AdminConsoleClientProps) {
  const [activeTab, setActiveTab] = React.useState<AdminTab>("orders");
  const [orders, setOrders] = React.useState<OrderWithApproval[]>(initialOrders);
  const [products, setProducts] = React.useState<BaleProduct[]>(initialProducts);
  const [inquiries, setInquiries] =
    React.useState<BulkInquiryRecord[]>(initialInquiries);
  const [refreshing, setRefreshing] = React.useState(false);
  const [copiedToken, setCopiedToken] = React.useState<string | null>(null);
  const [globalNotice, setGlobalNotice] = React.useState<string | null>(null);

  const [orderForms, setOrderForms] = React.useState<
    Record<string, OrderEditorState>
  >(() => {
    const map: Record<string, OrderEditorState> = {};
    for (const o of initialOrders) {
      map[o.id] = {
        file: null,
        lotScaleWeightKg:
          o.approval?.lotScaleWeightKg != null
            ? String(o.approval.lotScaleWeightKg)
            : String(o.weightKg),
        pieceCountVerified:
          o.approval?.pieceCountVerified != null
            ? String(o.approval.pieceCountVerified)
            : "",
        videoNotes: o.approval?.videoNotes ?? "",
        notifyBuyer: true,
        replaceApprovedVideo: false,
        uploading: false,
        progressPct: 0,
        message: null,
        error: null,
      };
    }
    return map;
  });

  const [productDrafts, setProductDrafts] = React.useState<
    Record<string, ProductDraft>
  >(() => {
    const map: Record<string, ProductDraft> = {};
    for (const p of initialProducts) {
      map[p.slug] = {
        stockCount: String(p.stockCount),
        exFactoryUsd: String(p.exFactoryUsd),
        airDdpUsd: String(p.airDdpUsd),
        seaDdpUsd: String(p.seaDdpUsd),
        active: p.active !== false,
        saving: false,
        saved: false,
        error: null,
      };
    }
    return map;
  });

  const getPublicOrigin = React.useCallback(() => {
    if (typeof window !== "undefined" && window.location.origin) {
      return window.location.origin;
    }
    return siteUrl.replace(/\/+$/, "");
  }, [siteUrl]);

  const updateOrderForm = (
    orderId: string,
    patch: Partial<OrderEditorState>
  ) => {
    setOrderForms((prev) => {
      const existing = prev[orderId] ?? {
        file: null,
        lotScaleWeightKg: "",
        pieceCountVerified: "",
        videoNotes: "",
        notifyBuyer: true,
        replaceApprovedVideo: false,
        uploading: false,
        progressPct: 0,
        message: null,
        error: null,
      };
      return {
        ...prev,
        [orderId]: { ...existing, ...patch },
      };
    });
  };

  const handleRefreshAll = async () => {
    setRefreshing(true);
    setGlobalNotice(null);
    try {
      const [ordersRes, productsRes, inquiriesRes] = await Promise.all([
        fetch("/api/admin/orders", { cache: "no-store" }),
        fetch("/api/admin/products", { cache: "no-store" }),
        fetch("/api/admin/inquiries", { cache: "no-store" }),
      ]);

      if (ordersRes.ok) {
        const data = (await ordersRes.json()) as { items: OrderWithApproval[] };
        setOrders(data.items);
      }
      if (productsRes.ok) {
        const data = (await productsRes.json()) as { items: BaleProduct[] };
        setProducts(data.items);
      }
      if (inquiriesRes.ok) {
        const data = (await inquiriesRes.json()) as {
          items: BulkInquiryRecord[];
        };
        setInquiries(data.items);
      }
      setGlobalNotice("Synced latest records from backend storage.");
    } catch {
      setGlobalNotice("Unable to refresh records. Check network or Cloudflare Access session.");
    } finally {
      setRefreshing(false);
    }
  };

  const handleMarkOrderPaid = async (orderId: string) => {
    updateOrderForm(orderId, { error: null, message: null });
    try {
      const res = await fetch("/api/admin/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, action: "mark_paid" }),
      });
      const data = (await res.json()) as {
        order?: OrderWithApproval;
        error?: string;
      };
      if (!res.ok || !data.order) {
        updateOrderForm(orderId, {
          error: data.error ?? "Failed to mark order paid.",
        });
        return;
      }
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? data.order! : o))
      );
      updateOrderForm(orderId, {
        message: "Order marked paid. Ready for bench inspection video upload.",
      });
    } catch {
      updateOrderForm(orderId, { error: "Network error marking order paid." });
    }
  };

  const handleUpdateOrderStatus = async (
    orderId: string,
    status: OrderStatus
  ) => {
    updateOrderForm(orderId, { error: null, message: null });
    try {
      const res = await fetch("/api/admin/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, action: "update_status", status }),
      });
      const data = (await res.json()) as {
        order?: OrderWithApproval;
        error?: string;
      };
      if (!res.ok || !data.order) {
        updateOrderForm(orderId, {
          error: data.error ?? "Failed to update order status.",
        });
        return;
      }
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? data.order! : o))
      );
      updateOrderForm(orderId, {
        message: `Order status updated to ${ORDER_STATUS_META[status].label}.`,
      });
    } catch {
      updateOrderForm(orderId, { error: "Network error updating order status." });
    }
  };

  const handleUploadAndAttachVideo = async (order: OrderWithApproval) => {
    const form = orderForms[order.id];
    if (!form) return;

    updateOrderForm(order.id, {
      uploading: true,
      progressPct: 0,
      message: null,
      error: null,
    });

    try {
      const isApprovedLocked = Boolean(order.approval?.approvedAt);
      if (isApprovedLocked && !form.replaceApprovedVideo) {
        throw new Error(
          "Inspection evidence is locked after buyer sign-off. Enable video replacement and upload a new file to issue a fresh approval request."
        );
      }
      if (isApprovedLocked && !form.file) {
        throw new Error(
          "Select a new inspection video file before replacing an already-approved video."
        );
      }

      let newlyUploadedKey: string | undefined;
      let r2Note = "";

      if (form.file) {
        const contentType = form.file.type || "video/mp4";
        const presignRes = await fetch("/api/admin/upload-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderId: order.id,
            filename: form.file.name,
            contentType,
            fileSizeBytes: form.file.size,
          }),
        });

        const presignData = (await presignRes.json()) as AdminUploadUrlResponse & {
          error?: string;
        };

        if (!presignRes.ok) {
          throw new Error(
            presignData.error ?? "Could not issue R2 presigned upload URL."
          );
        }

        if (!presignData.configured || !presignData.uploadUrl) {
          throw new Error(
            presignData.message ??
              "R2 S3 upload credentials are not configured, so the inspection video cannot be uploaded."
          );
        }

        await uploadFileDirectToR2(
          presignData.uploadUrl,
          form.file,
          contentType,
          (pct) => updateOrderForm(order.id, { progressPct: pct })
        );
        newlyUploadedKey = presignData.objectKey;
        r2Note = `Uploaded directly to private R2 (${presignData.objectKey}). `;
      }

      const scaleWeightNum = form.lotScaleWeightKg.trim()
        ? Number(form.lotScaleWeightKg)
        : undefined;
      const pieceCountNum = form.pieceCountVerified.trim()
        ? Number.parseInt(form.pieceCountVerified, 10)
        : undefined;

      const patchRes = await fetch("/api/admin/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: order.id,
          action: "attach_video",
          ...(newlyUploadedKey ? { r2ObjectKey: newlyUploadedKey } : {}),
          lotScaleWeightKg: scaleWeightNum,
          pieceCountVerified: pieceCountNum,
          videoNotes: form.videoNotes.trim() || null,
          notifyBuyer: form.notifyBuyer,
          replaceApprovedVideo: isApprovedLocked && form.replaceApprovedVideo,
        }),
      });

      const patchData = (await patchRes.json()) as {
        order?: OrderWithApproval;
        videoReady?: boolean;
        replacedApprovedRecord?: boolean;
        emailSent?: boolean;
        emailReason?: string;
        error?: string;
      };

      if (!patchRes.ok || !patchData.order) {
        throw new Error(
          patchData.error ?? "Failed to save inspection details."
        );
      }

      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? patchData.order! : o))
      );

      const emailStatus = patchData.emailSent
        ? "Resend email sent to buyer."
        : patchData.videoReady
          ? form.notifyBuyer
            ? `Email skipped (${patchData.emailReason ?? "no new ready notification needed"}).`
            : "Email notification skipped."
          : "Order remains awaiting R2 video; no ready email sent.";

      const actionLabel = patchData.replacedApprovedRecord
        ? "New approval token created (previous sign-off preserved)."
        : patchData.videoReady
          ? "Inspection video verified and ready."
          : "Draft bench notes saved.";

      updateOrderForm(order.id, {
        file: null,
        replaceApprovedVideo: false,
        uploading: false,
        progressPct: form.file ? 100 : 0,
        message: `${r2Note}${actionLabel} ${emailStatus}`,
        error: null,
      });
    } catch (err) {
      updateOrderForm(order.id, {
        uploading: false,
        error:
          err instanceof Error
            ? err.message
            : "Inspection video upload failed.",
      });
    }
  };

  const handleCopyApprovalUrl = async (token: string) => {
    const url = `${getPublicOrigin()}/approve/${encodeURIComponent(token)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedToken(token);
      window.setTimeout(() => {
        setCopiedToken((curr) => (curr === token ? null : curr));
      }, 2500);
    } catch {
      setGlobalNotice(`Approval link: ${url}`);
    }
  };

  const handleSaveProduct = async (slug: string) => {
    const draft = productDrafts[slug];
    const original = products.find((product) => product.slug === slug);
    if (!draft || !original) return;

    setProductDrafts((prev) => ({
      ...prev,
      [slug]: { ...draft, saving: true, saved: false, error: null },
    }));

    try {
      const res = await fetch("/api/admin/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug,
          ...(draft.stockCount !== String(original.stockCount) && {
            stockCount: draft.stockCount.trim() ? Number(draft.stockCount) : null,
            expectedStockCount: original.stockCount,
          }),
          ...(Number(draft.exFactoryUsd) !== original.exFactoryUsd && { exFactoryUsd: Number(draft.exFactoryUsd) }),
          ...(Number(draft.airDdpUsd) !== original.airDdpUsd && { airDdpUsd: Number(draft.airDdpUsd) }),
          ...(Number(draft.seaDdpUsd) !== original.seaDdpUsd && { seaDdpUsd: Number(draft.seaDdpUsd) }),
          ...(draft.active !== original.active && { active: draft.active }),
        }),
      });
      const data = (await res.json()) as {
        item?: BaleProduct;
        error?: string;
      };

      if (!res.ok || !data.item) {
        throw new Error(data.error ?? "Failed to update SKU.");
      }

      setProducts((prev) =>
        prev.map((p) => (p.slug === slug ? data.item! : p))
      );
      setProductDrafts((prev) => ({
        ...prev,
        [slug]: {
          stockCount: String(data.item!.stockCount),
          exFactoryUsd: String(data.item!.exFactoryUsd),
          airDdpUsd: String(data.item!.airDdpUsd),
          seaDdpUsd: String(data.item!.seaDdpUsd),
          active: data.item!.active !== false,
          saving: false,
          saved: true,
          error: null,
        },
      }));
    } catch (err) {
      setProductDrafts((prev) => ({
        ...prev,
        [slug]: {
          ...prev[slug],
          saving: false,
          saved: false,
          error: err instanceof Error ? err.message : "Save failed.",
        },
      }));
    }
  };

  const handleInquiryStatusChange = async (
    id: string,
    status: BulkInquiryStatus
  ) => {
    try {
      const res = await fetch("/api/admin/inquiries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      const data = (await res.json()) as { inquiry?: BulkInquiryRecord };
      if (res.ok && data.inquiry) {
        setInquiries((prev) =>
          prev.map((item) => (item.id === id ? data.inquiry! : item))
        );
      }
    } catch {
      setGlobalNotice("Failed to update inquiry status.");
    }
  };

  const pendingOrdersCount = orders.filter(
    (o) =>
      o.status === "pending_payment" || o.status === "paid_awaiting_video"
  ).length;
  const approvedOrdersCount = orders.filter(
    (o) => o.status === "approved_to_ship" || o.status === "shipped"
  ).length;
  const openInquiriesCount = inquiries.filter(
    (i) => i.status === "new" || i.status === "contacted"
  ).length;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Top Operator & Security Header */}
      <div className="border border-rule-strong bg-paper-ledger p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant={
                  operator.mode === "cloudflare-access" ? "forest" : "stamp"
                }
              >
                {operator.mode === "cloudflare-access" ? (
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                ) : (
                  <ShieldAlert className="size-3.5" aria-hidden="true" />
                )}
                <span>
                  {operator.mode === "cloudflare-access"
                    ? "Cloudflare Zero Trust Access"
                    : "Local Dev Bypass Active"}
                </span>
              </Badge>
              <span className="font-measurement text-xs text-ink-muted">
                Operator: {operator.email}
              </span>
            </div>
            <h1 className="mt-3 font-serif text-3xl font-medium tracking-tight text-ink">
              Guangzhou Export Operations Console
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-ink-muted">
              Manage direct-to-R2 pre-shipment inspection videos, bale stock and
              DDP tariffs, and 200 kg+ wholesale inquiries.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefreshAll}
              disabled={refreshing}
            >
              <RefreshCw
                className={cn("size-3.5", refreshing && "animate-spin")}
                aria-hidden="true"
              />
              <span>{refreshing ? "Syncing..." : "Refresh Ledger"}</span>
            </Button>
            <Link
              href="/approve/demo-lot-260408"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-[2px] border border-rule bg-paper-raised px-3.5 py-2 text-xs font-medium text-ink transition-colors hover:border-ink"
            >
              <ExternalLink className="size-3.5" aria-hidden="true" />
              <span>Preview Buyer Portal</span>
            </Link>
          </div>
        </div>

        {operator.mode === "dev-bypass" ? (
          <div className="mt-4 border border-stamp bg-stamp-soft px-4 py-3 text-xs leading-relaxed text-ink">
            <strong className="font-semibold text-stamp">
              Production Security Notice:
            </strong>{" "}
            <code className="font-measurement">CF_ACCESS_TEAM_DOMAIN</code> is
            unset, so local dev-bypass is active. Before deploying to production
            on Cloudflare Workers, create a Zero Trust Access policy for{" "}
            <code className="font-measurement">/admin</code> and{" "}
            <code className="font-measurement">/api/admin/*</code> and set{" "}
            <code className="font-measurement">CF_ACCESS_TEAM_DOMAIN</code> +{" "}
            <code className="font-measurement">CF_ACCESS_AUD</code>.
          </div>
        ) : null}

        {/* Cloudflare Binding & Service Status Bar */}
        <div className="mt-5 grid gap-2 border-t border-rule pt-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="border border-rule bg-paper px-3 py-2.5">
            <p className="font-measurement text-[11px] text-ink-muted">
              D1 Database (DB)
            </p>
            <p className="mt-1 font-measurement text-xs font-medium text-ink">
              {integration.storageMode === "d1"
                ? "Bound · Live D1"
                : integration.d1Bound
                  ? "Bound · Needs Migration"
                  : "Local Fallback Store"}
            </p>
          </div>
          <div className="border border-rule bg-paper px-3 py-2.5">
            <p className="font-measurement text-[11px] text-ink-muted">
              R2 Private Media (MEDIA)
            </p>
            <p className="mt-1 font-measurement text-xs font-medium text-ink">
              {integration.r2PresignConfigured
                ? "aws4fetch Presign Ready"
                : integration.r2Bound
                  ? "Bound · Set S3 Keys"
                  : "Unconfigured (Local)"}
            </p>
          </div>
          <div className="border border-rule bg-paper px-3 py-2.5">
            <p className="font-measurement text-[11px] text-ink-muted">
              Resend Email
            </p>
            <p className="mt-1 font-measurement text-xs font-medium text-ink">
              {integration.resendConfigured ? "API Key Active" : "Safe No-Op"}
            </p>
          </div>
          <div className="border border-rule bg-paper px-3 py-2.5">
            <p className="font-measurement text-[11px] text-ink-muted">
              PaymentProvider
            </p>
            <p className="mt-1 font-measurement text-xs font-medium text-ink">
              {integration.paymentProvider === "oceanpayment" &&
              integration.oceanpaymentConfigured
                ? "Oceanpayment Live"
                : integration.paymentProvider === "mock"
                  ? integration.webhookEnabled
                    ? "Mock · Webhook Test On"
                    : "Mock · Webhook Closed"
                  : "Unconfigured (Closed)"}
            </p>
          </div>
          <div className="border border-rule bg-paper px-3 py-2.5">
            <p className="font-measurement text-[11px] text-ink-muted">
              Floor Queue
            </p>
            <p className="mt-1 font-measurement text-xs font-medium text-ink">
              {orders.length} Orders · {inquiries.length} Bulk Leads
            </p>
          </div>
        </div>
      </div>

      {globalNotice ? (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 border border-forest bg-forest-soft px-4 py-2.5 font-measurement text-xs text-forest"
        >
          {globalNotice}
        </div>
      ) : null}

      {/* Tabs Navigation */}
      <div
        role="tablist"
        aria-label="Operations console sections"
        className="mt-6 flex flex-wrap gap-2 border-b border-rule-strong pb-3"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "orders"}
          onClick={() => setActiveTab("orders")}
          className={cn(
            "inline-flex min-h-11 items-center gap-2 rounded-[2px] border px-4 py-2 text-sm font-medium transition-colors cursor-pointer",
            activeTab === "orders"
              ? "border-forest bg-forest text-paper"
              : "border-rule bg-paper-ledger text-ink hover:border-ink"
          )}
        >
          <Video className="size-4" aria-hidden="true" />
          <span>Orders &amp; Pre-Shipment Videos</span>
          <span className="font-measurement text-xs opacity-85">
            ({orders.length})
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "products"}
          onClick={() => setActiveTab("products")}
          className={cn(
            "inline-flex min-h-11 items-center gap-2 rounded-[2px] border px-4 py-2 text-sm font-medium transition-colors cursor-pointer",
            activeTab === "products"
              ? "border-forest bg-forest text-paper"
              : "border-rule bg-paper-ledger text-ink hover:border-ink"
          )}
        >
          <Package className="size-4" aria-hidden="true" />
          <span>Bale Inventory &amp; Pricing</span>
          <span className="font-measurement text-xs opacity-85">
            ({products.length})
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "inquiries"}
          onClick={() => setActiveTab("inquiries")}
          className={cn(
            "inline-flex min-h-11 items-center gap-2 rounded-[2px] border px-4 py-2 text-sm font-medium transition-colors cursor-pointer",
            activeTab === "inquiries"
              ? "border-forest bg-forest text-paper"
              : "border-rule bg-paper-ledger text-ink hover:border-ink"
          )}
        >
          <Warehouse className="size-4" aria-hidden="true" />
          <span>200 kg+ Bulk Inquiries</span>
          <span className="font-measurement text-xs opacity-85">
            ({openInquiriesCount} open)
          </span>
        </button>
      </div>

      {/* TAB 1: ORDERS & DIRECT-TO-R2 VIDEO UPLOAD */}
      {activeTab === "orders" ? (
        <section aria-label="Orders and inspection video uploads" className="mt-6 space-y-6">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="border border-rule bg-paper-ledger p-4">
              <p className="font-measurement text-xs text-ink-muted">
                Pending / Awaiting Video
              </p>
              <p className="mt-1 font-measurement text-2xl font-medium text-ink">
                {pendingOrdersCount}
              </p>
            </div>
            <div className="border border-rule bg-paper-ledger p-4">
              <p className="font-measurement text-xs text-ink-muted">
                Cleared / Shipped
              </p>
              <p className="mt-1 font-measurement text-2xl font-medium text-forest">
                {approvedOrdersCount}
              </p>
            </div>
            <div className="border border-rule bg-paper-ledger p-4">
              <p className="font-measurement text-xs text-ink-muted">
                Video Storage Policy
              </p>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                Direct browser PUT via 10-min <code className="font-measurement">aws4fetch</code>{" "}
                presigned URL. Streamed privately via{" "}
                <code className="font-measurement">/api/media/inspection/[token]</code>.
              </p>
            </div>
          </div>

          {orders.length === 0 ? (
            <div className="border border-rule bg-paper-ledger p-8 text-center text-sm text-ink-muted">
              No bale orders recorded yet. Place a test order on any bale page
              to see it appear here immediately.
            </div>
          ) : (
            <div className="space-y-5">
              {orders.map((order) => {
                const statusMeta =
                  ORDER_STATUS_META[order.status] ??
                  ORDER_STATUS_META.pending_payment;
                const form = orderForms[order.id] ?? {
                  file: null,
                  lotScaleWeightKg: String(order.weightKg),
                  pieceCountVerified: "",
                  videoNotes: "",
                  notifyBuyer: true,
                  replaceApprovedVideo: false,
                  uploading: false,
                  progressPct: 0,
                  message: null,
                  error: null,
                };
                const isInspectionBlocked =
                  order.status === "pending_payment" ||
                  order.status === "cancelled" ||
                  order.status === "shipped";
                const isApprovedLocked = Boolean(order.approval?.approvedAt);
                const fieldsDisabled =
                  isInspectionBlocked ||
                  (isApprovedLocked && !form.replaceApprovedVideo);
                const canCancel =
                  order.status === "pending_payment" ||
                  order.status === "paid_awaiting_video" ||
                  order.status === "video_ready" ||
                  order.status === "approved_to_ship";
                const token = order.approval?.token;
                const approvalPath = token
                  ? `/approve/${encodeURIComponent(token)}`
                  : null;
                const approvalFullUrl = token
                  ? `${getPublicOrigin()}${approvalPath}`
                  : null;

                const whatsappMsg = approvalFullUrl
                  ? `Hi ${order.buyerName}, your Realism Thrift Global pre-shipment inspection video for order ${order.orderNumber} (${order.skuCode}) is ready for review. Watch and approve dispatch here: ${approvalFullUrl}`
                  : `Hi ${order.buyerName}, checking in regarding Realism Thrift Global order ${order.orderNumber}.`;

                return (
                  <article
                    key={order.id}
                    className="border border-rule-strong bg-paper-ledger"
                  >
                    {/* Order Header Bar */}
                    <div className="flex flex-col gap-3 border-b border-rule bg-paper-raised px-5 py-4 md:flex-row md:items-center md:justify-between">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-measurement text-sm font-semibold text-ink">
                          {order.orderNumber}
                        </span>
                        <Badge variant={statusMeta.variant}>
                          {statusMeta.label}
                        </Badge>
                        <Badge variant="default">{order.skuCode}</Badge>
                        <span className="font-measurement text-xs text-ink-muted">
                          {order.paymentProvider.toUpperCase()}
                          {order.paymentReference
                            ? ` · ${order.paymentReference}`
                            : ""}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {order.status === "pending_payment" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleMarkOrderPaid(order.id)}
                          >
                            Mark Mock Order Paid
                          </Button>
                        ) : null}
                        {order.status === "approved_to_ship" ? (
                          <Button
                            size="sm"
                            variant="default"
                            onClick={() =>
                              handleUpdateOrderStatus(order.id, "shipped")
                            }
                          >
                            Mark Dispatched / Shipped
                          </Button>
                        ) : null}
                        {canCancel ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              handleUpdateOrderStatus(order.id, "cancelled")
                            }
                          >
                            Cancel &amp; Release Stock
                          </Button>
                        ) : null}
                      </div>
                    </div>

                    <div className="grid gap-6 p-5 lg:grid-cols-12">
                      {/* Left Column: Buyer & Manifest */}
                      <div className="space-y-4 lg:col-span-5">
                        <div>
                          <h2 className="font-serif text-xl font-medium text-ink">
                            {order.productTitle}
                          </h2>
                          <p className="mt-1 font-measurement text-xs text-ink-muted">
                            {order.quantity} bale(s) · {order.weightKg} kg ·{" "}
                            {order.shippingMethod === "air_ddp"
                              ? "Air DDP (8–12d)"
                              : "Sea-Truck DDP (20–35d)"}{" "}
                            · {order.destinationRegion} ·{" "}
                            <strong className="text-ink">
                              {formatUsd(order.totalUsd, 2)}
                            </strong>
                          </p>
                        </div>

                        <dl className="divide-y divide-rule border border-rule bg-paper text-xs">
                          <div className="grid grid-cols-3 gap-2 px-3 py-2">
                            <dt className="font-measurement text-ink-muted">
                              Buyer
                            </dt>
                            <dd className="col-span-2 text-ink">
                              {order.buyerName}
                              {order.companyName
                                ? ` · ${order.companyName}`
                                : ""}
                            </dd>
                          </div>
                          <div className="grid grid-cols-3 gap-2 px-3 py-2">
                            <dt className="font-measurement text-ink-muted">
                              Email
                            </dt>
                            <dd className="col-span-2 break-all text-ink">
                              {order.buyerEmail}
                            </dd>
                          </div>
                          <div className="grid grid-cols-3 gap-2 px-3 py-2">
                            <dt className="font-measurement text-ink-muted">
                              WhatsApp
                            </dt>
                            <dd className="col-span-2 font-measurement text-forest">
                              {order.buyerWhatsapp}
                            </dd>
                          </div>
                          <div className="grid grid-cols-3 gap-2 px-3 py-2">
                            <dt className="font-measurement text-ink-muted">
                              DDP Address
                            </dt>
                            <dd className="col-span-2 text-ink">
                              {order.shippingAddress}
                            </dd>
                          </div>
                          {order.notes ? (
                            <div className="grid grid-cols-3 gap-2 px-3 py-2">
                              <dt className="font-measurement text-ink-muted">
                                Buyer Notes
                              </dt>
                              <dd className="col-span-2 text-ink">
                                {order.notes}
                              </dd>
                            </div>
                          ) : null}
                        </dl>

                        {/* Approval Link + WhatsApp Dispatch Controls */}
                        {token && approvalPath ? (
                          <div className="border border-rule bg-paper p-3.5">
                            <p className="font-measurement text-[11px] text-ink-muted">
                              Private Pre-Shipment Approval Portal
                            </p>
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleCopyApprovalUrl(token)}
                              >
                                {copiedToken === token ? (
                                  <Check className="size-3.5" aria-hidden="true" />
                                ) : (
                                  <Copy className="size-3.5" aria-hidden="true" />
                                )}
                                <span>
                                  {copiedToken === token
                                    ? "Copied Link"
                                    : "Copy /approve Link"}
                                </span>
                              </Button>

                              <a
                                href={buildBuyerWhatsAppLink(
                                  order.buyerWhatsapp,
                                  whatsappMsg
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-9 items-center gap-1.5 rounded-[2px] border border-forest bg-forest px-3.5 py-2 text-xs font-medium text-paper transition-colors hover:bg-forest-hover"
                              >
                                <MessageCircle
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                                <span>Send on WhatsApp</span>
                              </a>

                              <Link
                                href={approvalPath}
                                target="_blank"
                                className="inline-flex min-h-9 items-center gap-1.5 rounded-[2px] border border-rule bg-paper-ledger px-3 py-2 text-xs text-ink hover:border-ink"
                              >
                                <ExternalLink
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                                <span>Open Portal</span>
                              </Link>
                            </div>
                            <p className="mt-2 break-all font-measurement text-[11px] text-ink-muted">
                              {approvalPath}
                            </p>
                          </div>
                        ) : null}

                        {/* Anti-Chargeback Audit Trail (if signed off) */}
                        {order.approval?.approvedAt ? (
                          <div className="border border-forest bg-forest-soft p-3.5 text-xs">
                            <div className="flex items-center gap-1.5 font-measurement font-semibold text-forest">
                              <CheckCircle2
                                className="size-4"
                                aria-hidden="true"
                              />
                              <span>BUYER SIGN-OFF RECORDED IN D1</span>
                            </div>
                            <p className="mt-1.5 font-measurement text-[11px] text-ink">
                              UTC: {order.approval.approvedAt}
                            </p>
                            <p className="font-measurement text-[11px] text-ink">
                              IP: {order.approval.approvedIp ?? "—"}
                            </p>
                            <p className="mt-0.5 break-all font-measurement text-[11px] text-ink-muted">
                              UA: {order.approval.approvedUserAgent ?? "—"}
                            </p>
                          </div>
                        ) : null}
                      </div>

                      {/* Right Column: Direct-to-R2 Video Upload & Bench Log */}
                      <div className="border-t border-rule pt-4 lg:col-span-7 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-serif text-lg font-medium text-ink">
                            Bench Inspection Video &amp; Scale Log
                          </h3>
                          {order.approval?.r2ObjectKey ? (
                            <Badge variant="forest">
                              Private R2 Attached
                            </Badge>
                          ) : (
                            <Badge variant="default">No R2 Video Yet</Badge>
                          )}
                        </div>

                        {order.approval?.r2ObjectKey ? (
                          <p className="mt-1.5 break-all font-measurement text-[11px] text-forest">
                            R2 Key: {order.approval.r2ObjectKey}
                          </p>
                        ) : null}

                        <div className="mt-4 space-y-3.5">
                          {isInspectionBlocked ? (
                            <p className="border border-rule bg-paper px-3 py-2 text-xs text-ink-muted">
                              {order.status === "pending_payment"
                                ? "Mark payment settled before uploading inspection footage or moving this order to video_ready."
                                : `Inspection edits are closed for "${order.status}" orders.`}
                            </p>
                          ) : null}

                          {isApprovedLocked && order.status === "approved_to_ship" ? (
                            <div className="border border-forest bg-forest-soft px-3 py-2.5 text-xs text-ink">
                              <p className="font-medium text-forest">
                                Signed inspection evidence is locked.
                              </p>
                              <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs text-ink">
                                <input
                                  type="checkbox"
                                  checked={form.replaceApprovedVideo}
                                  onChange={(e) =>
                                    updateOrderForm(order.id, {
                                      replaceApprovedVideo: e.target.checked,
                                      error: null,
                                    })
                                  }
                                  className="h-4 w-4 accent-forest"
                                />
                                <span>
                                  Replace approved video with a new upload (preserves old sign-off record and requires new buyer confirmation)
                                </span>
                              </label>
                            </div>
                          ) : null}

                          <div>
                            <label
                              htmlFor={`video-file-${order.id}`}
                              className="block text-xs font-medium text-ink"
                            >
                              Inspection Video File (MP4 / MOV / WebM — direct
                              PUT to private R2)
                            </label>
                            <input
                              id={`video-file-${order.id}`}
                              type="file"
                              disabled={fieldsDisabled}
                              accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm"
                              onChange={(e) => {
                                const picked = e.target.files?.[0] ?? null;
                                updateOrderForm(order.id, {
                                  file: picked,
                                  error: null,
                                });
                              }}
                              className="mt-1.5 block w-full cursor-pointer rounded-[2px] border border-input bg-paper px-3 py-2 text-xs text-ink disabled:cursor-not-allowed disabled:opacity-50 file:mr-3 file:rounded-[2px] file:border-0 file:bg-forest file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-paper"
                            />
                            {form.file ? (
                              <p className="mt-1 font-measurement text-[11px] text-ink-muted">
                                Selected: {form.file.name} (
                                {(form.file.size / (1024 * 1024)).toFixed(2)}{" "}
                                MB)
                              </p>
                            ) : null}
                          </div>

                          <div className="grid gap-3 sm:grid-cols-2">
                            <div>
                              <label
                                htmlFor={`scale-kg-${order.id}`}
                                className="block text-xs font-medium text-ink"
                              >
                                Floor Scale Weight (kg)
                              </label>
                              <Input
                                id={`scale-kg-${order.id}`}
                                type="number"
                                step="0.1"
                                min="1"
                                disabled={fieldsDisabled}
                                value={form.lotScaleWeightKg}
                                onChange={(e) =>
                                  updateOrderForm(order.id, {
                                    lotScaleWeightKg: e.target.value,
                                  })
                                }
                                className="mt-1 min-h-10 font-measurement text-sm"
                              />
                            </div>
                            <div>
                              <label
                                htmlFor={`piece-count-${order.id}`}
                                className="block text-xs font-medium text-ink"
                              >
                                Verified Piece Count
                              </label>
                              <Input
                                id={`piece-count-${order.id}`}
                                type="number"
                                step="1"
                                min="1"
                                disabled={fieldsDisabled}
                                placeholder="e.g. 30"
                                value={form.pieceCountVerified}
                                onChange={(e) =>
                                  updateOrderForm(order.id, {
                                    pieceCountVerified: e.target.value,
                                  })
                                }
                                className="mt-1 min-h-10 font-measurement text-sm"
                              />
                            </div>
                          </div>

                          <div>
                            <label
                              htmlFor={`video-notes-${order.id}`}
                              className="block text-xs font-medium text-ink"
                            >
                              Grader Bench Notes (shown to buyer on approval
                              certificate)
                            </label>
                            <Textarea
                              id={`video-notes-${order.id}`}
                              disabled={fieldsDisabled}
                              value={form.videoNotes}
                              onChange={(e) =>
                                updateOrderForm(order.id, {
                                  videoNotes: e.target.value,
                                })
                              }
                              placeholder="e.g. Bench #4 scale 18.2 kg. 30 hoodies counted, 28 clean Grade A, 2 subtle sleeve fade..."
                              className="mt-1 min-h-20 text-sm"
                            />
                          </div>

                          <label className="flex cursor-pointer items-center gap-2 text-xs text-ink">
                            <input
                              type="checkbox"
                              checked={form.notifyBuyer}
                              onChange={(e) =>
                                updateOrderForm(order.id, {
                                  notifyBuyer: e.target.checked,
                                })
                              }
                              className="h-4 w-4 accent-forest"
                            />
                            <span>
                              Send &ldquo;Inspection Video Ready&rdquo; email
                              via Resend to {order.buyerEmail}
                            </span>
                          </label>

                          {form.uploading && form.progressPct > 0 ? (
                            <div className="space-y-1">
                              <div className="h-2 w-full border border-rule bg-paper">
                                <div
                                  className="h-full bg-forest transition-all"
                                  style={{ width: `${form.progressPct}%` }}
                                />
                              </div>
                              <p className="font-measurement text-[11px] text-ink-muted">
                                Uploading directly to private R2:{" "}
                                {form.progressPct}%
                              </p>
                            </div>
                          ) : null}

                          {form.error ? (
                            <p
                              role="alert"
                              className="border border-stamp bg-stamp-soft px-3 py-2 text-xs text-stamp"
                            >
                              {form.error}
                            </p>
                          ) : null}

                          {form.message ? (
                            <p
                              role="status"
                              aria-live="polite"
                              className="border border-forest bg-forest-soft px-3 py-2 text-xs text-forest"
                            >
                              {form.message}
                            </p>
                          ) : null}

                          <Button
                            size="sm"
                            disabled={
                              form.uploading ||
                              fieldsDisabled ||
                              (isApprovedLocked && !form.file)
                            }
                            onClick={() => handleUploadAndAttachVideo(order)}
                          >
                            <Upload className="size-3.5" aria-hidden="true" />
                            <span>
                              {form.uploading
                                ? "Uploading & Saving..."
                                : isApprovedLocked && form.replaceApprovedVideo
                                  ? "Upload Replacement Video & Re-Open Sign-Off"
                                  : form.file
                                    ? "Upload Video to R2 & Mark Ready"
                                    : order.approval?.r2ObjectKey
                                      ? "Update Bench Log"
                                      : "Save Draft Bench Notes"}
                            </span>
                          </Button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      {/* TAB 2: BALE INVENTORY & DDP PRICING */}
      {activeTab === "products" ? (
        <section aria-label="Bale inventory and DDP pricing" className="mt-6">
          <div className="border border-rule-strong bg-paper-ledger">
            <div className="border-b border-rule bg-paper-raised px-5 py-3.5">
              <h2 className="font-serif text-xl font-medium text-ink">
                12 Sample Bale SKUs — Stock &amp; DDP Rate Ledger
              </h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Edits persist directly to Cloudflare D1{" "}
                <code className="font-measurement">products</code> (or local
                runtime store during preview).
              </p>
            </div>

            <div
              className="ledger-table-wrapper"
              role="region"
              aria-label="Bale inventory pricing table"
              tabIndex={0}
            >
              <table className="w-full border-collapse text-left text-sm">
                <caption className="sr-only">
                  Editable inventory counts and Ex-Factory, Sea-Truck DDP, and
                  Air DDP prices for all 12 vintage bale SKUs
                </caption>
                <thead>
                  <tr className="border-b border-rule-strong bg-paper text-xs text-ink-muted">
                    <th scope="col" className="px-4 py-3 font-measurement font-medium">
                      SKU / Bale
                    </th>
                    <th scope="col" className="px-3 py-3 font-measurement font-medium">
                      Weight / Pcs
                    </th>
                    <th scope="col" className="px-3 py-3 font-measurement font-medium">
                      Stock
                    </th>
                    <th scope="col" className="px-3 py-3 font-measurement font-medium">
                      Ex-Factory ($)
                    </th>
                    <th scope="col" className="px-3 py-3 font-measurement font-medium">
                      Sea-Truck DDP ($)
                    </th>
                    <th scope="col" className="px-3 py-3 font-measurement font-medium">
                      Air DDP ($)
                    </th>
                    <th scope="col" className="px-3 py-3 font-measurement font-medium">
                      Avg $/pc (Sea)
                    </th>
                    <th scope="col" className="px-3 py-3 font-measurement font-medium">
                      Listing
                    </th>
                    <th scope="col" className="px-4 py-3 font-measurement font-medium">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {products.map((product) => {
                    const draft = productDrafts[product.slug] ?? {
                      stockCount: String(product.stockCount),
                      exFactoryUsd: String(product.exFactoryUsd),
                      airDdpUsd: String(product.airDdpUsd),
                      seaDdpUsd: String(product.seaDdpUsd),
                      active: product.active !== false,
                      saving: false,
                      saved: false,
                      error: null,
                    };
                    const avgPcs = Math.round(
                      (product.pieceCountMin + product.pieceCountMax) / 2
                    );
                    const seaNum = Number(draft.seaDdpUsd) || product.seaDdpUsd;
                    const seaPerPiece = seaNum / Math.max(1, avgPcs);

                    return (
                      <tr
                        key={product.slug}
                        className="align-top hover:bg-paper/70"
                      >
                        <th scope="row" className="px-4 py-3 font-normal">
                          <div className="font-measurement text-xs font-semibold text-forest">
                            {product.skuCode}
                          </div>
                          <div className="font-medium text-ink">
                            {product.title}
                          </div>
                          <div className="font-measurement text-[11px] text-ink-muted">
                            {product.category} · {product.tier} · {product.grade}
                          </div>
                        </th>
                        <td className="px-3 py-3 font-measurement text-xs text-ink">
                          <div>{product.weightKg} kg</div>
                          <div className="text-ink-muted">
                            {product.pieceCountMin}–{product.pieceCountMax} pcs
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <Input
                            aria-label={`Stock count for ${product.skuCode}`}
                            type="number"
                            min="0"
                            step="1"
                            value={draft.stockCount}
                            onChange={(e) =>
                              setProductDrafts((prev) => ({
                                ...prev,
                                [product.slug]: {
                                  ...draft,
                                  stockCount: e.target.value,
                                  saved: false,
                                },
                              }))
                            }
                            className="min-h-9 w-20 px-2 py-1 font-measurement text-xs"
                          />
                        </td>
                        <td className="px-3 py-3">
                          <Input
                            aria-label={`Ex-Factory USD for ${product.skuCode}`}
                            type="number"
                            min="1"
                            step="1"
                            value={draft.exFactoryUsd}
                            onChange={(e) =>
                              setProductDrafts((prev) => ({
                                ...prev,
                                [product.slug]: {
                                  ...draft,
                                  exFactoryUsd: e.target.value,
                                  saved: false,
                                },
                              }))
                            }
                            className="min-h-9 w-24 px-2 py-1 font-measurement text-xs"
                          />
                        </td>
                        <td className="px-3 py-3">
                          <Input
                            aria-label={`Sea-Truck DDP USD for ${product.skuCode}`}
                            type="number"
                            min="1"
                            step="1"
                            value={draft.seaDdpUsd}
                            onChange={(e) =>
                              setProductDrafts((prev) => ({
                                ...prev,
                                [product.slug]: {
                                  ...draft,
                                  seaDdpUsd: e.target.value,
                                  saved: false,
                                },
                              }))
                            }
                            className="min-h-9 w-24 px-2 py-1 font-measurement text-xs"
                          />
                        </td>
                        <td className="px-3 py-3">
                          <Input
                            aria-label={`Air DDP USD for ${product.skuCode}`}
                            type="number"
                            min="1"
                            step="1"
                            value={draft.airDdpUsd}
                            onChange={(e) =>
                              setProductDrafts((prev) => ({
                                ...prev,
                                [product.slug]: {
                                  ...draft,
                                  airDdpUsd: e.target.value,
                                  saved: false,
                                },
                              }))
                            }
                            className="min-h-9 w-24 px-2 py-1 font-measurement text-xs"
                          />
                        </td>
                        <td className="px-3 py-3 font-measurement text-xs text-ink">
                          {formatUsd(seaPerPiece, 2)}/pc
                        </td>
                        <td className="px-3 py-3">
                          <label className="inline-flex cursor-pointer items-center gap-1.5 font-measurement text-xs text-ink">
                            <input
                              type="checkbox"
                              aria-label={`Active listing for ${product.skuCode}`}
                              checked={draft.active}
                              onChange={(e) =>
                                setProductDrafts((prev) => ({
                                  ...prev,
                                  [product.slug]: {
                                    ...draft,
                                    active: e.target.checked,
                                    saved: false,
                                  },
                                }))
                              }
                              className="h-4 w-4 accent-forest"
                            />
                            <span>{draft.active ? "Active" : "Paused"}</span>
                          </label>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col items-start gap-1">
                            <Button
                              size="sm"
                              variant={draft.saved ? "subtle" : "default"}
                              disabled={draft.saving}
                              onClick={() => handleSaveProduct(product.slug)}
                            >
                              {draft.saving
                                ? "Saving..."
                                : draft.saved
                                  ? "Saved"
                                  : "Save"}
                            </Button>
                            {draft.error ? (
                              <span className="text-[11px] text-stamp">
                                {draft.error}
                              </span>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      ) : null}

      {/* TAB 3: 200 KG+ BULK INQUIRIES */}
      {activeTab === "inquiries" ? (
        <section aria-label="200 kg plus bulk inquiries" className="mt-6 space-y-4">
          {inquiries.length === 0 ? (
            <div className="border border-rule bg-paper-ledger p-8 text-center text-sm text-ink-muted">
              No 200 kg+ bulk inquiries logged yet. Submissions from{" "}
              <Link href="/bulk" className="underline">
                /bulk
              </Link>{" "}
              appear here automatically.
            </div>
          ) : (
            inquiries.map((inq) => (
              <article
                key={inq.id}
                className="border border-rule-strong bg-paper-ledger p-5"
              >
                <div className="flex flex-col gap-3 border-b border-rule pb-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-serif text-xl font-medium text-ink">
                        {inq.businessName}
                      </h2>
                      <Badge variant="forest">{inq.targetWeightKg} kg</Badge>
                      <Badge variant="default">{inq.categoryFocus}</Badge>
                      {inq.priorTrialOrderNumber ? (
                        <Badge variant="stamp">
                          Verify trial credit
                        </Badge>
                      ) : null}
                    </div>
                    <p className="mt-1 font-measurement text-xs text-ink-muted">
                      {inq.contactName} · {inq.email} · Destination:{" "}
                      {inq.destinationCountry}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <label className="sr-only" htmlFor={`inq-status-${inq.id}`}>
                      Inquiry status for {inq.businessName}
                    </label>
                    <select
                      id={`inq-status-${inq.id}`}
                      value={inq.status}
                      onChange={(e) =>
                        handleInquiryStatusChange(
                          inq.id,
                          e.target.value as BulkInquiryStatus
                        )
                      }
                      className="min-h-9 rounded-[2px] border border-input bg-paper px-3 py-1.5 font-measurement text-xs text-ink"
                    >
                      {INQUIRY_STATUS_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          Status: {opt}
                        </option>
                      ))}
                    </select>

                    <a
                      href={buildBuyerWhatsAppLink(
                        inq.whatsapp,
                        `Hi ${inq.contactName}, this is the Realism Thrift Global Guangzhou export desk following up on your ${inq.targetWeightKg} kg (${inq.categoryFocus}) bulk quote request for ${inq.businessName}.`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-[2px] border border-forest bg-forest px-3.5 py-1.5 text-xs font-medium text-paper hover:bg-forest-hover"
                    >
                      <MessageCircle className="size-3.5" aria-hidden="true" />
                      <span>Reply on WhatsApp</span>
                    </a>
                  </div>
                </div>

                <div className="mt-3 grid gap-3 text-xs sm:grid-cols-4">
                  <div>
                    <span className="block font-measurement text-ink-muted">
                      WhatsApp
                    </span>
                    <span className="font-measurement text-ink">
                      {inq.whatsapp}
                    </span>
                  </div>
                  <div>
                    <span className="block font-measurement text-ink-muted">
                      Shipping Preference
                    </span>
                    <span className="font-measurement text-ink">
                      {inq.shippingPreference}
                    </span>
                  </div>
                  <div>
                    <span className="block font-measurement text-ink-muted">
                      Prior Trial Order
                    </span>
                    <span className="font-measurement text-ink">
                      {inq.priorTrialOrderNumber ?? "None supplied"}
                    </span>
                  </div>
                  <div>
                    <span className="block font-measurement text-ink-muted">
                      Logged (UTC)
                    </span>
                    <span className="font-measurement text-ink">
                      {inq.createdAt.slice(0, 19).replace("T", " ")}
                    </span>
                  </div>
                </div>

                {inq.notes ? (
                  <p className="mt-3 border-t border-rule pt-3 text-sm text-ink">
                    {inq.notes}
                  </p>
                ) : null}
              </article>
            ))
          )}
        </section>
      ) : null}
    </div>
  );
}

import type { Metadata } from "next";
import { headers } from "next/headers";
import { ShieldAlert } from "lucide-react";
import {
  getCfEnv,
  getIntegrationStatus,
  listBulkInquiries,
  listOrdersWithApprovals,
  listProducts,
  releaseExpiredPendingOrders,
} from "@/db";
import { verifyAdminHeaders } from "@/lib/auth/cf-access";
import { AdminConsoleClient } from "@/components/admin/admin-console-client";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Operations Console",
  description:
    "Cloudflare Access protected operations console for pre-shipment inspection videos, bale inventory, and bulk wholesale inquiries.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AdminPage() {
  const reqHeaders = await headers();
  const auth = await verifyAdminHeaders(reqHeaders);

  if (!auth.authenticated) {
    return (
      <>
        <SiteHeader />
        <main id="main-content" className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
          <div className="border border-stamp bg-paper-ledger p-8">
            <div className="inline-flex items-center gap-2 border border-stamp bg-stamp-soft px-3 py-1 font-measurement text-xs text-stamp">
              <ShieldAlert className="size-4" aria-hidden="true" />
              <span>HTTP {auth.status} · ACCESS RESTRICTED</span>
            </div>
            <h1 className="mt-4 font-serif text-3xl font-medium text-ink">
              Cloudflare Zero Trust Access Required
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">
              {auth.error}
            </p>
            <p className="mt-4 font-measurement text-xs text-ink-muted">
              Sign in through your organization&apos;s Cloudflare Access policy
              for realismthriftglobal.com/admin.
            </p>
          </div>
        </main>
        <SiteFooter />
      </>
    );
  }

  await releaseExpiredPendingOrders();

  const [env, integration, ordersRes, productsRes, inquiriesRes] =
    await Promise.all([
      getCfEnv(),
      getIntegrationStatus(),
      listOrdersWithApprovals(),
      listProducts({ includeInactive: true }),
      listBulkInquiries(),
    ]);

  return (
    <>
      <SiteHeader />
      <main id="main-content" className="min-h-[70dvh] bg-paper pb-16">
        <AdminConsoleClient
          operator={auth}
          integration={integration}
          initialOrders={ordersRes.items}
          initialProducts={productsRes.items}
          initialInquiries={inquiriesRes.items}
          siteUrl={env.NEXT_PUBLIC_SITE_URL}
        />
      </main>
      <SiteFooter />
    </>
  );
}

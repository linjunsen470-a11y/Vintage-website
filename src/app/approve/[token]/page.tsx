import * as React from "react";
import type { Metadata } from "next";
import type { ApprovalPortalPayload } from "@/lib/api-types";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { ApprovalPortalClient } from "@/components/approve/approval-portal-client";

interface ApprovalPageProps {
  params: Promise<{ token: string }>;
}

export const metadata: Metadata = {
  title: "Pre-Shipment Video Approval Portal",
  description:
    "Private Guangzhou bench inspection certificate and buyer dispatch sign-off portal for Realism Thrift Global.",
  robots: {
    index: false,
    follow: false,
  },
};

const DEMO_TOKEN = "demo-lot-260408";

const DEMO_APPROVAL_DATA: ApprovalPortalPayload = {
  token: DEMO_TOKEN,
  orderNumber: "RTG-260408-DEMO",
  orderStatus: "video_ready",
  productTitle: "90s Heavyweight Pullover Hoodies",
  skuCode: "RTG-HD-18A",
  weightKg: 18,
  quantity: 1,
  shippingMethod: "air_ddp",
  destinationRegion: "US",
  totalUsd: 398,
  buyerName: "Hannah Lindholm (Sample Buyer)",
  buyerWhatsapp: "+1 917 555 0148",
  videoUrl: null,
  videoPosterUrl: "/images/inspection-video-still.jpg",
  videoNotes:
    "Full 18.2 kg lot weighed live on Guangzhou Bay 3 floor scale. 30 heavyweight pullover hoodies counted: 26 clean Grade A (boxy 420–500 gsm cotton fleece), 3 authentic sun-fade patina pieces, 1 minor cuff pin-fray shown at 01:42. Random pit-to-pit spot checks confirmed US/EU M–XL flat specs (23\"–27\"). Ready for moisture-lined compression upon your sign-off.",
  lotScaleWeightKg: 18.2,
  pieceCountVerified: 30,
  approvedAt: null,
  approvedIp: null,
  approvedUserAgent: null,
  createdAt: "2026-12-26T09:15:00.000Z",
};

export default async function ApprovalPortalPage({
  params,
}: ApprovalPageProps) {
  const { token } = await params;
  const isDemo = token === DEMO_TOKEN;

  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      <SiteHeader />

      <main
        id="main-content"
        className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8"
      >
        <ApprovalPortalClient
          token={token}
          initialData={isDemo ? DEMO_APPROVAL_DATA : null}
          isDemo={isDemo}
        />
      </main>

      <SiteFooter />
    </div>
  );
}

import { Injectable, OnApplicationBootstrap } from "@nestjs/common";
import {
  EventBus,
  Logger,
  OrderStateTransitionEvent,
  PluginCommonModule,
  VendurePlugin,
} from "@vendure/core";
import { Resend } from "resend";
import {
  BaleInspectionApprovedEvent,
  BaleInspectionDisputedEvent,
  BaleInspectionVideoReadyEvent,
} from "../bale-inspection/bale-inspection.events";

function getEmailConfig() {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return null;
  return {
    resend: new Resend(apiKey),
    from:
      process.env.RESEND_FROM_EMAIL?.trim() ||
      "RealismThrift Global <orders@realismthriftglobal.com>",
    warehouseEmail: process.env.WAREHOUSE_NOTIFY_EMAIL?.trim(),
    storefrontUrl: (
      process.env.STOREFRONT_URL?.trim() || "https://realismthriftglobal.com"
    ).replace(/\/+$/, ""),
  };
}

@Injectable()
class ResendOrderNotificationListener implements OnApplicationBootstrap {
  constructor(private readonly eventBus: EventBus) {}

  onApplicationBootstrap() {
    this.eventBus.ofType(OrderStateTransitionEvent).subscribe((event) => {
      void this.handleOrderTransition(event);
    });
    this.eventBus.ofType(BaleInspectionVideoReadyEvent).subscribe((event) => {
      void this.handleVideoReady(event);
    });
    this.eventBus.ofType(BaleInspectionApprovedEvent).subscribe((event) => {
      void this.handleVideoApproved(event);
    });
    this.eventBus.ofType(BaleInspectionDisputedEvent).subscribe((event) => {
      void this.handleVideoDisputed(event);
    });
  }

  private async handleOrderTransition(event: OrderStateTransitionEvent) {
    const cfg = getEmailConfig();
    if (!cfg) return;

    const buyerEmail = event.order.customer?.emailAddress;
    if (!buyerEmail) return;

    const totalFormatted = `${event.order.currencyCode} ${(
      event.order.totalWithTax / 100
    ).toFixed(2)}`;

    try {
      if (event.toState === "PaymentSettled") {
        await cfg.resend.emails.send({
          from: cfg.from,
          to: buyerEmail,
          subject: `Payment confirmed · Order ${event.order.code}`,
          text: `Thank you for your RealismThrift Global order (${event.order.code}, ${totalFormatted}). Our Guangzhou team is now preparing your bale and will email your private pre-shipment inspection video before dispatch.`,
        });
        if (cfg.warehouseEmail) {
          await cfg.resend.emails.send({
            from: cfg.from,
            to: cfg.warehouseEmail,
            subject: `[Warehouse Queue] Film inspection video for ${event.order.code}`,
            text: `Order ${event.order.code} (${totalFormatted}) is paid and queued for bale filming and R2 inspection upload.`,
          });
        }
      } else if (event.toState === "Shipped") {
        await cfg.resend.emails.send({
          from: cfg.from,
          to: buyerEmail,
          subject: `Your bale has shipped · Order ${event.order.code}`,
          text: `Order ${event.order.code} has been dispatched after your pre-shipment video approval. Track your parcel from your RealismThrift Global account.`,
        });
      }
    } catch (err) {
      Logger.error(
        `Resend email error for order ${event.order.code}: ${
          err instanceof Error ? err.message : String(err)
        }`,
        "ResendEmailPlugin"
      );
    }
  }

  private async handleVideoReady(event: BaleInspectionVideoReadyEvent) {
    const cfg = getEmailConfig();
    if (!cfg) return;

    const buyerEmail = event.order.customer?.emailAddress;
    if (!buyerEmail) return;

    const approvalUrl = `${cfg.storefrontUrl}/approve/${encodeURIComponent(
      event.approvalToken
    )}`;
    const details = [
      `Order: ${event.order.code}`,
      `SKU: ${event.record.skuCode} (v${event.record.videoVersion}, covers ${event.record.coveredQuantity} bale(s))`,
      event.record.scaleWeightKg != null
        ? `Scale weight: ${event.record.scaleWeightKg} kg`
        : null,
      event.record.verifiedPieceCount != null
        ? `Verified piece count: ${event.record.verifiedPieceCount}`
        : null,
      event.record.warehouseNotes
        ? `Warehouse notes: ${event.record.warehouseNotes}`
        : null,
      "",
      `Review and approve or request reinspection here: ${approvalUrl}`,
    ]
      .filter((line): line is string => line !== null)
      .join("\n");

    try {
      await cfg.resend.emails.send({
        from: cfg.from,
        to: buyerEmail,
        subject: `Inspection video ready · Order ${event.order.code} (${event.record.skuCode} v${event.record.videoVersion})`,
        text: `Your private Guangzhou pre-shipment inspection video is ready for review.\n\n${details}`,
      });
    } catch (err) {
      Logger.error(
        `Resend video-ready email error for order ${event.order.code}: ${
          err instanceof Error ? err.message : String(err)
        }`,
        "ResendEmailPlugin"
      );
    }
  }

  private async handleVideoApproved(event: BaleInspectionApprovedEvent) {
    const cfg = getEmailConfig();
    if (!cfg) return;

    const buyerEmail = event.order.customer?.emailAddress;
    const approvedAt = event.record.approvedAt
      ? event.record.approvedAt.toISOString()
      : new Date().toISOString();

    try {
      if (buyerEmail) {
        await cfg.resend.emails.send({
          from: cfg.from,
          to: buyerEmail,
          subject: `Inspection approved · Order ${event.order.code} (${event.record.skuCode} v${event.record.videoVersion})`,
          text: [
            `We recorded your pre-shipment inspection sign-off.`,
            `Order: ${event.order.code}`,
            `SKU: ${event.record.skuCode} (v${event.record.videoVersion})`,
            `Approved at (UTC): ${approvedAt}`,
            `Recorded IP: ${event.record.approvedIp ?? "unknown"}`,
            event.allLinesApproved
              ? "All bale lines are now approved and queued for dispatch."
              : "Remaining bale lines on this order still await your approval before shipment.",
          ].join("\n"),
        });
      }
      if (event.allLinesApproved && cfg.warehouseEmail) {
        await cfg.resend.emails.send({
          from: cfg.from,
          to: cfg.warehouseEmail,
          subject: `[Dispatch Ready] All inspection videos approved for ${event.order.code}`,
          text: `Order ${event.order.code} passed buyer video sign-off across all bale lines (latest: ${event.record.skuCode} v${event.record.videoVersion} at ${approvedAt}). You may now create and ship fulfillment.`,
        });
      }
    } catch (err) {
      Logger.error(
        `Resend approval email error for order ${event.order.code}: ${
          err instanceof Error ? err.message : String(err)
        }`,
        "ResendEmailPlugin"
      );
    }
  }

  private async handleVideoDisputed(event: BaleInspectionDisputedEvent) {
    const cfg = getEmailConfig();
    if (!cfg || !cfg.warehouseEmail) return;

    try {
      await cfg.resend.emails.send({
        from: cfg.from,
        to: cfg.warehouseEmail,
        subject: `[Reinspection Requested] Order ${event.order.code} (${event.record.skuCode} v${event.record.videoVersion})`,
        text: [
          `The buyer requested reinspection for order ${event.order.code}.`,
          `SKU: ${event.record.skuCode} (v${event.record.videoVersion})`,
          `Reason: ${event.reason || "No reason provided."}`,
          "Shipment remains blocked until a new inspection video version is uploaded and approved.",
        ].join("\n"),
      });
    } catch (err) {
      Logger.error(
        `Resend dispute alert error for order ${event.order.code}: ${
          err instanceof Error ? err.message : String(err)
        }`,
        "ResendEmailPlugin"
      );
    }
  }
}

@VendurePlugin({
  imports: [PluginCommonModule],
  providers: [ResendOrderNotificationListener],
  compatibility: "^3.0.0",
})
export class ResendEmailPlugin {}

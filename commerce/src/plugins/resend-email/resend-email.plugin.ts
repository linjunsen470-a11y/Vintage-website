import { Injectable, OnApplicationBootstrap } from "@nestjs/common";
import {
  EventBus,
  Logger,
  OrderStateTransitionEvent,
  PluginCommonModule,
  VendurePlugin,
} from "@vendure/core";
import { Resend } from "resend";

@Injectable()
class ResendOrderNotificationListener implements OnApplicationBootstrap {
  constructor(private readonly eventBus: EventBus) {}

  onApplicationBootstrap() {
    this.eventBus.ofType(OrderStateTransitionEvent).subscribe((event) => {
      void this.handleOrderTransition(event);
    });
  }

  private async handleOrderTransition(event: OrderStateTransitionEvent) {
    const apiKey = process.env.RESEND_API_KEY?.trim();
    if (!apiKey) return;

    const from =
      process.env.RESEND_FROM_EMAIL?.trim() ||
      "RealismThrift Global <orders@realismthriftglobal.com>";
    const warehouseEmail = process.env.WAREHOUSE_NOTIFY_EMAIL?.trim();
    const buyerEmail = event.order.customer?.emailAddress;
    if (!buyerEmail) return;

    const resend = new Resend(apiKey);
    const totalFormatted = `${event.order.currencyCode} ${(
      event.order.totalWithTax / 100
    ).toFixed(2)}`;

    try {
      if (event.toState === "PaymentSettled") {
        await resend.emails.send({
          from,
          to: buyerEmail,
          subject: `Payment confirmed · Order ${event.order.code}`,
          text: `Thank you for your RealismThrift Global order (${event.order.code}, ${totalFormatted}). Our Guangzhou team is now preparing your bale and will email your private pre-shipment inspection video before dispatch.`,
        });
        if (warehouseEmail) {
          await resend.emails.send({
            from,
            to: warehouseEmail,
            subject: `[Warehouse Queue] Film inspection video for ${event.order.code}`,
            text: `Order ${event.order.code} (${totalFormatted}) is paid and queued for bale filming and R2 inspection upload.`,
          });
        }
      } else if (event.toState === "Shipped") {
        await resend.emails.send({
          from,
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
}

@VendurePlugin({
  imports: [PluginCommonModule],
  providers: [ResendOrderNotificationListener],
  compatibility: "^3.0.0",
})
export class ResendEmailPlugin {}

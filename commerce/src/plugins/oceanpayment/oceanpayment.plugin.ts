import { Body, Controller, HttpCode, Post, Res } from "@nestjs/common";
import {
  Logger,
  OrderService,
  PluginCommonModule,
  RequestContextService,
  VendurePlugin,
} from "@vendure/core";
import type { Response } from "express";
import {
  computeOceanpaymentWebhookSign,
  constantTimeEqualHex,
  resolveOceanpaymentTerminal,
} from "./oceanpayment.crypto";

@Controller("webhooks")
class OceanpaymentWebhookController {
  constructor(
    private readonly orderService: OrderService,
    private readonly requestContextService: RequestContextService
  ) {}

  @Post("oceanpayment")
  @HttpCode(200)
  async handleWebhook(
    @Body() payload: Record<string, string | undefined>,
    @Res() res: Response
  ) {
    const secureCode = process.env.OCEANPAYMENT_SECURE_CODE?.trim();
    const account = process.env.OCEANPAYMENT_ACCOUNT?.trim();
    if (!secureCode || !account) {
      res.status(503).send("Oceanpayment webhook is not configured.");
      return;
    }

    const orderNumber = (payload.order_number ?? "").trim();
    const receivedSign = (payload.signValue ?? "").trim().toUpperCase();
    const orderCurrency = (payload.order_currency ?? "USD").trim().toUpperCase();
    const terminal =
      (payload.terminal ?? "").trim() ||
      resolveOceanpaymentTerminal(orderCurrency);

    if (!orderNumber || !receivedSign) {
      res.status(400).send("Missing order_number or signValue.");
      return;
    }

    const expectedSign = computeOceanpaymentWebhookSign({
      account: (payload.account ?? "").trim() || account,
      terminal,
      orderNumber,
      orderCurrency,
      orderAmount: payload.order_amount ?? "0.00",
      orderNotes: payload.order_notes ?? "",
      cardNumber: payload.card_number ?? "",
      paymentId: payload.payment_id ?? "",
      paymentAuthType: payload.payment_authType ?? "",
      paymentStatus: payload.payment_status ?? "",
      paymentDetails: payload.payment_details ?? "",
      paymentRisk: payload.payment_risk ?? "",
      secureCode,
    });

    if (!constantTimeEqualHex(receivedSign, expectedSign)) {
      Logger.warn(
        `Rejected Oceanpayment webhook with invalid signature for order ${orderNumber}`,
        "OceanpaymentPlugin"
      );
      res.status(400).send("Invalid signature.");
      return;
    }

    // Oceanpayment payment_status: "1" = success, "0" = failed, "-1" = pending review
    if (payload.payment_status === "1") {
      try {
        const ctx = await this.requestContextService.create({
          apiType: "admin",
        });
        const order = await this.orderService.findOneByCode(ctx, orderNumber, [
          "payments",
        ]);
        if (order) {
          const authPayment = order.payments?.find(
            (p) => p.state === "Authorized"
          );
          if (authPayment) {
            await this.orderService.settlePayment(ctx, authPayment.id);
          }
        }
      } catch (err) {
        Logger.error(
          `Failed to settle Oceanpayment order ${orderNumber}: ${
            err instanceof Error ? err.message : String(err)
          }`,
          "OceanpaymentPlugin"
        );
        res.status(500).send("Settlement error.");
        return;
      }
    }

    // Oceanpayment requires literal "receive-ok" acknowledgment
    res.type("text/plain").status(200).send("receive-ok");
  }
}

@VendurePlugin({
  imports: [PluginCommonModule],
  controllers: [OceanpaymentWebhookController],
  compatibility: "^3.0.0",
})
export class OceanpaymentPlugin {}

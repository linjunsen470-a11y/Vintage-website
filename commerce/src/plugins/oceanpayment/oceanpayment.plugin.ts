import { Body, Controller, HttpCode, Post, Res } from "@nestjs/common";
import {
  Logger,
  OrderService,
  Payment,
  PluginCommonModule,
  RequestContextService,
  TransactionalConnection,
  VendurePlugin,
  isGraphQlErrorResult,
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
    private readonly requestContextService: RequestContextService,
    private readonly connection: TransactionalConnection
  ) {}

  @Post("oceanpayment")
  @HttpCode(200)
  async handleWebhook(
    @Body() payload: Record<string, string | undefined>,
    @Res() res: Response
  ) {
    if (process.env.OCEANPAYMENT_ENABLED !== "true") {
      res.status(503).send("Oceanpayment webhook is disabled.");
      return;
    }

    const secureCode = process.env.OCEANPAYMENT_SECURE_CODE?.trim();
    const configuredAccount = process.env.OCEANPAYMENT_ACCOUNT?.trim();
    if (!secureCode || !configuredAccount) {
      res.status(503).send("Oceanpayment webhook is not configured.");
      return;
    }

    const orderNumber = (payload.order_number ?? "").trim();
    const receivedSign = (payload.signValue ?? "").trim().toUpperCase();
    const payloadAccount = (payload.account ?? "").trim();
    const orderCurrency = (payload.order_currency ?? "").trim().toUpperCase();
    const payloadTerminal = (payload.terminal ?? "").trim();
    const orderAmountStr = (payload.order_amount ?? "").trim();
    const gatewayPaymentId = (payload.payment_id ?? "").trim();

    if (
      !orderNumber ||
      !receivedSign ||
      !payloadAccount ||
      !payloadTerminal ||
      !orderCurrency ||
      !orderAmountStr
    ) {
      res.status(400).send("Missing required Oceanpayment webhook fields.");
      return;
    }

    const expectedTerminal = resolveOceanpaymentTerminal(orderCurrency);
    if (
      payloadAccount !== configuredAccount ||
      !expectedTerminal ||
      payloadTerminal !== expectedTerminal
    ) {
      Logger.warn(
        `Rejected Oceanpayment webhook with mismatched merchant/terminal for order ${orderNumber}`,
        "OceanpaymentPlugin"
      );
      res.status(422).send("Merchant account or terminal mismatch.");
      return;
    }

    const expectedSign = computeOceanpaymentWebhookSign({
      account: payloadAccount,
      terminal: payloadTerminal,
      orderNumber,
      orderCurrency,
      orderAmount: orderAmountStr,
      orderNotes: payload.order_notes ?? "",
      cardNumber: payload.card_number ?? "",
      paymentId: gatewayPaymentId,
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

    const ctx = await this.requestContextService.create({ apiType: "admin" });
    const order = await this.orderService.findOneByCode(ctx, orderNumber, [
      "payments",
    ]);
    if (!order) {
      Logger.warn(
        `Oceanpayment webhook referenced unknown order ${orderNumber}`,
        "OceanpaymentPlugin"
      );
      res.status(404).send("Order not found.");
      return;
    }

    const parsedAmount = Number.parseFloat(orderAmountStr);
    const receivedAmountMinor = Math.round(parsedAmount * 100);
    if (!Number.isFinite(parsedAmount) || receivedAmountMinor <= 0) {
      res.status(422).send("Invalid order_amount.");
      return;
    }

    if (order.currencyCode.toUpperCase() !== orderCurrency) {
      Logger.error(
        `Oceanpayment currency mismatch for order ${orderNumber}: expected ${order.currencyCode}, received ${orderCurrency}`,
        "OceanpaymentPlugin"
      );
      res.status(422).send("Currency mismatch.");
      return;
    }

    // Oceanpayment payment_status: "1" = success, "0" = failed, "-1" = pending review
    if (payload.payment_status === "1") {
      if (!gatewayPaymentId) {
        res.status(400).send("Missing payment_id for successful Oceanpayment notification.");
        return;
      }

      const merchantRef = `OP-${order.code}`;

      // Idempotency & conflict detection on already-settled payment
      const settledMatch = order.payments?.find(
        (p) => p.state === "Settled" && p.transactionId === merchantRef
      );
      if (settledMatch) {
        const existingGatewayId = (
          settledMatch.metadata as Record<string, unknown> | undefined
        )?.gatewayPaymentId;
        if (
          existingGatewayId &&
          existingGatewayId !== gatewayPaymentId
        ) {
          Logger.error(
            `Conflicting Oceanpayment payment_id for already-settled order ${orderNumber}: existing=${String(existingGatewayId)}, received=${gatewayPaymentId}`,
            "OceanpaymentPlugin"
          );
          res.status(409).send("Conflicting gateway payment_id for settled order.");
          return;
        }
        if (settledMatch.amount !== receivedAmountMinor) {
          res.status(422).send("Settled amount mismatch.");
          return;
        }
        res.type("text/plain").status(200).send("receive-ok");
        return;
      }

      // Match Authorized payment by stable merchantRef (preserved across failed settlement retries)
      // or previously recorded gatewayPaymentId in metadata
      const targetPayment = order.payments?.find((p) => {
        const metaGatewayId = (
          p.metadata as Record<string, unknown> | undefined
        )?.gatewayPaymentId;
        const matchesRef =
          p.transactionId === merchantRef ||
          metaGatewayId === gatewayPaymentId;
        return (
          p.state === "Authorized" &&
          matchesRef &&
          p.amount === receivedAmountMinor
        );
      });
      if (!targetPayment) {
        Logger.error(
          `No matching Authorized payment for order ${orderNumber} (amount=${receivedAmountMinor} ${orderCurrency})`,
          "OceanpaymentPlugin"
        );
        res.status(422).send("Matching authorized payment not found or amount mismatch.");
        return;
      }

      const priorGatewayId = (
        targetPayment.metadata as Record<string, unknown> | undefined
      )?.gatewayPaymentId;
      if (priorGatewayId && priorGatewayId !== gatewayPaymentId) {
        Logger.error(
          `Conflicting Oceanpayment payment_id on Authorized payment for order ${orderNumber}: existing=${String(priorGatewayId)}, received=${gatewayPaymentId}`,
          "OceanpaymentPlugin"
        );
        res.status(409).send("Conflicting gateway payment_id.");
        return;
      }

      try {
        const paymentRepo = this.connection.getRepository(ctx, Payment);
        // Preserve stable transactionId (OP-<orderCode>) so retries remain resolvable if settlePayment fails
        targetPayment.metadata = {
          ...(targetPayment.metadata ?? {}),
          webhookVerified: true,
          gatewayPaymentId,
          verifiedAmountMinor: receivedAmountMinor,
          verifiedCurrency: orderCurrency,
          verifiedTerminal: payloadTerminal,
          verifiedAt: new Date().toISOString(),
        };
        await paymentRepo.save(targetPayment);

        const settled = await this.orderService.settlePayment(
          ctx,
          targetPayment.id
        );
        if (isGraphQlErrorResult(settled)) {
          Logger.error(
            `Vendure rejected settlePayment for order ${orderNumber}: ${settled.message}`,
            "OceanpaymentPlugin"
          );
          res.status(409).send(`Settlement rejected: ${settled.message}`);
          return;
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

    // Oceanpayment requires literal "receive-ok" acknowledgment on accepted notifications
    res.type("text/plain").status(200).send("receive-ok");
  }
}

@VendurePlugin({
  imports: [PluginCommonModule],
  controllers: [OceanpaymentWebhookController],
  compatibility: "^3.0.0",
})
export class OceanpaymentPlugin {}

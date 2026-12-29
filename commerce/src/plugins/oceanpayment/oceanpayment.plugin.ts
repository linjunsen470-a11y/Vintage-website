import { Body, Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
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
import express, { type Request, type Response } from "express";
import {
  computeOceanpaymentWebhookSign,
  constantTimeEqualHex,
  resolveOceanpaymentTerminal,
} from "./oceanpayment.crypto";

const OCEANPAYMENT_WEBHOOK_FIELDS = [
  "account",
  "terminal",
  "order_number",
  "order_currency",
  "order_amount",
  "order_notes",
  "card_number",
  "payment_id",
  "payment_authType",
  "payment_status",
  "payment_details",
  "payment_risk",
  "signValue",
] as const;

class SettlementRejectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SettlementRejectedError";
  }
}

function unescapeXmlEntities(value: string): string {
  return value
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");
}

function extractXmlTag(xml: string, tag: string): string {
  const match = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "i").exec(xml);
  if (!match) return "";
  let inner = match[1].trim();
  const cdata = /^<!\[CDATA\[([\s\S]*?)\]\]>$/.exec(inner);
  if (cdata) {
    return cdata[1].trim();
  }
  inner = unescapeXmlEntities(inner);
  return inner.trim();
}

function parseXmlFields(xml: string): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const tag of OCEANPAYMENT_WEBHOOK_FIELDS) {
    fields[tag] = extractXmlTag(xml, tag);
  }
  return fields;
}

export function parseOceanpaymentWebhookBody(
  rawBody: unknown,
  contentType = ""
): Record<string, string> {
  const lowerType = contentType.toLowerCase();

  if (typeof rawBody === "string") {
    const trimmed = rawBody.trim();
    if (!trimmed) return {};
    if (lowerType.includes("json") || trimmed.startsWith("{")) {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      const fields: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed)) {
        fields[k] = v == null ? "" : String(v);
      }
      return fields;
    }
    if (lowerType.includes("xml") || trimmed.startsWith("<")) {
      return parseXmlFields(trimmed);
    }
    const params = new URLSearchParams(trimmed);
    const fields: Record<string, string> = {};
    for (const [k, v] of params.entries()) {
      fields[k] = v;
    }
    return fields;
  }

  if (rawBody && typeof rawBody === "object" && !Array.isArray(rawBody)) {
    const obj = rawBody as Record<string, unknown>;
    const entries = Object.entries(obj);
    // Express urlencoded parser fallback when raw XML arrives with form-urlencoded header
    if (entries.length === 1 && entries[0][0].trimStart().startsWith("<")) {
      const val = entries[0][1] == null ? "" : String(entries[0][1]);
      const reconstructed = val ? `${entries[0][0]}=${val}` : entries[0][0];
      return parseXmlFields(reconstructed);
    }
    const fields: Record<string, string> = {};
    for (const [k, v] of entries) {
      fields[k] = v == null ? "" : String(v);
    }
    return fields;
  }

  return {};
}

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
    @Req() req: Request,
    @Body() rawBody: unknown,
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

    let payload: Record<string, string>;
    try {
      const header = req.headers["content-type"];
      const contentType = Array.isArray(header) ? header[0] : (header ?? "");
      payload = parseOceanpaymentWebhookBody(rawBody, contentType);
    } catch {
      res.status(400).send("Invalid Oceanpayment webhook body.");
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
        await this.connection.withTransaction(ctx, async (txCtx) => {
          const paymentRepo = this.connection.getRepository(txCtx, Payment);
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
            txCtx,
            targetPayment.id
          );
          if (isGraphQlErrorResult(settled)) {
            throw new SettlementRejectedError(settled.message);
          }
        });
      } catch (err) {
        if (err instanceof SettlementRejectedError) {
          Logger.error(
            `Vendure rejected settlePayment for order ${orderNumber}: ${err.message}`,
            "OceanpaymentPlugin"
          );
          res.status(409).send(`Settlement rejected: ${err.message}`);
          return;
        }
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
  configuration: (config) => {
    config.apiOptions.middleware = config.apiOptions.middleware ?? [];
    config.apiOptions.middleware.push({
      route: "/webhooks/oceanpayment",
      handler: express.text({ type: () => true, limit: "256kb" }),
      beforeListen: true,
    });
    return config;
  },
  compatibility: "^3.0.0",
})
export class OceanpaymentPlugin {}

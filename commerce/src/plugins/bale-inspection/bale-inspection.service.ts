import { Injectable } from "@nestjs/common";
import {
  EventBus,
  Order,
  OrderService,
  RequestContext,
  RequestContextService,
  TransactionalConnection,
  isGraphQlErrorResult,
} from "@vendure/core";
import { AwsClient } from "aws4fetch";
import crypto from "node:crypto";
import {
  BaleInspectionRecord,
  INSPECTION_CONSENT_VERSION,
} from "./bale-inspection.entity";
import {
  BaleInspectionApprovedEvent,
  BaleInspectionDisputedEvent,
  BaleInspectionVideoReadyEvent,
} from "./bale-inspection.events";

function sha256Hex(raw: string): string {
  return crypto.createHash("sha256").update(raw, "utf8").digest("hex");
}

function generateSecureToken(): string {
  return `lot-${crypto.randomBytes(24).toString("hex")}`;
}

export interface PresignedUrlResult {
  url: string;
  objectKey: string;
  expiresInSeconds: number;
}

export interface RequiredLineCoverage {
  lineId: string;
  quantity: number;
}

const INSPECTION_ELIGIBLE_ORDER_STATES = new Set([
  "PaymentSettled",
  "AwaitingInspection",
  "AwaitingBuyerApproval",
  "InspectionDisputed",
  "InspectionApproved",
]);

/**
 * Pure coverage evaluator: verifies every required order line has approved video
 * coverage >= line.quantity on its active (latest non-superseded) inspection record(s)
 * and has zero active disputed records.
 */
export function evaluateLineApprovalCoverage(
  requiredLines: RequiredLineCoverage[],
  records: Array<
    Pick<
      BaleInspectionRecord,
      "orderLineId" | "videoVersion" | "status" | "coveredQuantity"
    >
  >
): { allowed: boolean; pendingLineIds: string[] } {
  if (requiredLines.length === 0) {
    return { allowed: false, pendingLineIds: [] };
  }

  const sorted = [...records].sort((a, b) => b.videoVersion - a.videoVersion);
  const latestByLine = new Map<string, typeof sorted[number]>();
  for (const rec of sorted) {
    if (!latestByLine.has(rec.orderLineId)) {
      latestByLine.set(rec.orderLineId, rec);
    }
  }

  const pendingLineIds: string[] = [];
  for (const req of requiredLines) {
    const expectedQty = Math.max(1, Math.floor(req.quantity));
    const latest = latestByLine.get(req.lineId);
    if (
      !latest ||
      latest.status !== "approved" ||
      (latest.coveredQuantity ?? 0) < expectedQty
    ) {
      pendingLineIds.push(req.lineId);
    }
  }

  return {
    allowed: pendingLineIds.length === 0,
    pendingLineIds,
  };
}

@Injectable()
export class BaleInspectionService {
  constructor(
    private readonly connection: TransactionalConnection,
    private readonly orderService: OrderService,
    private readonly requestContextService: RequestContextService,
    private readonly eventBus: EventBus
  ) {}

  private getR2Client(): {
    client: AwsClient;
    endpoint: string;
    bucket: string;
  } | null {
    const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
    const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
    const bucket =
      process.env.R2_PRIVATE_INSPECTION_BUCKET?.trim() || "realism-thrift-media";

    if (!accountId || !accessKeyId || !secretAccessKey) {
      return null;
    }

    return {
      client: new AwsClient({
        accessKeyId,
        secretAccessKey,
        service: "s3",
        region: "auto",
      }),
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      bucket,
    };
  }

  async verifyR2ObjectExists(objectKey: string): Promise<boolean> {
    const r2 = this.getR2Client();
    if (!r2) {
      // Allow local tests when R2 credentials are unset, but fail closed in prod
      const isProd =
        process.env.APP_ENV === "prod" || process.env.NODE_ENV === "production";
      return !isProd;
    }
    const targetUrl = `${r2.endpoint}/${r2.bucket}/${objectKey}`;
    const res = await r2.client.fetch(targetUrl, { method: "HEAD" });
    return res.ok;
  }

  async createPresignedUploadUrl(params: {
    orderCode: string;
    orderLineId: string;
    filename: string;
    contentType: string;
  }): Promise<PresignedUrlResult | null> {
    const r2 = this.getR2Client();
    if (!r2) return null;

    const safeName = params.filename
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .slice(0, 80);
    const objectKey = `inspections/${params.orderCode}/${params.orderLineId}/${Date.now()}-${safeName}`;
    const expiresInSeconds = 600;
    const targetUrl = new URL(`${r2.endpoint}/${r2.bucket}/${objectKey}`);
    targetUrl.searchParams.set("X-Amz-Expires", String(expiresInSeconds));

    const signed = await r2.client.sign(
      new Request(targetUrl.toString(), {
        method: "PUT",
        headers: { "Content-Type": params.contentType },
      }),
      { aws: { signQuery: true } }
    );

    return {
      url: signed.url,
      objectKey,
      expiresInSeconds,
    };
  }

  async createPresignedReadUrl(objectKey: string): Promise<string | null> {
    const r2 = this.getR2Client();
    if (!r2) return null;

    const targetUrl = new URL(`${r2.endpoint}/${r2.bucket}/${objectKey}`);
    targetUrl.searchParams.set("X-Amz-Expires", "900");
    const signed = await r2.client.sign(
      new Request(targetUrl.toString(), { method: "GET" }),
      { aws: { signQuery: true } }
    );
    return signed.url;
  }

  private async transitionOrderStateOrThrow(
    txCtx: RequestContext,
    orderId: Order["id"],
    toState: Order["state"]
  ): Promise<Order> {
    const result = await this.orderService.transitionToState(
      txCtx,
      orderId,
      toState
    );
    if (isGraphQlErrorResult(result)) {
      throw new Error(
        `Failed to transition order to ${toState}: ${result.message}`
      );
    }
    return result;
  }

  private async createOrderAdminContext(
    orderId: string
  ): Promise<RequestContext> {
    const orderMeta = await this.connection.rawConnection
      .getRepository(Order)
      .findOne({
        where: { id: orderId as never },
        relations: ["channels"],
      });
    return this.requestContextService.create({
      apiType: "admin",
      channelOrToken: orderMeta?.channels?.[0],
    });
  }

  /**
   * Attaches a verified inspection video version for a paid order line.
   * Validates order state, orderLine ownership, SKU match, coveredQuantity,
   * R2 key prefix ownership, and R2 object existence before superseding prior versions
   * and moving the Vendure Order to AwaitingBuyerApproval in the same transaction.
   */
  async attachVideoVersion(
    ctx: RequestContext,
    input: {
      orderId: string;
      orderCode: string;
      orderLineId: string;
      skuCode: string;
      r2ObjectKey: string;
      coveredQuantity?: number;
      videoSha256?: string;
      scaleWeightKg?: number;
      verifiedPieceCount?: number;
      warehouseNotes?: string;
      replaceApprovedVideo?: boolean;
    }
  ): Promise<{ record: BaleInspectionRecord; approvalToken: string }> {
    const orderRepo = this.connection.getRepository(ctx, Order);
    const order = await orderRepo.findOne({
      where: { id: input.orderId as never },
      relations: ["lines", "lines.productVariant", "fulfillments", "customer"],
    });
    if (!order || order.code !== input.orderCode) {
      throw new Error("Order not found or orderCode mismatch.");
    }
    if (!INSPECTION_ELIGIBLE_ORDER_STATES.has(order.state)) {
      throw new Error(
        `Order ${order.code} in state "${order.state}" is not eligible for inspection video upload.`
      );
    }
    if (order.fulfillments?.some((f) => f.state !== "Cancelled")) {
      throw new Error(
        `Order ${order.code} already has an active fulfillment and cannot accept a new inspection video.`
      );
    }
    if (order.state === "InspectionApproved" && !input.replaceApprovedVideo) {
      throw new Error(
        `Order ${order.code} is already approved for shipment. Pass replaceApprovedVideo=true to replace an approved inspection video.`
      );
    }

    const line = order.lines.find((l) => String(l.id) === input.orderLineId);
    if (!line) {
      throw new Error(
        `Order line ${input.orderLineId} does not belong to order ${order.code}.`
      );
    }
    if (
      line.productVariant?.sku &&
      line.productVariant.sku !== input.skuCode
    ) {
      throw new Error(
        `SKU mismatch: expected ${line.productVariant.sku}, got ${input.skuCode}.`
      );
    }

    const coveredQuantity =
      input.coveredQuantity !== undefined
        ? Math.floor(input.coveredQuantity)
        : line.quantity === 1
          ? 1
          : Number.NaN;
    if (
      !Number.isInteger(coveredQuantity) ||
      coveredQuantity < 1 ||
      coveredQuantity > line.quantity
    ) {
      throw new Error(
        line.quantity > 1 && input.coveredQuantity === undefined
          ? `Order line ${line.id} has quantity ${line.quantity}; explicitly specify coveredQuantity (1–${line.quantity}) verified on the video.`
          : `coveredQuantity (${coveredQuantity}) must be between 1 and line quantity (${line.quantity}).`
      );
    }

    const expectedPrefix = `inspections/${order.code}/${String(line.id)}/`;
    if (
      !input.r2ObjectKey.startsWith(expectedPrefix) ||
      input.r2ObjectKey.includes("..")
    ) {
      throw new Error(
        `Invalid r2ObjectKey ownership: must start with "${expectedPrefix}".`
      );
    }

    const existsInR2 = await this.verifyR2ObjectExists(input.r2ObjectKey);
    if (!existsInR2) {
      throw new Error(
        `Inspection video object "${input.r2ObjectKey}" was not found in private R2 storage.`
      );
    }

    const outcome = await this.connection.withTransaction(ctx, async (txCtx) => {
      const repo = this.connection.getRepository(txCtx, BaleInspectionRecord);
      // Serialize overlapping video replacements for the same order line
      await repo.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
        `bale-inspection:${String(order.id)}:${String(line.id)}`,
      ]);

      const txOrder = await this.connection
        .getRepository(txCtx, Order)
        .findOne({
          where: { id: order.id as never },
          relations: ["fulfillments", "customer"],
        });
      if (!txOrder || !INSPECTION_ELIGIBLE_ORDER_STATES.has(txOrder.state)) {
        throw new Error(
          `Order ${order.code} is no longer eligible for inspection video upload.`
        );
      }
      if (txOrder.fulfillments?.some((f) => f.state !== "Cancelled")) {
        throw new Error(
          `Order ${order.code} already has an active fulfillment and cannot accept a new inspection video.`
        );
      }
      if (
        txOrder.state === "InspectionApproved" &&
        !input.replaceApprovedVideo
      ) {
        throw new Error(
          `Order ${order.code} is already approved for shipment. Pass replaceApprovedVideo=true to replace an approved inspection video.`
        );
      }

      const existing = await repo.find({
        where: { orderId: String(order.id), orderLineId: String(line.id) },
        order: { videoVersion: "DESC" },
      });

      const nextVersion = (existing[0]?.videoVersion ?? 0) + 1;
      if (existing.length > 0) {
        await repo
          .createQueryBuilder()
          .update(BaleInspectionRecord)
          .set({ status: "superseded" })
          .where(
            "orderId = :orderId AND orderLineId = :orderLineId AND status != :superseded",
            {
              orderId: String(order.id),
              orderLineId: String(line.id),
              superseded: "superseded",
            }
          )
          .execute();
      }

      const approvalToken = generateSecureToken();
      const record = repo.create({
        orderId: String(order.id),
        orderCode: order.code,
        orderLineId: String(line.id),
        skuCode: line.productVariant?.sku ?? input.skuCode,
        coveredQuantity,
        videoVersion: nextVersion,
        tokenHash: sha256Hex(approvalToken),
        r2ObjectKey: input.r2ObjectKey,
        videoSha256: input.videoSha256 ?? null,
        scaleWeightKg: input.scaleWeightKg ?? null,
        verifiedPieceCount: input.verifiedPieceCount ?? null,
        warehouseNotes: input.warehouseNotes ?? null,
        status: "awaiting_approval",
        approvedAt: null,
        approvedIp: null,
        approvedUserAgent: null,
        consentCopyVersion: null,
        disputeNotes: null,
      });

      const saved = await repo.save(record);

      let latestOrder = txOrder;
      if (
        txOrder.state === "PaymentSettled" ||
        txOrder.state === "InspectionDisputed"
      ) {
        await this.transitionOrderStateOrThrow(
          txCtx,
          txOrder.id,
          "AwaitingInspection"
        );
        latestOrder = await this.transitionOrderStateOrThrow(
          txCtx,
          txOrder.id,
          "AwaitingBuyerApproval"
        );
      } else if (
        txOrder.state === "AwaitingInspection" ||
        txOrder.state === "InspectionApproved"
      ) {
        latestOrder = await this.transitionOrderStateOrThrow(
          txCtx,
          txOrder.id,
          "AwaitingBuyerApproval"
        );
      }

      if (!latestOrder.customer && order.customer) {
        latestOrder.customer = order.customer;
      }

      return { record: saved, approvalToken, order: latestOrder };
    });

    await this.eventBus.publish(
      new BaleInspectionVideoReadyEvent(
        ctx,
        outcome.order,
        outcome.record,
        outcome.approvalToken
      )
    );

    return { record: outcome.record, approvalToken: outcome.approvalToken };
  }

  async findByToken(
    ctx: RequestContext,
    rawToken: string
  ): Promise<BaleInspectionRecord | null> {
    const repo = this.connection.getRepository(ctx, BaleInspectionRecord);
    return repo.findOne({ where: { tokenHash: sha256Hex(rawToken.trim()) } });
  }

  /**
   * Atomically transitions an `awaiting_approval` record to `approved` using a
   * per-order advisory lock and conditional UPDATE, and advances the Vendure
   * Order to `InspectionApproved` once every line has full approved coverage.
   */
  async approveByToken(
    ctx: RequestContext,
    input: {
      rawToken: string;
      ip: string;
      userAgent: string;
    }
  ): Promise<BaleInspectionRecord> {
    const initial = await this.findByToken(ctx, input.rawToken);
    if (!initial) {
      throw new Error("Inspection link not found or expired.");
    }
    if (initial.status === "superseded") {
      throw new Error(
        "A newer inspection video has been uploaded for this bale. Please review the latest link."
      );
    }
    if (initial.status === "disputed") {
      throw new Error(
        "This inspection video has been flagged for reinspection. Wait for a new inspection link."
      );
    }
    if (initial.status === "approved") {
      return initial;
    }

    const adminCtx = await this.createOrderAdminContext(initial.orderId);
    const result = await this.connection.withTransaction(
      adminCtx,
      async (txCtx) => {
        const repo = this.connection.getRepository(txCtx, BaleInspectionRecord);
        await repo.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
          `bale-inspection-order:${initial.orderId}`,
        ]);

        const record = await repo.findOne({ where: { id: initial.id } });
        if (!record) {
          throw new Error("Inspection link not found or expired.");
        }
        if (record.status === "superseded") {
          throw new Error(
            "A newer inspection video has been uploaded for this bale. Please review the latest link."
          );
        }
        if (record.status === "disputed") {
          throw new Error(
            "This inspection video has been flagged for reinspection. Wait for a new inspection link."
          );
        }
        if (record.status === "approved") {
          return { record, order: null as Order | null, allLinesApproved: false };
        }

        const now = new Date();
        const updateRes = await repo
          .createQueryBuilder()
          .update(BaleInspectionRecord)
          .set({
            status: "approved",
            approvedAt: now,
            approvedIp: input.ip.slice(0, 128),
            approvedUserAgent: input.userAgent.slice(0, 512),
            consentCopyVersion: INSPECTION_CONSENT_VERSION,
          })
          .where("id = :id AND status = :expected", {
            id: record.id,
            expected: "awaiting_approval",
          })
          .execute();

        if (!updateRes.affected || updateRes.affected !== 1) {
          throw new Error(
            "Inspection status changed while confirming (a newer video may have been uploaded). Please reload."
          );
        }

        const refreshed = await repo.findOne({ where: { id: record.id } });
        if (!refreshed) {
          throw new Error("Approved inspection record could not be reloaded.");
        }

        const order = await this.connection
          .getRepository(txCtx, Order)
          .findOne({
            where: { id: record.orderId as never },
            relations: ["lines", "customer"],
          });
        if (!order) {
          throw new Error("Order associated with inspection link was not found.");
        }

        const requiredLines = (order.lines ?? []).map((line) => ({
          lineId: String(line.id),
          quantity: line.quantity,
        }));
        const coverage = await this.areAllOrderLinesApproved(
          txCtx,
          String(order.id),
          requiredLines
        );

        let updatedOrder = order;
        if (coverage.allowed && order.state === "AwaitingBuyerApproval") {
          updatedOrder = await this.transitionOrderStateOrThrow(
            txCtx,
            order.id,
            "InspectionApproved"
          );
          if (!updatedOrder.customer && order.customer) {
            updatedOrder.customer = order.customer;
          }
        }

        return {
          record: refreshed,
          order: updatedOrder,
          allLinesApproved: coverage.allowed,
        };
      }
    );

    if (result.order) {
      await this.eventBus.publish(
        new BaleInspectionApprovedEvent(
          adminCtx,
          result.order,
          result.record,
          result.allLinesApproved
        )
      );
    }

    return result.record;
  }

  async disputeByToken(
    ctx: RequestContext,
    input: { rawToken: string; reason: string }
  ): Promise<BaleInspectionRecord> {
    const initial = await this.findByToken(ctx, input.rawToken);
    if (!initial || initial.status === "superseded") {
      throw new Error("Inspection link is no longer active.");
    }

    const adminCtx = await this.createOrderAdminContext(initial.orderId);
    const trimmedReason = input.reason.trim().slice(0, 1000);
    const result = await this.connection.withTransaction(
      adminCtx,
      async (txCtx) => {
        const repo = this.connection.getRepository(txCtx, BaleInspectionRecord);
        await repo.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
          `bale-inspection-order:${initial.orderId}`,
        ]);

        const record = await repo.findOne({ where: { id: initial.id } });
        if (!record || record.status === "superseded") {
          throw new Error("Inspection link is no longer active.");
        }

        const updateRes = await repo
          .createQueryBuilder()
          .update(BaleInspectionRecord)
          .set({
            status: "disputed",
            disputeNotes: trimmedReason,
          })
          .where("id = :id AND status = :expected", {
            id: record.id,
            expected: "awaiting_approval",
          })
          .execute();

        if (!updateRes.affected || updateRes.affected !== 1) {
          throw new Error("Inspection link is no longer open for dispute.");
        }

        const refreshed = await repo.findOne({ where: { id: record.id } });
        if (!refreshed) {
          throw new Error("Disputed inspection record could not be reloaded.");
        }

        const order = await this.connection
          .getRepository(txCtx, Order)
          .findOne({
            where: { id: record.orderId as never },
            relations: ["customer"],
          });
        if (!order) {
          throw new Error("Order associated with inspection link was not found.");
        }

        let updatedOrder = order;
        if (order.state === "AwaitingBuyerApproval") {
          updatedOrder = await this.transitionOrderStateOrThrow(
            txCtx,
            order.id,
            "InspectionDisputed"
          );
          if (!updatedOrder.customer && order.customer) {
            updatedOrder.customer = order.customer;
          }
        }

        return { record: refreshed, order: updatedOrder };
      }
    );

    await this.eventBus.publish(
      new BaleInspectionDisputedEvent(
        adminCtx,
        result.order,
        result.record,
        trimmedReason
      )
    );

    return result.record;
  }

  /**
   * Verifies every bale line on an order has an active `approved` record covering
   * the full line quantity (not just 1 bale when quantity > 1).
   */
  async areAllOrderLinesApproved(
    ctx: RequestContext,
    orderId: string,
    requiredLines: RequiredLineCoverage[]
  ): Promise<{ allowed: boolean; pendingLineIds: string[] }> {
    if (requiredLines.length === 0) {
      return { allowed: false, pendingLineIds: [] };
    }
    const repo = this.connection.getRepository(ctx, BaleInspectionRecord);
    const records = await repo.find({
      where: { orderId },
      order: { videoVersion: "DESC" },
    });

    return evaluateLineApprovalCoverage(requiredLines, records);
  }
}

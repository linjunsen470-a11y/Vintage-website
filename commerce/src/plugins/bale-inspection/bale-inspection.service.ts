import { Injectable } from "@nestjs/common";
import { RequestContext, TransactionalConnection } from "@vendure/core";
import { AwsClient } from "aws4fetch";
import crypto from "node:crypto";
import {
  BaleInspectionRecord,
  INSPECTION_CONSENT_VERSION,
} from "./bale-inspection.entity";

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

@Injectable()
export class BaleInspectionService {
  constructor(private readonly connection: TransactionalConnection) {}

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

  async createPresignedUploadUrl(params: {
    orderCode: string;
    orderLineId: string;
    filename: string;
    contentType: string;
  }): Promise<PresignedUrlResult | null> {
    const r2 = this.getR2Client();
    if (!r2) return null;

    const safeName = params.filename.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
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

  /**
   * Attaches a new inspection video version for an order line.
   * Supersedes any prior record so replacing a video always requires fresh buyer approval.
   * Returns the plaintext approval token ONCE for sending via Resend/WhatsApp.
   */
  async attachVideoVersion(
    ctx: RequestContext,
    input: {
      orderId: string;
      orderCode: string;
      orderLineId: string;
      skuCode: string;
      r2ObjectKey: string;
      videoSha256?: string;
      scaleWeightKg?: number;
      verifiedPieceCount?: number;
      warehouseNotes?: string;
    }
  ): Promise<{ record: BaleInspectionRecord; approvalToken: string }> {
    const repo = this.connection.getRepository(ctx, BaleInspectionRecord);
    const existing = await repo.find({
      where: { orderId: input.orderId, orderLineId: input.orderLineId },
      order: { videoVersion: "DESC" },
    });

    const nextVersion = (existing[0]?.videoVersion ?? 0) + 1;
    for (const prev of existing) {
      if (prev.status !== "superseded") {
        prev.status = "superseded";
        await repo.save(prev);
      }
    }

    const approvalToken = generateSecureToken();
    const record = repo.create({
      orderId: input.orderId,
      orderCode: input.orderCode,
      orderLineId: input.orderLineId,
      skuCode: input.skuCode,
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
    return { record: saved, approvalToken };
  }

  async findByToken(
    ctx: RequestContext,
    rawToken: string
  ): Promise<BaleInspectionRecord | null> {
    const repo = this.connection.getRepository(ctx, BaleInspectionRecord);
    return repo.findOne({ where: { tokenHash: sha256Hex(rawToken.trim()) } });
  }

  async approveByToken(
    ctx: RequestContext,
    input: {
      rawToken: string;
      ip: string;
      userAgent: string;
    }
  ): Promise<BaleInspectionRecord> {
    const repo = this.connection.getRepository(ctx, BaleInspectionRecord);
    const record = await this.findByToken(ctx, input.rawToken);
    if (!record) {
      throw new Error("Inspection link not found or expired.");
    }
    if (record.status === "superseded") {
      throw new Error(
        "A newer inspection video has been uploaded for this bale. Please review the latest link."
      );
    }
    if (record.status === "approved") {
      return record;
    }

    record.status = "approved";
    record.approvedAt = new Date();
    record.approvedIp = input.ip.slice(0, 128);
    record.approvedUserAgent = input.userAgent.slice(0, 512);
    record.consentCopyVersion = INSPECTION_CONSENT_VERSION;
    return repo.save(record);
  }

  async disputeByToken(
    ctx: RequestContext,
    input: { rawToken: string; reason: string }
  ): Promise<BaleInspectionRecord> {
    const repo = this.connection.getRepository(ctx, BaleInspectionRecord);
    const record = await this.findByToken(ctx, input.rawToken);
    if (!record || record.status === "superseded") {
      throw new Error("Inspection link is no longer active.");
    }
    record.status = "disputed";
    record.disputeNotes = input.reason.trim().slice(0, 1000);
    return repo.save(record);
  }

  /**
   * Verifies every bale line on an order has an active `approved` record.
   * Enforced by baleInspectionOrderProcess before allowing shipment.
   */
  async areAllOrderLinesApproved(
    ctx: RequestContext,
    orderId: string,
    requiredLineIds: string[]
  ): Promise<{ allowed: boolean; pendingLineIds: string[] }> {
    if (requiredLineIds.length === 0) {
      return { allowed: false, pendingLineIds: [] };
    }
    const repo = this.connection.getRepository(ctx, BaleInspectionRecord);
    const records = await repo.find({
      where: { orderId },
      order: { videoVersion: "DESC" },
    });

    const latestByLine = new Map<string, BaleInspectionRecord>();
    for (const rec of records) {
      if (!latestByLine.has(rec.orderLineId)) {
        latestByLine.set(rec.orderLineId, rec);
      }
    }

    const pendingLineIds = requiredLineIds.filter(
      (lineId) => latestByLine.get(lineId)?.status !== "approved"
    );
    return {
      allowed: pendingLineIds.length === 0,
      pendingLineIds,
    };
  }
}

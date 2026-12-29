import { Args, Mutation, Query, Resolver } from "@nestjs/graphql";
import {
  Allow,
  Ctx,
  Permission,
  PluginCommonModule,
  RequestContext,
  VendurePlugin,
} from "@vendure/core";
import gql from "graphql-tag";
import {
  BaleInspectionRecord,
  INSPECTION_CONSENT_TEXT,
} from "./bale-inspection.entity";
import { BaleInspectionService } from "./bale-inspection.service";

export const baleInspectionShopSchemaSdl = `
  type BaleInspectionView {
    orderCode: String!
    skuCode: String!
    coveredQuantity: Int!
    videoVersion: Int!
    status: String!
    scaleWeightKg: Float
    verifiedPieceCount: Int
    warehouseNotes: String
    signedVideoUrl: String
    approvedAt: String
    consentStatement: String!
  }

  extend type Query {
    baleInspectionByToken(token: String!): BaleInspectionView
  }

  extend type Mutation {
    approveBaleInspection(token: String!): BaleInspectionView!
    disputeBaleInspection(token: String!, reason: String!): BaleInspectionView!
  }
`;

export const baleInspectionAdminSchemaSdl = `
  type PresignedVideoUpload {
    url: String!
    objectKey: String!
    expiresInSeconds: Int!
  }

  type AttachBaleVideoResult {
    orderCode: String!
    orderLineId: String!
    coveredQuantity: Int!
    videoVersion: Int!
    status: String!
    approvalToken: String!
  }

  extend type Mutation {
    requestBaleVideoUploadUrl(
      orderCode: String!
      orderLineId: String!
      filename: String!
      contentType: String!
    ): PresignedVideoUpload
    attachBaleInspectionVideo(
      orderId: String!
      orderCode: String!
      orderLineId: String!
      skuCode: String!
      r2ObjectKey: String!
      coveredQuantity: Int
      videoSha256: String
      scaleWeightKg: Float
      verifiedPieceCount: Int
      warehouseNotes: String
      replaceApprovedVideo: Boolean
    ): AttachBaleVideoResult!
  }
`;

const shopSchema = gql(baleInspectionShopSchemaSdl);
const adminSchema = gql(baleInspectionAdminSchemaSdl);

@Resolver()
class BaleInspectionShopResolver {
  constructor(private readonly service: BaleInspectionService) {}

  private async toView(record: BaleInspectionRecord) {
    const signedVideoUrl =
      record.r2ObjectKey && record.status !== "superseded"
        ? await this.service.createPresignedReadUrl(record.r2ObjectKey)
        : null;
    return {
      orderCode: record.orderCode,
      skuCode: record.skuCode,
      coveredQuantity: record.coveredQuantity,
      videoVersion: record.videoVersion,
      status: record.status,
      scaleWeightKg: record.scaleWeightKg,
      verifiedPieceCount: record.verifiedPieceCount,
      warehouseNotes: record.warehouseNotes,
      signedVideoUrl,
      approvedAt: record.approvedAt ? record.approvedAt.toISOString() : null,
      consentStatement: INSPECTION_CONSENT_TEXT,
    };
  }

  @Query()
  async baleInspectionByToken(
    @Ctx() ctx: RequestContext,
    @Args("token") token: string
  ) {
    const record = await this.service.findByToken(ctx, token);
    if (!record) return null;
    return this.toView(record);
  }

  @Mutation()
  async approveBaleInspection(
    @Ctx() ctx: RequestContext,
    @Args("token") token: string
  ) {
    const req = ctx.req;
    const ip =
      (req?.headers?.["cf-connecting-ip"] as string | undefined) ||
      (req?.headers?.["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim() ||
      req?.ip ||
      "unknown";
    const userAgent =
      (req?.headers?.["user-agent"] as string | undefined) || "unknown";

    const updated = await this.service.approveByToken(ctx, {
      rawToken: token,
      ip,
      userAgent,
    });
    return this.toView(updated);
  }

  @Mutation()
  async disputeBaleInspection(
    @Ctx() ctx: RequestContext,
    @Args("token") token: string,
    @Args("reason") reason: string
  ) {
    const updated = await this.service.disputeByToken(ctx, {
      rawToken: token,
      reason,
    });
    return this.toView(updated);
  }
}

@Resolver()
class BaleInspectionAdminResolver {
  constructor(private readonly service: BaleInspectionService) {}

  @Allow(Permission.UpdateOrder)
  @Mutation()
  async requestBaleVideoUploadUrl(
    @Args("orderCode") orderCode: string,
    @Args("orderLineId") orderLineId: string,
    @Args("filename") filename: string,
    @Args("contentType") contentType: string
  ) {
    return this.service.createPresignedUploadUrl({
      orderCode,
      orderLineId,
      filename,
      contentType,
    });
  }

  @Allow(Permission.UpdateOrder)
  @Mutation()
  async attachBaleInspectionVideo(
    @Ctx() ctx: RequestContext,
    @Args("orderId") orderId: string,
    @Args("orderCode") orderCode: string,
    @Args("orderLineId") orderLineId: string,
    @Args("skuCode") skuCode: string,
    @Args("r2ObjectKey") r2ObjectKey: string,
    @Args("coveredQuantity") coveredQuantity?: number,
    @Args("videoSha256") videoSha256?: string,
    @Args("scaleWeightKg") scaleWeightKg?: number,
    @Args("verifiedPieceCount") verifiedPieceCount?: number,
    @Args("warehouseNotes") warehouseNotes?: string,
    @Args("replaceApprovedVideo") replaceApprovedVideo?: boolean
  ) {
    const { record, approvalToken } = await this.service.attachVideoVersion(
      ctx,
      {
        orderId,
        orderCode,
        orderLineId,
        skuCode,
        r2ObjectKey,
        coveredQuantity,
        videoSha256,
        scaleWeightKg,
        verifiedPieceCount,
        warehouseNotes,
        replaceApprovedVideo,
      }
    );
    return {
      orderCode: record.orderCode,
      orderLineId: record.orderLineId,
      coveredQuantity: record.coveredQuantity,
      videoVersion: record.videoVersion,
      status: record.status,
      approvalToken,
    };
  }
}

@VendurePlugin({
  imports: [PluginCommonModule],
  entities: [BaleInspectionRecord],
  providers: [BaleInspectionService],
  exports: [BaleInspectionService],
  shopApiExtensions: {
    schema: shopSchema,
    resolvers: [BaleInspectionShopResolver],
  },
  adminApiExtensions: {
    schema: adminSchema,
    resolvers: [BaleInspectionAdminResolver],
  },
  compatibility: "^3.0.0",
})
export class BaleInspectionPlugin {}

import { DeepPartial, VendureEntity } from "@vendure/core";
import { Column, Entity, Index } from "typeorm";

export type BaleInspectionStatus =
  | "pending_video"
  | "awaiting_approval"
  | "approved"
  | "disputed"
  | "superseded";

export const INSPECTION_CONSENT_VERSION = "2026-12-v1-statutory-preserved";
export const INSPECTION_CONSENT_TEXT =
  "I have reviewed the inspection video for my order and approve the shown bale for shipment. This confirmation does not affect my statutory consumer rights.";

@Entity("bale_inspection_record")
@Index(["orderId", "orderLineId", "videoVersion"], { unique: true })
@Index(["tokenHash"], { unique: true })
export class BaleInspectionRecord extends VendureEntity {
  constructor(input?: DeepPartial<BaleInspectionRecord>) {
    super(input);
  }

  @Column({ type: "varchar" })
  orderId: string;

  @Column({ type: "varchar" })
  orderCode: string;

  @Column({ type: "varchar" })
  orderLineId: string;

  @Column({ type: "varchar" })
  skuCode: string;

  /** Number of bales in this order line covered by this inspection video */
  @Column({ type: "int", default: 1 })
  coveredQuantity: number;

  @Column({ type: "int", default: 1 })
  videoVersion: number;

  /** SHA-256 hex digest of the private approval token (plaintext token is never persisted) */
  @Column({ type: "varchar" })
  tokenHash: string;

  @Column({ type: "varchar", nullable: true })
  r2ObjectKey: string | null;

  @Column({ type: "varchar", nullable: true })
  videoSha256: string | null;

  @Column({ type: "float", nullable: true })
  scaleWeightKg: number | null;

  @Column({ type: "int", nullable: true })
  verifiedPieceCount: number | null;

  @Column({ type: "text", nullable: true })
  warehouseNotes: string | null;

  @Column({ type: "varchar", default: "pending_video" })
  status: BaleInspectionStatus;

  @Column({ type: "timestamptz", nullable: true })
  approvedAt: Date | null;

  @Column({ type: "varchar", nullable: true })
  approvedIp: string | null;

  @Column({ type: "text", nullable: true })
  approvedUserAgent: string | null;

  @Column({ type: "varchar", nullable: true })
  consentCopyVersion: string | null;

  @Column({ type: "text", nullable: true })
  disputeNotes: string | null;
}

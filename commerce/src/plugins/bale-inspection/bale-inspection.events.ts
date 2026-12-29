import { Order, RequestContext, VendureEvent } from "@vendure/core";
import type { BaleInspectionRecord } from "./bale-inspection.entity";

export class BaleInspectionVideoReadyEvent extends VendureEvent {
  constructor(
    public readonly ctx: RequestContext,
    public readonly order: Order,
    public readonly record: BaleInspectionRecord,
    public readonly approvalToken: string
  ) {
    super();
  }
}

export class BaleInspectionApprovedEvent extends VendureEvent {
  constructor(
    public readonly ctx: RequestContext,
    public readonly order: Order,
    public readonly record: BaleInspectionRecord,
    public readonly allLinesApproved: boolean
  ) {
    super();
  }
}

export class BaleInspectionDisputedEvent extends VendureEvent {
  constructor(
    public readonly ctx: RequestContext,
    public readonly order: Order,
    public readonly record: BaleInspectionRecord,
    public readonly reason: string
  ) {
    super();
  }
}

import { OrderProcess } from "@vendure/core";
import { BaleInspectionService } from "./bale-inspection.service";

export type BaleInspectionOrderState =
  | "AwaitingInspection"
  | "AwaitingBuyerApproval"
  | "InspectionDisputed"
  | "InspectionApproved";

let inspectionServiceRef: BaleInspectionService | undefined;

/**
 * Custom Vendure OrderProcess enforcing Guangzhou pre-shipment video approval
 * before any order can transition into PartiallyShipped or Shipped.
 */
export const baleInspectionOrderProcess: OrderProcess<BaleInspectionOrderState> =
  {
    init(injector) {
      inspectionServiceRef = injector.get(BaleInspectionService);
    },
    transitions: {
      PaymentSettled: {
        to: [
          "AwaitingInspection",
          "Modifying",
          "ArrangingAdditionalPayment",
          "Cancelled",
        ],
        mergeStrategy: "replace",
      },
      AwaitingInspection: {
        to: ["AwaitingBuyerApproval", "Cancelled"],
      },
      AwaitingBuyerApproval: {
        to: ["InspectionApproved", "InspectionDisputed", "Cancelled"],
      },
      InspectionDisputed: {
        to: ["AwaitingInspection", "Cancelled"],
      },
      InspectionApproved: {
        to: ["PartiallyShipped", "Shipped", "Cancelled"],
      },
    },
    async onTransitionStart(fromState, toState, data) {
      if (toState === "Shipped" || toState === "PartiallyShipped") {
        const validFromState =
          fromState === "InspectionApproved" ||
          (toState === "Shipped" && fromState === "PartiallyShipped");
        if (!validFromState) {
          return "Order cannot ship until pre-shipment bale inspection video is approved by the buyer.";
        }
        if (inspectionServiceRef) {
          const requiredLines = data.order.lines.map((line) => ({
            lineId: String(line.id),
            quantity: line.quantity,
          }));
          const check = await inspectionServiceRef.areAllOrderLinesApproved(
            data.ctx,
            String(data.order.id),
            requiredLines
          );
          if (!check.allowed) {
            return `Blocked shipment: ${check.pendingLineIds.length} bale line(s) still awaiting full buyer video approval.`;
          }
        }
      }
    },
  };

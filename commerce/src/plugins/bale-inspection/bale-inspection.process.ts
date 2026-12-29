import {
  FulfillmentProcess,
  OrderProcess,
  OrderService,
} from "@vendure/core";
import {
  getMarketByCountry,
  resolvePostalCode,
} from "../zip-freight-tax/rates-and-rules";
import { BaleInspectionService } from "./bale-inspection.service";

export type BaleInspectionOrderState =
  | "AwaitingInspection"
  | "AwaitingBuyerApproval"
  | "InspectionDisputed"
  | "InspectionApproved";

let inspectionServiceRef: BaleInspectionService | undefined;
let fulfillmentInspectionServiceRef: BaleInspectionService | undefined;
let fulfillmentOrderServiceRef: OrderService | undefined;

const FULFILLMENT_SHIPPABLE_ORDER_STATES = new Set<string>([
  "InspectionApproved",
  "PartiallyShipped",
  "Shipped",
  "PartiallyDelivered",
]);

/**
 * Custom Vendure OrderProcess enforcing:
 * 1. Valid shipping country, deliverable ZIP/postal code, and selected delivery method
 *    before an order can enter ArrangingPayment (prevents empty-ZIP default-rate checkout bypass).
 * 2. Guangzhou pre-shipment video approval before any order can transition into
 *    PartiallyShipped, Shipped, PartiallyDelivered, or Delivered.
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
        to: ["AwaitingBuyerApproval", "PartiallyShipped", "Shipped", "Cancelled"],
      },
    },
    async onTransitionStart(fromState, toState, data) {
      if (toState === "ArrangingPayment") {
        const countryCode = data.order.shippingAddress?.countryCode?.trim();
        if (!countryCode) {
          return "Shipping destination country is required before proceeding to payment.";
        }
        const market = getMarketByCountry(countryCode);
        if (!market) {
          return `Shipping destination "${countryCode}" is not supported.`;
        }
        const postalCode = data.order.shippingAddress?.postalCode?.trim();
        if (!postalCode) {
          return "A valid ZIP / postal code is required before proceeding to payment.";
        }
        const postal = resolvePostalCode(market.code, postalCode);
        if (!postal.valid) {
          return (
            postal.error ||
            "Shipping ZIP / postal code is invalid or undeliverable."
          );
        }
        if (!data.order.shippingLines || data.order.shippingLines.length === 0) {
          return "Please select a delivery method before proceeding to payment.";
        }
      }

      if (
        toState === "Shipped" ||
        toState === "PartiallyShipped" ||
        toState === "Delivered" ||
        toState === "PartiallyDelivered"
      ) {
        const validFromState =
          fromState === "InspectionApproved" ||
          (toState === "Shipped" && fromState === "PartiallyShipped") ||
          ((toState === "Delivered" || toState === "PartiallyDelivered") &&
            (fromState === "Shipped" ||
              fromState === "PartiallyShipped" ||
              fromState === "PartiallyDelivered"));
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

/**
 * Custom Vendure FulfillmentProcess closing the Admin Fulfillment bypass:
 * prevents any Fulfillment from transitioning to Shipped or Delivered unless
 * every linked Order is in an approved post-inspection state and passes
 * BaleInspectionService.areAllOrderLinesApproved().
 */
export const baleInspectionFulfillmentProcess: FulfillmentProcess<string> = {
  init(injector) {
    fulfillmentInspectionServiceRef = injector.get(BaleInspectionService);
    fulfillmentOrderServiceRef = injector.get(OrderService);
  },
  async onTransitionStart(_fromState, toState, data) {
    if (toState !== "Shipped" && toState !== "Delivered") {
      return;
    }

    if (!data.orders || data.orders.length === 0) {
      return `Blocked fulfillment transition to ${toState}: no linked order found to verify buyer video approval.`;
    }

    if (!fulfillmentInspectionServiceRef) {
      return `Blocked fulfillment transition to ${toState}: bale inspection service is not initialized.`;
    }

    for (const orderRef of data.orders) {
      const hydratedOrder =
        orderRef.lines && orderRef.lines.length > 0
          ? orderRef
          : fulfillmentOrderServiceRef
            ? await fulfillmentOrderServiceRef.findOne(data.ctx, orderRef.id, [
                "lines",
              ])
            : orderRef;

      const order = hydratedOrder ?? orderRef;
      if (!FULFILLMENT_SHIPPABLE_ORDER_STATES.has(String(order.state))) {
        return `Blocked fulfillment transition to ${toState}: order ${order.code} is in state "${order.state}" and must be approved by the buyer (InspectionApproved) before dispatch.`;
      }

      const requiredLines = (order.lines ?? []).map((line) => ({
        lineId: String(line.id),
        quantity: line.quantity,
      }));
      if (requiredLines.length === 0) {
        return `Blocked fulfillment transition to ${toState}: unable to verify approved bale lines for order ${order.code}.`;
      }

      const check =
        await fulfillmentInspectionServiceRef.areAllOrderLinesApproved(
          data.ctx,
          String(order.id),
          requiredLines
        );
      if (!check.allowed) {
        return `Blocked fulfillment transition to ${toState}: order ${order.code} still has ${check.pendingLineIds.length} bale line(s) awaiting full buyer video approval.`;
      }
    }
  },
};


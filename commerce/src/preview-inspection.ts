import { AsyncLocalStorage } from "node:async_hooks";
import { randomBytes, createHash } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import {
  FulfillmentHandler,
  LanguageCode,
  Order,
  OrderService,
  RequestContextService,
  TransactionalConnection,
  type RequestContext,
  type FulfillmentProcess,
  type OrderProcess,
} from "@vendure/core";
import {
  BaleInspectionRecord,
  INSPECTION_CONSENT_TEXT,
  INSPECTION_CONSENT_VERSION,
} from "./plugins/bale-inspection/bale-inspection.entity";

// Only preview.ts registers these. Keep generic Admin API mutations from
// creating stock sales (Pending) or advancing inspection outside this transaction.
const lane = new AsyncLocalStorage<boolean>();
// A transition veto alone leaves a Created fulfillment in Vendure.
export const previewManual = new FulfillmentHandler({
  code: "manual-fulfillment",
  description: [
    { languageCode: LanguageCode.en, value: "Staging inspection desk" },
  ],
  args: {},
  createFulfillment(_ctx, orders) {
    if (
      !lane.getStore() ||
      orders.length !== 1 ||
      orders[0].state !== "InspectionApproved"
    )
      throw Error("Use the staging inspection desk.");
    return {
      method: "Simulated dispatch",
      trackingCode: "TEST-" + orders[0].code,
    };
  },
});
export const previewFulfillment: FulfillmentProcess<string> = {
  onTransitionStart() {
    if (!lane.getStore()) throw Error("Use the staging inspection desk.");
  },
};
export const previewOrders: OrderProcess<"InspectionApproved"> = {
  transitions: { InspectionApproved: { to: ["AwaitingBuyerApproval"] } },
  onTransitionStart(from, to) {
    if (
      !lane.getStore() &&
      (/Inspection|BuyerApproval|Shipped|Delivered/.test(to) ||
        /Inspection|BuyerApproval/.test(from))
    )
      throw Error("Use the staging inspection desk.");
  },
};

type Input = {
  action: string;
  code: string;
  version: number;
  photo?: string;
  video?: string;
  consent?: string;
};
function media(value: unknown, prefix: string, signature: string, offset = 0) {
  if (typeof value !== "string" || !value.startsWith(prefix)) throw Error();
  const bytes = Buffer.from(value.slice(prefix.length), "base64");
  if (
    bytes.length < 32 ||
    bytes.length > 1024 * 1024 ||
    bytes.toString("base64") !== value.slice(prefix.length) ||
    bytes.toString("hex", offset, offset + signature.length / 2) !== signature
  )
    throw Error();
  return bytes;
}
function checked<T extends object>(result: T) {
  if ("errorCode" in result) throw Error();
  return result;
}
export async function inspections(app: INestApplication) {
  const db = app.get(TransactionalConnection),
    orders = app.get(OrderService);
  // Small synthetic fixtures only. Never add media to the catalog, assets or logs.
  await db.rawConnection.query(`CREATE TABLE IF NOT EXISTS preview_evidence (
 order_id int REFERENCES "order"(id), version int, photo bytea NOT NULL, video bytea NOT NULL,
 expires timestamptz NOT NULL DEFAULT now()+interval '48 hours',
 PRIMARY KEY(order_id,version))`);
  async function summary(ctx: RequestContext, o: Order) {
    const [row] = await db
      .getRepository(ctx, Order)
      .query(
        "SELECT version,expires,expires <= clock_timestamp() AS expired FROM preview_evidence WHERE order_id=$1 ORDER BY version DESC LIMIT 1",
        [o.id],
      );
    return row;
  }
  async function run(input: Input, buyer?: Order["id"]) {
    const { action, code, version } = input;
    if (typeof code !== "string" || !code || code.length > 64) throw Error();
    const ctx = await app
      .get(RequestContextService)
      .create({ apiType: buyer == null ? "admin" : "shop" });
    return lane.run(true, () =>
      db.withTransaction(ctx, async (tx) => {
        const repo = db.getRepository(tx, BaleInspectionRecord);
        await repo.query("SELECT pg_advisory_xact_lock(873204)");
        const o = await orders.findOneByCode(tx, code, [
          "customer",
          "payments",
          "lines",
          "lines.productVariant",
          "fulfillments",
        ]);
        if (
          !o ||
          !o.customer ||
          !/^([a-z0-9]{4,24})@example\.invalid$/.test(
            o.customer.emailAddress,
          ) ||
          (buyer != null && o.customer.id !== buyer) ||
          o.payments.length !== 1 ||
          o.payments[0].method !== "dummy-payment" ||
          o.payments[0].state !== "Settled" ||
          o.totalWithTax !== o.payments[0].amount ||
          !o.lines.length ||
          o.lines.some((l) => l.quantity < 1)
        )
          throw Error();
        const orderId = String(o.id);
        if (o.code !== code) throw Error();
        const current = await summary(tx, o);
        const n = current?.version ?? 0;
        const describe = async () => ({
          code,
          state: (await orders.findOne(tx, o.id))!.state,
          version: (await summary(tx, o))?.version ?? 0,
          items: o.lines.map((l) => l.productVariant.sku + " × " + l.quantity),
        });
        if (buyer == null && action === "lookup") return describe();
        if (n !== version || o.fulfillments.length) throw Error();
        const transition = async (state: Order["state"]) =>
          checked(await orders.transitionToState(tx, o.id, state));
        if (buyer == null && action === "publish") {
          if (
            ![
              "PaymentSettled",
              "AwaitingBuyerApproval",
              "InspectionApproved",
              "InspectionDisputed",
            ].includes(o.state) ||
            n >= 10
          )
            throw Error();
          const photo = media(input.photo, "data:image/jpeg;base64,", "ffd8ff");
          const video = media(
            input.video,
            "data:video/mp4;base64,",
            "66747970",
            4,
          );
          await repo.query(
            "INSERT INTO preview_evidence(order_id,version,photo,video) VALUES ($1,$2,$3,$4)",
            [o.id, n + 1, photo, video],
          );
          if (n)
            await repo.update(
              { orderId, videoVersion: n },
              { status: "superseded" },
            );
          const videoSha256 = createHash("sha256").update(video).digest("hex");
          await repo.save(
            o.lines.map((l) =>
              repo.create({
                orderId,
                orderCode: code,
                orderLineId: String(l.id),
                skuCode: l.productVariant.sku,
                coveredQuantity: l.quantity,
                videoVersion: n + 1,
                tokenHash: randomBytes(32).toString("hex"),
                status: "awaiting_approval",
                videoSha256,
              }),
            ),
          );
          if (o.state === "PaymentSettled" || o.state === "InspectionDisputed")
            await transition("AwaitingInspection");
          if (o.state !== "AwaitingBuyerApproval")
            await transition("AwaitingBuyerApproval");
          return describe();
        }
        if (!current) throw Error();
        const records = await repo.findBy({ orderId, videoVersion: n });
        if (
          records.length !== o.lines.length ||
          !o.lines.every((l) =>
            records.some(
              (r) =>
                r.orderLineId === String(l.id) &&
                r.coveredQuantity === l.quantity &&
                r.skuCode === l.productVariant.sku,
            ),
          )
        )
          throw Error();
        if (
          buyer != null &&
          o.state === "AwaitingBuyerApproval" &&
          !current.expired &&
          records.every((r) => r.status === "awaiting_approval")
        ) {
          if (action === "review") {
            const [data] = await repo.query(
              "SELECT photo,video FROM preview_evidence WHERE order_id=$1 AND version=$2",
              [o.id, n],
            );
            return {
              photo: "data:image/jpeg;base64," + data.photo.toString("base64"),
              video: "data:video/mp4;base64," + data.video.toString("base64"),
              consent: INSPECTION_CONSENT_VERSION,
              text: INSPECTION_CONSENT_TEXT,
            };
          }
          if (
            action === "approve" &&
            input.consent === INSPECTION_CONSENT_VERSION
          ) {
            await repo.update(
              { orderId, videoVersion: n },
              {
                status: "approved",
                approvedAt: new Date(),
                consentCopyVersion: INSPECTION_CONSENT_VERSION,
              },
            );
            await transition("InspectionApproved");
          } else if (action === "dispute") {
            await repo.update(
              { orderId, videoVersion: n },
              { status: "disputed" },
            );
            await transition("InspectionDisputed");
          } else throw Error();
          return describe();
        }
        if (
          buyer == null &&
          action === "ship" &&
          o.state === "InspectionApproved" &&
          records.every(
            (r) =>
              r.status === "approved" &&
              r.approvedAt &&
              r.approvedAt < current.expires,
          )
        ) {
          const f = checked(
            await orders.createFulfillment(tx, {
              lines: o.lines.map((l) => ({
                orderLineId: l.id,
                quantity: l.quantity,
              })),
              handler: {
                code: "manual-fulfillment",
                arguments: [],
              },
            }),
          );
          if (!("id" in f)) throw Error();
          checked(
            await orders.transitionFulfillmentToState(tx, f.id, "Shipped"),
          );
          const result = await describe();
          if (result.state !== "Shipped") throw Error();
          return result;
        }
        throw Error();
      }),
    );
  }
  return { run, summary };
}
export type Inspections = Awaited<ReturnType<typeof inspections>>;

declare module "@vendure/core" {
  interface OrderStates {
    AwaitingInspection: never;
    AwaitingBuyerApproval: never;
    InspectionApproved: never;
    InspectionDisputed: never;
  }
}

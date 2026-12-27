import type { INestApplication } from "@nestjs/common";
import {
  AuthService,
  CustomerService,
  OrderService,
  ProductVariant,
  RequestContextService,
  SessionService,
  StockLevelService,
  TransactionalConnection,
  type Order,
  type SortParameter,
  type RequestContext,
} from "@vendure/core";
import { createHash, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import bales from "./seed/preview-bales.json";
import { calculateBaleDeliveryQuote } from "./plugins/zip-freight-tax/rates-and-rules";

const destination = {
  countryCode: "US",
  postalCode: "90210",
  speed: "standard",
} as const;
function checked<T extends object>(value: T) {
  if ("errorCode" in value) throw Error(String(value.errorCode));
  return value;
}

export function testShop(app: INestApplication) {
  const db = app.get(TransactionalConnection),
    contexts = app.get(RequestContextService);
  const customers = app.get(CustomerService),
    orders = app.get(OrderService),
    levels = app.get(StockLevelService);
  const digest = process.env.TEST_SHOP_SHA256;
  async function stock(
    ctx: RequestContext,
    id: ProductVariant["id"],
    lockStockLevels = false,
  ) {
    const { stockOnHand, stockAllocated } = await levels.getAvailableStock(
      ctx,
      id,
      { lockStockLevels },
    );
    return { stockOnHand, stockAllocated, stock: stockOnHand - stockAllocated };
  }
  async function view(ctx: RequestContext, o: Order) {
    const line = o.lines[0];
    return {
      code: o.code,
      state: o.state,
      total: o.totalWithTax,
      originalTotal: o.payments[0]?.amount,
      sku: line.productVariant.sku,
      ...(await stock(ctx, line.productVariant.id)),
    };
  }
  return async (req: IncomingMessage, res: ServerResponse) => {
    function reply(status: number, data: object = {}) {
      res.statusCode = status;
      res.end(JSON.stringify(data));
    }
    if (
      req.method !== "POST" ||
      !digest ||
      !/^[a-f0-9]{64}$/.test(digest) ||
      !req.headers.authorization?.startsWith("Bearer ") ||
      !timingSafeEqual(
        Buffer.from(digest, "hex"),
        createHash("sha256")
          .update(req.headers.authorization.slice(7))
          .digest(),
      )
    )
      return reply(403);
    let raw = "";
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 1024) return reply(413);
    }
    try {
      const { action, username, password, sku, code, total } = JSON.parse(raw);
      const ctx = await contexts.create({ apiType: "shop" });
      let session: string | undefined;
      if (action === "register" || action === "login") {
        if (
          typeof username !== "string" ||
          !/^[a-z0-9]{4,24}$/.test(username) ||
          typeof password !== "string" ||
          password.length < 12 ||
          password.length > 64
        )
          return reply(400);
        const emailAddress = username + "@example.invalid";
        if (action === "register")
          await db.withTransaction(ctx, async (tx) =>
            checked(
              await customers.registerCustomerAccount(tx, {
                emailAddress,
                password,
                firstName: "Synthetic",
                lastName: "Tester",
              }),
            ),
          );
        const auth = await app
          .get(AuthService)
          .authenticate(ctx, "shop", "native", {
            username: emailAddress,
            password,
          });
        if (!("token" in auth)) return reply(401);
        session = auth.token;
      } else if (
        !["status", "cart", "pay", "cancel", "verify"].includes(action)
      )
        return reply(400);
      const token = session || req.headers["x-test-session"];
      if (typeof token !== "string" || !token) return reply(401);
      const cached = await app.get(SessionService).getSessionFromToken(token);
      if (
        !cached?.user ||
        cached.apiType !== "shop" ||
        !/^[a-z0-9]{4,24}@example\.invalid$/.test(cached.user.identifier)
      )
        return reply(401);
      const userId = cached.user.id;
      const customer = await customers.findOneByUserId(ctx, userId);
      if (!customer) return reply(401);
      if (["cart", "pay", "cancel"].includes(action))
        await db.withTransaction(ctx, async (tx) => {
          // Serialize this small test lane across replicas, including retries without a cart yet.
          await db
            .getRepository(tx, ProductVariant)
            .query("SELECT pg_advisory_xact_lock(873204)");
          if (action === "cancel") {
            if (typeof code !== "string") throw Error();
            const order = await orders.findOneByCode(tx, code, [
              "customer",
              "payments",
            ]);
            if (
              !order ||
              order.customer?.id !== customer.id ||
              order.payments.length !== 1 ||
              order.payments[0].method !== "dummy-payment" ||
              order.state !== "PaymentSettled"
            )
              throw Error();
            checked(
              await orders.cancelOrder(tx, {
                orderId: order.id,
                reason: "Cancelled simulated purchase",
              }),
            );
            return;
          }
          const active = await orders.getActiveOrderForUser(tx, userId);
          if (action === "cart") {
            if (!bales.some((b) => b.sku === sku)) throw Error();
            const variant = await db
              .getRepository(tx, ProductVariant)
              .findOneByOrFail({ sku, enabled: true });
            const { id } = active || (await orders.create(tx, userId));
            if (active) checked(await orders.removeAllItemsFromOrder(tx, id));
            checked(await orders.addItemToOrder(tx, id, variant.id, 1));
            await orders.updateCustomFields(tx, id, {
              buyerWhatsapp: "+12025550123",
            });
            await orders.setShippingAddress(tx, id, {
              countryCode: "US",
              postalCode: "90210",
              streetLine1: "1 Test Street",
              city: "Beverly Hills",
              province: "CA",
              fullName: "Synthetic Tester",
            });
            const method = (
              await orders.getEligibleShippingMethods(tx, id)
            ).find((m) => m.code === "standard-delivery");
            if (!method) throw Error();
            checked(await orders.setShippingMethod(tx, id, [method.id]));
            return;
          }
          if (!active || active.code !== code) throw Error();
          const order = await orders.findOne(tx, active.id, [
            "lines",
            "lines.productVariant",
            "shippingLines",
          ]);
          if (
            !order ||
            order.lines.length !== 1 ||
            order.lines[0].quantity !== 1 ||
            order.currencyCode !== "USD"
          )
            throw Error();
          const variant = order.lines[0].productVariant;
          if (
            sku !== variant.sku ||
            !bales.some((b) => b.sku === variant.sku) ||
            !variant.enabled ||
            (await stock(tx, variant.id, true)).stock < 1
          )
            throw Error();
          const price = await db
            .getRepository(tx, ProductVariant)
            .findOneOrFail({
              where: { id: variant.id },
              relations: ["productVariantPrices"],
            });
          const usd = price.productVariantPrices.find(
            (p) => p.channelId === tx.channelId && p.currencyCode === "USD",
          );
          const weightKg = (variant.customFields as { weightKg: number })
            .weightKg;
          if (!usd || usd.price <= 0 || !(weightKg >= 15 && weightKg <= 45))
            throw Error();
          const quote = calculateBaleDeliveryQuote({
            ...destination,
            items: [
              { quantity: 1, weightKg, baseProductPriceUsdCents: usd.price },
            ],
          });
          if (
            total !== quote.grandTotalMinor ||
            total !== order.totalWithTax ||
            order.lines[0].unitPrice !== usd.price
          )
            throw Error();
          checked(
            await orders.transitionToState(tx, active.id, "ArrangingPayment"),
          );
          const paid = checked(
            await orders.addPaymentToOrder(tx, active.id, {
              method: "dummy-payment",
              metadata: { simulated: true },
            }),
          );
          if (
            !("state" in paid) ||
            paid.state !== "PaymentSettled" ||
            paid.totalWithTax !== total
          )
            throw Error();
        });
      const relations = [
        "customer",
        "lines",
        "lines.productVariant",
        "shippingLines",
        "payments",
      ] as const;
      if (action === "verify") {
        // Independent management-side read, restricted to this session's own order.
        const admin = await contexts.create({ apiType: "admin" });
        if (typeof code !== "string") return reply(400);
        const order = await orders.findOneByCode(admin, code, [...relations]);
        if (!order || order.customer?.id !== customer.id) return reply(404);
        return reply(200, await view(admin, order));
      }
      const history = await orders.findByCustomerId(
        ctx,
        customer.id,
        {
          take: 50,
          sort: { createdAt: "DESC" as SortParameter<Order>["createdAt"] },
        },
        [...relations],
      );
      const cart = history.items.find((o) => o.active);
      return reply(200, {
        session,
        cart: cart ? await view(ctx, cart) : null,
        orders: await Promise.all(
          history.items.filter((o) => !o.active).map((o) => view(ctx, o)),
        ),
      });
    } catch {
      reply(409);
    }
  };
}

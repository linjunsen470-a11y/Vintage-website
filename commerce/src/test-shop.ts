import { withSettings, type Markets } from "./preview-settings";
import type { Inspections } from "./preview-inspection";
import type { INestApplication } from "@nestjs/common";
import {
  AuthService,
  CustomerService,
  OrderService,
  PromotionService,
  ProductVariant,
  RequestContextService,
  SessionService,
  StockLevelService,
  TransactionalConnection,
  Order,
  ChannelService,
  Customer,
  type SortParameter,
  type RequestContext,
} from "@vendure/core";
import type { IncomingMessage, ServerResponse } from "node:http";
import { authorizeTest } from "./preview-admin";
import { parseBag, marketQuote, type Bag } from "./preview-market";

const relations = [
  "customer",
  "lines",
  "lines.productVariant",
  "surcharges",
  "shippingLines",
  "shippingLines.shippingMethod",
  "payments",
  "payments.refunds",
] as const;
function checked<T extends object>(value: T) {
  if ("errorCode" in value) throw Error(String(value.errorCode));
  return value;
}

export function testShop(
  app: INestApplication,
  inspection: Inspections,
  settings: Markets,
) {
  const db = app.get(TransactionalConnection),
    contexts = app.get(RequestContextService);
  const customers = app.get(CustomerService),
    orders = app.get(OrderService),
    levels = app.get(StockLevelService);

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
    const pricesIncludeTax = o.currencyCode !== "USD";
    const items = await Promise.all(
      o.lines.map(async (line) => ({
        sku: line.productVariant.sku,
        quantity: line.quantity || line.orderPlacedQuantity,
        unitPrice: pricesIncludeTax ? line.unitPriceWithTax : line.unitPrice,
        ...(await stock(ctx, line.productVariant.id)),
      })),
    );
    const payment = o.payments[0];
    const coupon =
      payment?.metadata?.previewCoupon ??
      (o.couponCodes[0] && {
        code: o.couponCodes[0],
        amount:
          items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0) -
          (pricesIncludeTax ? o.subTotalWithTax : o.subTotal),
      });
    return {
      ...(coupon ? { coupon } : {}),
      ...(payment?.refunds?.length
        ? {
            refunds: payment.refunds.map(({ state, total }) => ({
              state,
              total,
            })),
          }
        : {}),
      inspection: o.active ? undefined : await inspection.summary(ctx, o),
      code: o.code,
      state: o.state,
      total: o.totalWithTax,
      originalTotal: o.payments[0]?.amount,
      countryCode: o.shippingAddress.countryCode,
      postalCode: o.shippingAddress.postalCode,
      speed: o.shippingLines[0]?.shippingMethod?.code?.replace(
        /-delivery$/,
        "",
      ),
      currency: o.currencyCode,
      pricesIncludeTax,
      subtotal: pricesIncludeTax ? o.subTotalWithTax : o.subTotal,
      shipping: o.shippingWithTax,
      tax: o.totalWithTax - o.total,
      items: items.sort((a, b) => a.sku.localeCompare(b.sku)),
    };
  }

  async function reconcile(tx: RequestContext, order: Order, bag: Bag) {
    const lines = [];
    if (
      order.lines.length !== bag.items.length ||
      !order.lines.length ||
      order.shippingLines.length !== 1
    )
      throw Error();
    for (const { sku, quantity } of bag.items) {
      const line = order.lines.find((l) => l.productVariant.sku === sku);
      if (!line || line.quantity !== quantity) throw Error();
      const variant = await db.getRepository(tx, ProductVariant).findOneOrFail({
        where: { id: line.productVariant.id, enabled: true },
        relations: ["productVariantPrices", "product", "channels"],
      });
      const unitPrice = variant.productVariantPrices.find(
        (p) =>
          p.channelId === tx.channelId &&
          p.currencyCode === bag.market.currency,
      )?.price;
      const weightKg = (variant.customFields as { weightKg: number }).weightKg;
      if (
        !variant.product?.enabled ||
        variant.product.deletedAt ||
        !variant.channels.some((c) => c.id === tx.channelId) ||
        !unitPrice ||
        unitPrice < 0 ||
        !(weightKg >= 15 && weightKg <= 45) ||
        line.listPrice !== unitPrice ||
        line.listPriceIncludesTax !== bag.market.pricesIncludeTax ||
        (await stock(tx, variant.id, true)).stock < quantity
      )
        throw Error();
      lines.push({
        quantity,
        unitPrice,
        weightKg,
        discountedTotal: order.couponCodes.length
          ? line.proratedLinePriceWithTax
          : undefined,
      });
    }
    const quote = marketQuote(bag, lines);
    const saved = await view(tx, order);
    if (order.couponCodes.length) {
      // Vendure owns eligibility and proration. Accept one active merchandise
      // promotion only, keeping independent checks on freight and line VAT.
      const promotions = app.get(PromotionService);
      const promo = checked(
        await promotions.validateCouponCode(
          tx,
          order.couponCodes[0],
          order.customer?.id,
          order.id,
        ),
      );
      const applied = await promotions.getActivePromotionsOnOrder(tx, order.id);
      if (
        order.couponCodes.length !== 1 ||
        applied.length !== 1 ||
        !("id" in promo) ||
        applied[0].id !== promo.id ||
        !saved.coupon ||
        saved.coupon.amount <= 0 ||
        saved.subtotal < 0 ||
        order.lines.some((l) => l.proratedLinePriceWithTax < 0)
      )
        throw Error();
    }
    if (
      saved.countryCode !== bag.countryCode ||
      saved.postalCode !== bag.postalCode ||
      saved.speed !== bag.speed ||
      saved.currency !== quote.currency ||
      saved.subtotal !== quote.productSubtotalMinor ||
      saved.shipping !== quote.selectedShippingMinor ||
      saved.tax !== quote.taxAmountMinor ||
      saved.total !== quote.grandTotalMinor
    )
      throw Error();
    return saved.coupon;
  }
  async function saveBag(
    tx: RequestContext,
    customer: Customer,
    userId: Customer["id"],
    bag: Bag,
    active: Order | null,
    coupon: string,
  ) {
    // One bag across channels. Replace only this synthetic customer's unplaced
    // cart on currency changes, inside the same transaction as the new quote.
    if (
      active &&
      (!bag.items.length || active.currencyCode !== bag.market.currency)
    ) {
      await orders.deleteOrder(tx, active.id);
      active = null;
    }
    if (!bag.items.length) return;
    if (!active && !(await customers.findOneByUserId(tx, userId)))
      await app
        .get(ChannelService)
        .assignToChannels(tx, Customer, customer.id, [tx.channelId]);
    const { id } = active || (await orders.create(tx, userId));
    if (active) {
      for (const old of active.couponCodes)
        await orders.removeCouponCode(tx, id, old);
      checked(await orders.removeAllItemsFromOrder(tx, id));
    }
    const variants = await db
      .getRepository(tx, ProductVariant)
      .findBy(bag.items.map(({ sku }) => ({ sku, enabled: true })));
    const added = await orders.addItemsToOrder(
      tx,
      id,
      bag.items.map(({ sku, quantity }) => ({
        productVariantId: variants.find((v) => v.sku === sku)!.id,
        quantity,
      })),
    );
    if (added.errorResults.length) throw Error();
    await orders.updateCustomFields(tx, id, { buyerWhatsapp: "+12025550123" });
    await orders.setShippingAddress(tx, id, {
      countryCode: bag.countryCode,
      postalCode: bag.postalCode,
      province: bag.province,
      streetLine1: "1 Test Street",
      city: "Test City",
      fullName: "Synthetic Tester",
    });
    const method = (await orders.getEligibleShippingMethods(tx, id)).find(
      (m) => m.code === bag.speed + "-delivery",
    );
    if (!method) throw Error();
    checked(await orders.setShippingMethod(tx, id, [method.id]));
    if (coupon) checked(await orders.applyCouponCode(tx, id, coupon));
    const order = await orders.findOne(tx, id, [...relations]);
    if (!order || order.customer?.id !== customer.id) throw Error();
    await reconcile(tx, order, bag);
  }
  return async (req: IncomingMessage, res: ServerResponse) => {
    function reply(status: number, data: object = {}) {
      res.statusCode = status;
      res.end(JSON.stringify(data));
    }
    if (!(await authorizeTest(req))) return reply(403);
    let raw = "";
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 1024) return reply(413);
    }
    try {
      const {
        action,
        username,
        password,
        items,
        countryCode,
        postalCode,
        speed,
        code,
        total,
        coupon = "",
        version,
        consent,
      } = JSON.parse(raw);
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
        ![
          "status",
          "cart",
          "pay",
          "cancel",
          "verify",
          "review",
          "approve",
          "dispute",
        ].includes(action)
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
      if (["review", "approve", "dispute"].includes(action)) {
        const result = await inspection.run(
          { action, code, version, consent },
          customer.id,
        );
        if (action === "review") return reply(200, result);
      }
      if (["cart", "pay", "cancel"].includes(action)) {
        if (typeof coupon !== "string" || coupon.length > 64) return reply(400);
        const bag =
          action === "cancel"
            ? undefined
            : parseBag(items, countryCode, postalCode, speed);
        const marketCtx = bag?.channelOrToken
          ? await contexts.create({
              apiType: "shop",
              channelOrToken: bag.channelOrToken,
            })
          : ctx;
        await db.withTransaction(marketCtx, async (tx) => {
          // Serialize this small test lane across replicas, including retries without a cart yet.
          await db
            .getRepository(tx, ProductVariant)
            .query("SELECT pg_advisory_xact_lock(873204)");
          if (action === "cancel") {
            if (typeof code !== "string") throw Error();
            const order = await orders.findOneByCode(tx, code, [
              "customer",
              "payments",
              "payments.refunds",
            ]);
            if (
              !order ||
              order.customer?.id !== customer.id ||
              order.payments.length !== 1 ||
              order.payments[0].method !== "dummy-payment" ||
              order.payments[0].state !== "Settled" ||
              order.payments[0].metadata.simulated !== true ||
              order.payments[0].refunds.length ||
              order.state !== "PaymentSettled"
            )
              throw Error();
            const payment = order.payments[0];
            const refund = checked(
              await orders.refundOrder(tx, {
                paymentId: payment.id,
                amount: payment.amount,
                reason: "Buyer cancelled simulated purchase",
              }),
            );
            if (
              !("state" in refund) ||
              refund.state !== "Pending" ||
              refund.total !== payment.amount
            )
              throw Error();
            await orders.settleRefund(tx, {
              id: refund.id,
              transactionId: "TEST-" + order.code,
            });
            checked(
              await orders.cancelOrder(tx, {
                orderId: order.id,
                cancelShipping: true,
                reason: "Cancelled simulated purchase",
              }),
            );
            return;
          }
          if (!bag) throw Error();
          return withSettings(
            await settings.read(bag.countryCode, tx),
            async () => {
              const active = await db
                .getRepository(tx, Order)
                .findOneBy({ customer: { id: customer.id }, active: true });
              if (
                active &&
                (active.state !== "AddingItems" || active.orderPlacedAt)
              )
                throw Error();
              if (action === "cart")
                return saveBag(
                  tx,
                  customer,
                  userId,
                  bag,
                  active,
                  coupon.trim(),
                );
              if (
                !active ||
                active.code !== code ||
                (active.couponCodes[0] ?? "") !== coupon ||
                active.totalWithTax !== total
              )
                throw Error();
              const order = await orders.findOne(tx, active.id, [...relations]);
              if (!order || order.customer?.id !== customer.id) throw Error();
              if (coupon) {
                await orders.applyPriceAdjustments(tx, order);
                if (
                  order.totalWithTax !== total ||
                  order.couponCodes[0] !== coupon
                )
                  throw Error();
              }
              const previewCoupon = await reconcile(tx, order, bag);
              checked(
                await orders.transitionToState(
                  tx,
                  active.id,
                  "ArrangingPayment",
                ),
              );
              const paid = checked(
                await orders.addPaymentToOrder(tx, active.id, {
                  method: "dummy-payment",
                  metadata: { simulated: true, previewCoupon },
                }),
              );
              if (
                !("state" in paid) ||
                paid.state !== "PaymentSettled" ||
                paid.totalWithTax !== total
              )
                throw Error();
            },
          );
        });
      }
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

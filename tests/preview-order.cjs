// Explicit staging opt-in. Playwright loads the local bundle. Only Node sees
// the expiring automation credential. Never attach it to a browser request.
const { chromium } = require("playwright");
const { randomBytes } = require("node:crypto");
const assert = require("node:assert/strict");
const disposable = process.env.LOCAL_SHOP_KEY;
const origin = disposable
  ? "http://127.0.0.1:43220"
  : "https://vintage-vendure-staging.up.railway.app";
const preview = "https://preview.realismthriftglobal.com";
const local = "http://127.0.0.1:43210";
const key = disposable || process.env.TEST_SHOP_KEY;
assert(key && key.length >= 32);
const skus = ["RTG-HD-18A", "RTG-TR-20DK"];

// Create a native promotion only on disposable loopback Postgres.
async function promotion(country) {
  assert(disposable && process.env.LOCAL_ADMIN_ASSERTION);
  const couponCode = "QA" + randomBytes(6).toString("hex");
  const response = await fetch(origin + "/admin-api", {
    method: "POST",
    redirect: "error",
    headers: {
      "cf-access-jwt-assertion": process.env.LOCAL_ADMIN_ASSERTION,
      origin: "https://vintage-admin.realismthriftglobal.com",
      "content-type": "application/json",
      ...(country === "US"
        ? {}
        : {
            "vendure-token":
              country === "GB" ? "realismthrift-uk" : "realismthrift-eu",
          }),
    },
    body: JSON.stringify({
      query:
        "mutation($input: CreatePromotionInput!){createPromotion(input:$input){...on Promotion{id couponCode} ...on ErrorResult{message}}}",
      variables: {
        input: {
          enabled: true,
          couponCode,
          conditions: [],
          actions: [
            {
              code: "order_percentage_discount",
              arguments: [{ name: "discount", value: "10" }],
            },
          ],
          translations: [
            {
              languageCode: "en",
              name: couponCode,
              description: "Synthetic QA",
            },
          ],
        },
      },
    }),
  });
  const result = await response.json();
  assert.equal(
    result.data?.createPromotion.couponCode,
    couponCode,
    JSON.stringify(result),
  );
  return couponCode;
}

async function test() {
  const { default: worker } = await import("../.wrangler/demo/worker.mjs");
  let session;
  const api = (body) =>
    fetch(origin + "/test", {
      method: "POST",
      redirect: "error",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer " + key,
        "x-test-session": session || "",
      },
      body: JSON.stringify(body),
    });
  async function call(body, expected = 200) {
    const r = await api(body);
    assert.equal(r.status, expected, body.action);
    return r.json();
  }
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    page.setDefaultTimeout(20000);
    await page.route("**/*", async (route) => {
      const req = route.request();
      const { origin: host, pathname } = new URL(req.url());
      if (host !== local) return route.abort();
      let r;
      if (pathname === "/test/api") {
        assert(req.headers()["x-test-session"] === (session || ""));
        r = await api(req.postDataJSON());
      } else if (pathname === "/api/preview-catalog") {
        r = await fetch(origin + "/catalog");
      } else if (["/test", "/shop.js", "/shop.css"].includes(pathname)) {
        r = await worker.fetch(
          new Request(preview + pathname, {
            headers: { "cf-access-jwt-assertion": "local-shell-only" },
          }),
          {},
        );
      } else return route.abort();
      return route.fulfill({
        status: r.status,
        contentType: r.headers.get("content-type"),
        body: await r.text(),
      });
    });
    const button = (name) => page.getByRole("button", { name });
    async function action(fn) {
      const response = page.waitForResponse(
        (r) => r.url() === local + "/test/api",
      );
      await fn();
      const r = await response;
      assert.equal(r.status(), 200, r.request().postDataJSON().action);
      return r.json();
    }
    const click = (name) => action(() => button(name).click());
    const select = (name, value) =>
      page.locator('select[name="' + name + '"]').selectOption(value);
    await page.goto(local + "/test");
    await page.fill(
      "input[name=username]",
      "qa" + randomBytes(8).toString("hex"),
    );
    await page.fill("input[name=password]", randomBytes(20).toString("hex"));
    session = (await click("Create test account")).session;
    assert(session);
    for (const countryCode of ["US", "GB", "DE"]) {
      await select("sku", skus[0]);
      await click("Add to bag and get total");
      if (countryCode !== "US")
        await action(() => select("countryCode", countryCode));
      if (countryCode === "DE") await action(() => select("speed", "express"));
      await click("Increase " + skus[0]);
      await click("Decrease " + skus[0]);
      await click("Increase " + skus[0]);
      await select("sku", skus[1]);
      let { cart } = await click("Add to bag and get total");
      const { postalCode, speed, code } = cart;
      let total = cart.total;
      const items = skus.map((sku, i) => ({ sku, quantity: 2 - i }));
      const pay = {
        action: "pay",
        items,
        countryCode,
        postalCode,
        speed,
        total,
        code,
      };
      assert.equal(cart.countryCode, countryCode);
      assert.deepEqual(
        cart.items.map(({ sku, quantity }) => ({ sku, quantity })),
        items,
      );
      const q = new URLSearchParams({
        country: countryCode,
        zip: postalCode,
        speed,
      });
      for (const item of items)
        q.append("item", item.sku + ":" + item.quantity);
      const quote = await (
        await fetch(
          disposable
            ? origin + "/quote?" + q
            : preview + "/api/preview-quote?" + q,
        )
      ).json();
      for (const [field, name] of Object.entries({
        subtotal: "productSubtotalMinor",
        shipping: "selectedShippingMinor",
        tax: "taxAmountMinor",
        total: "grandTotalMinor",
        pricesIncludeTax: "pricesIncludeTax",
        currency: "currency",
      }))
        assert.equal(cart[field], quote[name], field);
      assert.deepEqual((await action(() => page.reload())).cart, cart);
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      if (disposable && process.env.LOCAL_ADMIN_ASSERTION) {
        const coupon = await promotion(countryCode);
        const amount = Math.round(cart.subtotal / 10);
        await call(
          { ...pay, action: "cart", coupon: "missing-" + coupon },
          409,
        );
        const apply = async () => {
          await page.fill("input[name=coupon]", coupon);
          return (await click("Apply code")).cart;
        };
        assert.deepEqual((await apply()).coupon, { code: coupon, amount });
        assert.deepEqual((await click("Remove discount")).cart, cart);
        cart = await apply();
        assert.equal(cart.total, total - amount);
        await call(pay, 409);
        total = cart.total;
        Object.assign(pay, { total, coupon });
      }
      await call({ ...pay, total: total + 1 }, 409);
      await call({ ...pay, items: items.slice(1) }, 409);
      const verify = () => call({ action: "verify", code });
      try {
        const paid = (await click(/Simulate payment of/)).orders.find(
          (o) => o.code === code,
        );
        assert.equal(paid.state, "PaymentSettled");
        assert.equal(paid.originalTotal, total);
        const expected = cart.items.map((l) => ({
          ...l,
          stock: l.stock - l.quantity,
          stockAllocated: l.stockAllocated + l.quantity,
        }));
        assert.deepEqual(paid, {
          ...cart,
          items: expected,
          originalTotal: total,
          state: "PaymentSettled",
        });
        assert.deepEqual(await verify(), paid);
        await call(pay, 409);
        assert.deepEqual(
          (await action(() => page.reload())).orders.find(
            (o) => o.code === code,
          ),
          paid,
        );
        console.log(
          countryCode,
          code,
          paid.currency,
          paid.subtotal,
          paid.shipping,
          paid.tax,
          paid.total,
          expected.map((i) => i.stock),
        );
        page.once("dialog", (d) => d.accept());
        await click("Cancel test order");
      } finally {
        // Only this freshly created account's specific order is eligible.
        if ((await verify()).state === "PaymentSettled")
          await call({ action: "cancel", code });
      }
      const cancelled = await verify();
      assert.equal(cancelled.state, "Cancelled");
      assert.equal(cancelled.originalTotal, total);
      assert.deepEqual(cancelled.coupon, cart.coupon);
      assert.deepEqual(cancelled.refunds, [{ state: "Settled", total }]);
      await call({ action: "cancel", code }, 409);
      await page.getByText("Simulated refund · Settled").first().waitFor();
      assert.deepEqual(cancelled.items, cart.items);
      assert.deepEqual(
        (await call({ action: "status" })).orders.find((o) => o.code === code),
        cancelled,
      );
      console.log(
        "Cancelled",
        code,
        cancelled.items.map((i) => i.stock),
      );
    }
  } finally {
    await browser.close();
  }
}
test().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});

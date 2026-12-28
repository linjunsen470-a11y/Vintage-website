// Local only. Use a disposable preview database and local Access fixtures.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const api = "http://127.0.0.1:43220";
const admin = "https://vintage-admin.realismthriftglobal.com";
const shop = "https://preview.realismthriftglobal.com";
const assertion = process.env.LOCAL_ADMIN_ASSERTION;
const key = process.env.LOCAL_SHOP_KEY;
assert(assertion && key);
function post(body, session = "", desk = false) {
  return fetch(api + (desk ? "/admin/inspection" : "/test"), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(desk
        ? { origin: admin, "cf-access-jwt-assertion": assertion }
        : { authorization: "Bearer " + key, "x-test-session": session }),
    },
    body: JSON.stringify(body),
  });
}
const random = () => randomBytes(10).toString("hex");
async function main() {
  const worker = (await import("../.wrangler/demo/worker.mjs")).default;
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
  });
  try {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    ctx.setDefaultTimeout(6000);
    await ctx.route("**/*", async (route) => {
      const req = route.request(),
        { pathname, origin } = new URL(req.url());
      let r;
      if (origin === admin && pathname === "/admin/inspection")
        r =
          req.method() === "POST"
            ? await post(req.postDataJSON(), "", true)
            : await fetch(api + pathname, {
                headers: { "cf-access-jwt-assertion": assertion },
              });
      else if (origin !== shop) return route.abort();
      else if (pathname === "/test/api")
        r = await post(req.postDataJSON(), req.headers()["x-test-session"]);
      else if (pathname === "/api/preview-catalog")
        r = await fetch(api + "/catalog");
      else if (["/test", "/shop.js", "/shop.css"].includes(pathname))
        r = await worker.fetch(
          new Request(req.url(), {
            headers: { "cf-access-jwt-assertion": "shell" },
          }),
          {},
        );
      else return route.abort();
      return route.fulfill({
        status: r.status,
        headers: Object.fromEntries(r.headers),
        body: Buffer.from(await r.arrayBuffer()),
      });
    });
    const buyer = await ctx.newPage(),
      desk = await ctx.newPage();
    async function click(page, name) {
      const response = page.waitForResponse(
        (r) => r.request().method() === "POST",
      );
      await page.getByRole("button", { name }).click();
      const r = await response;
      assert.equal(r.status(), 200, String(name));
      return r.json();
    }
    await buyer.goto(shop + "/test");
    await buyer.fill("[name=username]", random());
    await buyer.fill("[name=password]", random());
    const { session } = await click(buyer, "Create test account");
    await buyer.selectOption("[name=sku]", "RTG-HD-18A");
    await click(buyer, "Add to bag and get total");
    await buyer.selectOption("[name=sku]", "RTG-TR-20DK");
    const { cart } = await click(buyer, "Add to bag and get total");
    const { code } = cart;
    await click(buyer, /Simulate payment/);
    await desk.goto(admin + "/admin/inspection");
    await desk.fill("#code", code);
    assert.equal((await click(desk, "Look up order")).state, "PaymentSettled");
    async function publish(version) {
      await desk.setInputFiles(
        "#photo",
        "public/images/inspection-video-still.jpg",
      );
      await desk.setInputFiles("#video", "deploy/sample.mp4");
      const result = await click(desk, "Publish for buyer review");
      assert.equal(result.version, version);
      assert.equal(result.state, "AwaitingBuyerApproval");
      await click(buyer, "Refresh cart and orders");
      const review = await click(buyer, "Review photo and video");
      await buyer.waitForFunction(
        () =>
          document.querySelector('img[src^="data:"]')?.naturalWidth > 0 &&
          document.querySelector('video[src^="data:"]')?.readyState >= 1,
      );
      return review.consent;
    }
    const consent = await publish(1);
    async function adminQuery(query) {
      const r = await fetch(api + "/admin-api", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: admin,
          "cf-access-jwt-assertion": assertion,
        },
        body: JSON.stringify({ query }),
      });
      return r.json();
    }
    assert(/^[A-Z0-9]+$/.test(code));
    const read =
      'query {orders(options:{filter:{code:{eq:"' +
      code +
      '"}}}){items{lines{id} fulfillments{id}}}}';
    const line = (await adminQuery(read)).data.orders.items[0].lines[0].id;
    const direct = await adminQuery(
      'mutation{addFulfillmentToOrder(input:{lines:[{orderLineId:"' +
        line +
        '",quantity:1}],handler:{code:"manual-fulfillment",arguments:[]}}){__typename}}',
    );
    assert(
      direct.errors?.length ||
        direct.data.addFulfillmentToOrder.__typename ===
          "FulfillmentStateTransitionError",
    );
    assert.deepEqual(
      (await adminQuery(read)).data.orders.items[0].fulfillments,
      [],
    );

    const other = (
      await (
        await post({
          action: "register",
          username: random(),
          password: random(),
        })
      ).json()
    ).session;
    assert(other);
    for (const action of ["review", "approve", "dispute"])
      assert.equal(
        (await post({ action, code, version: 1, consent }, other)).status,
        409,
      );
    const ship = (version) => post({ action: "ship", code, version }, "", true);
    assert.equal((await ship(1)).status, 409);
    await click(buyer, "Approve v1");
    await publish(2);
    assert.equal(
      (await post({ action: "approve", code, version: 1, consent }, session))
        .status,
      409,
    );
    assert.equal((await ship(1)).status, 409);
    await click(buyer, "Request reinspection");
    await publish(3);
    const { Client } = require("../commerce/node_modules/pg");
    const conn = new Client({
      connectionString: "postgresql://postgres@127.0.0.1:5439/postgres",
    });
    await conn.connect();
    try {
      const expired = await conn.query(
        'UPDATE preview_evidence SET expires=now() WHERE version=3 AND order_id=(SELECT id FROM "order" WHERE code=$1)',
        [code],
      );
      assert.equal(expired.rowCount, 1);
    } finally {
      await conn.end();
    }
    assert.equal(
      (await post({ action: "approve", code, version: 3, consent }, session))
        .status,
      409,
    );
    assert.equal((await ship(3)).status, 409);
    await publish(4);
    await click(buyer, "Approve v4");
    await click(desk, "Look up order");
    assert.equal((await click(desk, "Simulate shipment")).state, "Shipped");
    assert.equal((await ship(4)).status, 409);
    const final = (await click(buyer, "Refresh cart and orders")).orders[0];
    assert.equal(final.state, "Shipped");
    assert.deepEqual(
      final.items,
      cart.items.map((l) => ({
        ...l,
        stock: l.stock - l.quantity,
        stockOnHand: l.stockOnHand - l.quantity,
      })),
    );
    console.log(code, final.state, final.items);
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

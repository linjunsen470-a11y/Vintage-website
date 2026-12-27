// Explicit opt-in. Creates one synthetic account and one simulated order on staging.
const { chromium } = require("playwright");
const { randomBytes } = require("node:crypto");
const assert = require("node:assert/strict");

async function test() {
  const key = process.env.TEST_SHOP_KEY;
  assert(key && key.length >= 32);
  const origin = "https://preview.realismthriftglobal.com";
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
  });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(20000);
    await page.goto(origin + "/test");
    const username = "qa" + randomBytes(8).toString("hex");
    const password = randomBytes(20).toString("hex");
    async function submit(label) {
      const response = page.waitForResponse(
        (r) => r.url() === origin + "/api/test",
      );
      await page.getByRole("button", { name: label }).click();
      const r = await response;
      assert.equal(r.status(), 200);
      return r.json();
    }
    for (const [name, value] of Object.entries({ key, username, password }))
      await page.locator('input[name="' + name + '"]').fill(value);
    const { session } = await submit("Create test account");
    assert(session);
    const { cart } = await submit("Add to bag and get total");
    console.log("Saved", cart);
    const { code, total, sku } = cart;
    const quote = await page.evaluate(
      async (sku) =>
        (
          await fetch(
            "/api/preview-quote?country=US&zip=90210&speed=standard&item=" +
              sku +
              ":1",
          )
        ).json(),
      sku,
    );
    assert.equal(total, quote.grandTotalMinor);
    await page.reload();
    await page.getByText("Bag " + code, { exact: false }).waitFor();
    const call = (action, amount) =>
      page.evaluate(
        async ({ key, session, action, amount, code, sku }) => {
          const r = await fetch("/api/test", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              authorization: "Bearer " + key,
              "x-test-session": session,
            },
            body: JSON.stringify({ action, code, sku, total: amount }),
          });
          return { status: r.status, data: await r.json() };
        },
        { key, session, action, amount, code, sku },
      );
    assert.equal((await call("pay", total + 1)).status, 409);
    assert.deepEqual((await call("status")).data.cart, cart);
    const {
      orders: [paid],
    } = await submit(/Simulate payment of/);
    console.log("Paid", paid);
    assert.equal(paid.code, code);
    assert.equal(paid.state, "PaymentSettled");
    assert.equal(paid.sku, sku);
    assert.equal(paid.total, total);
    assert.equal(paid.originalTotal, total);
    assert.equal(paid.stock, cart.stock - 1);
    assert.equal(paid.stockAllocated, cart.stockAllocated + 1);
    assert.equal((await call("pay", total)).status, 409);
    await page.reload();
    await page.getByText("#" + code).waitFor();
    assert.deepEqual((await call("status")).data.orders, [paid]);
    assert.deepEqual((await call("verify")).data, paid);
    console.log("Reload, retry and admin reconciliation passed");
  } finally {
    await browser.close();
  }
}
test().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});

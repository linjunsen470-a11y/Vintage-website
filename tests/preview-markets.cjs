// Disposable local PostgreSQL only. Use local signed Access fixtures.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const api = "http://127.0.0.1:43220",
  admin = "https://vintage-admin.realismthriftglobal.com",
  path = "/admin/markets";
const { LOCAL_ADMIN_ASSERTION: owner, SHOP_ASSERTION: shop } = process.env;
assert(owner && shop);
async function post(
  body,
  token = owner,
  status = 200,
  origin = admin,
  session,
) {
  const r = await fetch(api + (session !== undefined ? "/test" : path), {
    method: "POST",
    headers: {
      origin,
      "content-type": "application/json",
      "cf-access-jwt-assertion": token,
      "x-test-session": session || "",
    },
    body: JSON.stringify(body),
  });
  assert.equal(r.status, status, body.action);
  return r.json();
}
async function run() {
  assert.equal((await fetch(api + path)).status, 403);
  await post({ action: "list" }, shop, 403);
  await post({ action: "list" }, owner, 405, "https://example.org");
  const list = async () =>
    (await post({ action: "list" })).rules.find((r) => r.code === "DE");
  const before = await list(),
    save = (rule, status) => post({ action: "save", rule }, owner, status);
  for (const patch of [
    { vat: -1 },
    { currency: "USD" },
    { fx: 0 },
    { prices: {} },
  ])
    await save({ ...before, ...patch }, 409);
  const { session } = await post(
    {
      action: "register",
      username: randomBytes(8).toString("hex"),
      password: randomBytes(16).toString("hex"),
    },
    shop,
    200,
    admin,
    "",
  );
  assert(session);
  const call = (action, data = {}, status) =>
    post({ action, ...data }, shop, status, admin, session);
  const sku = "RTG-HD-18A",
    items = [
      { sku, quantity: 2 },
      { sku: "RTG-TR-20DK", quantity: 1 },
    ],
    bag = { countryCode: "DE", postalCode: "10115", speed: "standard", items };
  const quote = () =>
    fetch(
      api +
        "/quote?country=DE&zip=10115&speed=standard&item=RTG-HD-18A:2&item=RTG-TR-20DK:1",
    );
  const { cart } = await call("cart", bag);
  const pay = (c, status) =>
    call("pay", { ...bag, total: c.total, code: c.code }, status);
  await pay(cart);
  const verify = () => call("verify", { code: cart.code });
  const paid = await verify();
  const stale = (await call("cart", bag)).cart;
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 375, height: 800 },
    });
    page.setDefaultTimeout(10000);
    page.on("dialog", (d) => d.accept());
    await page.route("**/*", async (route) => {
      const req = route.request();
      if (req.url() !== admin + path) return route.abort();
      const r = await fetch(api + path, {
        method: req.method(),
        headers: {
          origin: admin,
          "cf-access-jwt-assertion": owner,
          "content-type": "application/json",
        },
        body: req.postData(),
      });
      await route.fulfill({
        status: r.status,
        contentType: r.headers.get("content-type"),
        body: await r.text(),
      });
    });
    await page.goto(admin + path);
    await page.selectOption("#country", "DE");
    for (const [name, value] of Object.entries({
      vat: 17.5,
      fx: 1.05,
      buffer: 2,
      standardUsdCents: 8350,
      [sku]: before.prices[sku] + 123,
    }))
      await page
        .locator('[name="' + name + '"]')
        .first()
        .fill(String(value));
    await page.getByText("Save changes", { exact: true }).click();
    await page.getByText("Saved changes for Germany.").waitFor();
    await save(before, 409);
    await pay(stale, 409);
    const q = await (await quote()).json();
    const fresh = (await call("cart", bag)).cart;
    assert.equal(q.taxRatePercent, 17.5);
    assert.equal(q.productSubtotalMinor, cart.subtotal + 246);
    assert.equal(q.selectedShippingMinor, 26800);
    assert.deepEqual(
      [fresh.total, fresh.tax, fresh.shipping],
      [q.grandTotalMinor, q.taxAmountMinor, q.selectedShippingMinor],
    );
    assert.deepEqual(await verify(), paid);
    const changed = await list();
    await save({ ...changed, enabled: false });
    assert.equal((await quote()).status, 409);
    await pay(fresh, 409);
    console.log(
      "PASS owner edits, stale and disabled checkout, saved order snapshot",
      fresh.total,
      fresh.tax,
    );
  } finally {
    await browser.close();
    await save({ ...before, revision: (await list()).revision });
    await call("cancel", { code: cart.code });
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

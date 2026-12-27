// Run with Playwright and Chromium against a demo deployment only.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
async function test() {
  const base = process.argv[2] || "https://preview.realismthriftglobal.com";
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
  });
  try {
    await Promise.all(
      [390, 1366].map(async (width) => {
        const page = await browser.newPage({
          viewport: { width, height: 850 },
          ignoreHTTPSErrors: base.includes("127.0.0.1"),
        });
        page.setDefaultTimeout(45000);
        page.on("pageerror", (e) => console.error(e));
        const text = (t) => page.getByText(t, { exact: false }).first();
        const click = async (t) => text(t).click();
        async function fits() {
          assert(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          );
        }
        await page.goto(base);
        await text("Shop the collection").waitFor();
        await fits();
        assert(
          await page
            .locator("img")
            .first()
            .evaluate((e) => e.naturalWidth > 0),
        );
        await click("Sign in");
        await click("Create account");
        await page.getByRole("button", { name: "Create account" }).click();
        async function verify() {
          const pin = await page.locator("details b").innerText();
          await page.locator("[name=pin]").fill(pin);
          await click("Verify & continue");
        }
        await verify();
        await click("Sign out");
        await page.getByRole("button", { name: "Continue" }).click();
        await verify();
        await text("Welcome, Alex").waitFor();
        if (width === 390) await click("Sign out");
        await page.goto(base + "/bales");
        await page.locator(".grid a").first().click();
        await click("Add to bag");
        await click("Continue shopping");
        await page.locator(".grid button").nth(1).click();
        await page.locator(".item").nth(1).waitFor();
        await fits();
        await page.getByRole("link", { name: /^Checkout/ }).click();
        await text("Pay now").waitFor();
        await fits();
        if (process.env.SHOTS)
          await page.screenshot({
            path: "/tmp/pay" + width + ".jpg",
            fullPage: true,
          });
        await page.getByLabel("ZIP code").fill("!");
        assert(await page.locator(".payNow").isDisabled());
        await page.getByLabel("Country / region").selectOption("GB");
        await page.locator("input[type=radio]").nth(1).check();
        await text("Pay now").waitFor();
        if (width === 390) await page.locator(".expand").click();
        await text("GBP").waitFor();
        console.log(
          width,
          await page.locator(".grand").innerText(),
          "fallback",
          await text("Live quote unavailable").count(),
        );
        await page.getByLabel("Saved test card").selectOption("Mastercard");
        await click("Pay now");
        await text("Your card was declined").waitFor();
        await page.getByLabel("Saved test card").selectOption("Visa");
        await click("Pay now");
        await click("Report an issue");
        await text("Shipment on hold").waitFor();
        assert(await text("Approve packing").isDisabled());
        await page.locator("video").evaluate((v) => v.play());
        await page.locator("input[type=checkbox]").check();
        await click("Approve packing");
        await click("View shipping update");
        await text("GZ-RT").waitFor();
        await fits();
        console.log(width, "passed");
      }),
    );
  } finally {
    await browser.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

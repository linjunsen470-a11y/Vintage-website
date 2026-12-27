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
        await page.locator(".grid a").first().click();
        await click("Add to bag");
        await text(/Vendure|Offline/).waitFor();
        assert(await text("Continue to card").isEnabled());
        await text("Total · USD").waitFor();
        await click("Add another pack");
        await page.locator(".grid button").nth(1).click();
        await page.locator(".line").nth(1).waitFor();
        await page.locator("input[type=text],input:not([type])").fill("!");
        await text("Check your postal").waitFor();
        assert(await text("Continue to card").isDisabled());
        await page.locator("select").selectOption("GB");
        await page.locator("input[type=radio]").nth(1).check();
        await text("Total · GBP").waitFor();
        await text(/Vendure|Offline/).waitFor();
        console.log(width, await text(/Vendure|Offline/).innerText());
        await fits();
        await click("Continue to card");
        await click("Simulate decline");
        await text("Card declined").waitFor();
        await page.getByRole("button", { name: /Retry/ }).click();
        await click("Report an issue");
        await text("Shipment on hold").waitFor();
        assert(await text("Approve packing").isDisabled());
        await page.locator("video").evaluate((v) => v.play());
        await page.locator("input[type=checkbox]").check();
        await click("Approve packing");
        await click("Simulate dispatch");
        await text("DEMO-GZ-001").waitFor();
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

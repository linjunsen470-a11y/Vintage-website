const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const base = process.argv[2] || "https://preview.realismthriftglobal.com";
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
  });
  try {
    for (const width of [390, 1366]) {
      const page = await browser.newPage({ viewport: { width, height: 850 } });
      const fits = async () =>
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
      await page.goto(base + "/bales");
      await page.locator(".grid article").first().waitFor();
      assert.equal(await page.locator(".grid article").count(), 12);
      const search = page.getByRole("searchbox", { name: "Search packs" });
      await search.fill("rtg-hd-18a");
      assert.equal(await page.locator(".grid article").count(), 1);
      await page.getByRole("link", { name: "hoodies", exact: true }).click();
      await page
        .getByRole("combobox", { name: "Weight", exact: true })
        .selectOption("18");
      await page
        .getByRole("combobox", { name: "Condition", exact: true })
        .selectOption("Grade A");
      await page
        .getByRole("combobox", { name: "Sort by" })
        .selectOption("price");
      await fits();
      assert.equal(await page.locator(".grid article").count(), 1);
      const avg = (await page.locator(".unit").innerText()).split(" ")[1];
      await page.locator(".grid a").click();
      const photo = page.locator(".packGallery > img");
      const first = await photo.getAttribute("src");
      await page.locator(".packGallery button").nth(1).press("Enter");
      assert.notEqual(await photo.getAttribute("src"), first);
      await photo.evaluate((image) => image.decode());
      await page.getByText("Wear & defects").waitFor();
      assert((await page.locator(".yield").innerText()).includes(avg));
      await fits();
      await page.getByText("← Collection").click();
      await page.locator(".grid article").first().waitFor();
      assert.equal(await search.inputValue(), "rtg-hd-18a");
      await search.fill("");
      assert.equal(
        await page
          .getByRole("combobox", { name: "Weight", exact: true })
          .inputValue(),
        "18",
      );
      await page
        .getByRole("combobox", { name: "Weight", exact: true })
        .selectOption("15");
      await page.getByText("No matching packs", { exact: false }).waitFor();
      await page.getByRole("link", { name: "Clear filters" }).click();
      await page.getByText("Compare pack sizes", { exact: false }).click();
      await page.locator(".examples").waitFor();
      assert.equal(await page.locator(".examples article").count(), 7);
      assert.equal(await page.locator(".examples small").count(), 14);
      assert.equal(await page.locator("button").count(), 0);
      await fits();
      await page.goto(base + "/bales");
      await page.locator(".grid button").first().click();
      await page.route("**/api/preview-quote?*", (route) =>
        route.fulfill({ json: { grandTotalMinor: 100, specs: [] } }),
      );
      await page.getByRole("link", { name: /^Checkout/ }).click();
      await page.getByText("Quote unavailable", { exact: true }).waitFor();
      assert(await page.locator(".payNow").isDisabled());
      await page.close();
      console.log(width, "specs passed");
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

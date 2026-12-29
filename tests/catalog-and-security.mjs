import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { INITIAL_BALE_CATALOG } from "../src/lib/catalog.ts";
import {
  DEFAULT_FX_RATES,
  FORWARDER_RATE_TABLE,
  SUPPORTED_MARKETS,
  calculateMarketQuote,
  resolvePostalCode as resolveStorefrontPostal,
} from "../src/lib/market-pricing.ts";
import {
  FORWARDER_RATE_TABLE as COMMERCE_RATES,
  SUPPORTED_MARKETS as COMMERCE_MARKETS,
  calculateBaleDeliveryQuote,
  resolvePostalCode as resolveCommercePostal,
} from "../commerce/dist/plugins/zip-freight-tax/rates-and-rules.js";

const require = createRequire(import.meta.url);
const { buildSync } = createRequire(require.resolve("wrangler"))("esbuild");

async function loadOceanpaymentModule() {
  const bundle = buildSync({
    entryPoints: ["src/lib/payments/oceanpayment.ts"],
    bundle: true,
    format: "esm",
    platform: "neutral",
    write: false,
  });
  const encoded = Buffer.from(bundle.outputFiles[0].text, "utf8").toString(
    "base64"
  );
  return import(`data:text/javascript;base64,${encoded}`);
}

function collectFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      out.push(...collectFiles(full));
    } else if (/\.(ts|tsx|js|mjs|cjs)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

test("catalog parity across src/lib/catalog.ts, drizzle/seed.sql, and commerce/src/seed/preview-bales.json", () => {
  const previewSeed = JSON.parse(
    readFileSync("commerce/src/seed/preview-bales.json", "utf8")
  );
  assert.equal(INITIAL_BALE_CATALOG.length, 12);
  assert.equal(previewSeed.length, 12);

  assert.deepEqual(
    previewSeed,
    INITIAL_BALE_CATALOG.map((p) => ({
      sku: p.skuCode,
      slug: p.slug,
      title: p.title,
      weightKg: p.weightKg,
      minPcs: p.pieceCountMin,
      maxPcs: p.pieceCountMax,
      grade: p.grade,
      baseUsdCents: p.exFactoryUsd * 100,
      stock: p.stockCount,
    }))
  );

  const sql = readFileSync("drizzle/seed.sql", "utf8");
  const rows = [
    ...sql.matchAll(
      /VALUES\s*\('[^']+',\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*'[^']*',\s*'[^']*',\s*'[^']*',\s*(\d+),\s*(\d+),\s*(\d+),\s*'([^']+)',\s*(\d+),\s*\d+,\s*\d+,\s*(\d+),/g
    ),
  ];
  assert.equal(rows.length, 12, "Expected 12 product INSERT rows in drizzle/seed.sql");

  const sqlCatalog = rows.map((m) => ({
    sku: m[2],
    slug: m[1],
    title: m[3],
    weightKg: Number(m[4]),
    minPcs: Number(m[5]),
    maxPcs: Number(m[6]),
    grade: m[7],
    baseUsdCents: Number(m[8]) * 100,
    stock: Number(m[9]),
  }));
  assert.deepEqual(sqlCatalog, previewSeed);
});

test("pricing parity across src/lib/market-pricing.ts and commerce zip-freight-tax rules", () => {
  assert.deepEqual(
    SUPPORTED_MARKETS.map(({ code, name, zone, currency, pricesIncludeTax, standardVatRatePercent }) => ({
      code,
      name,
      zone,
      currency,
      pricesIncludeTax,
      standardVatRatePercent,
    })),
    COMMERCE_MARKETS.map(({ code, name, zone, currency, pricesIncludeTax, standardVatRatePercent }) => ({
      code,
      name,
      zone,
      currency,
      pricesIncludeTax,
      standardVatRatePercent,
    }))
  );
  assert.deepEqual(FORWARDER_RATE_TABLE, COMMERCE_RATES);

  const cases = [
    { countryCode: "US", postalCode: "02108", speed: "standard" },
    { countryCode: "US", postalCode: "99501", speed: "express" },
    { countryCode: "GB", postalCode: "SW1A 1AA", speed: "standard" },
    { countryCode: "GB", postalCode: "BT1 5GS", speed: "express" },
    { countryCode: "DE", postalCode: "10115", speed: "standard" },
    { countryCode: "FR", postalCode: "75003", speed: "express" },
  ];

  for (const c of cases) {
    assert.deepEqual(
      resolveStorefrontPostal(c.countryCode, c.postalCode),
      resolveCommercePostal(c.countryCode, c.postalCode)
    );
    const items = [{ weightKg: 18, baseProductPriceUsdCents: 22800, quantity: 1 }];
    const sf = calculateMarketQuote({
      ...c,
      items,
      usNexusStates: [],
      fx: DEFAULT_FX_RATES,
    });
    const cm = calculateBaleDeliveryQuote({
      ...c,
      items,
      usNexusStates: [],
      fx: DEFAULT_FX_RATES,
    });
    assert.equal(sf.currency, cm.currency);
    assert.equal(sf.productSubtotalMinor, cm.productSubtotalMinor);
    assert.equal(sf.selectedShippingMinor, cm.selectedShippingMinor);
    assert.equal(sf.taxAmountMinor, cm.taxAmountMinor);
    assert.equal(sf.grandTotalMinor, cm.grandTotalMinor);
  }
});

test("Next.js OceanpaymentProvider.verifyWebhook parses XML/CDATA and form payloads and rejects account/terminal mismatch", async () => {
  const { OceanpaymentProvider, computeOceanpaymentWebhookSignValue } =
    await loadOceanpaymentModule();

  const provider = new OceanpaymentProvider({
    account: "ACCT-01",
    terminal: "TERM-USD",
    secureCode: "SUPERSECRET",
    apiUrl: "https://test-secure.oceanpayment.com/gateway/service/test",
  });

  const baseFields = {
    account: "ACCT-01",
    terminal: "TERM-USD",
    orderNumber: "RTG-1001",
    orderCurrency: "USD",
    orderAmount: "228.00",
    orderNotes: "",
    cardNumber: "411111******1111",
    paymentId: "OP-777",
    paymentAuthType: "0",
    paymentStatus: "1",
    paymentDetails: "Approved",
    paymentRisk: "0",
    secureCode: "SUPERSECRET",
  };
  const validSign = await computeOceanpaymentWebhookSignValue(baseFields);

  const xmlBody = `<response>
    <account>ACCT-01</account>
    <terminal><![CDATA[TERM-USD]]></terminal>
    <order_number>RTG-1001</order_number>
    <order_currency>USD</order_currency>
    <order_amount>228.00</order_amount>
    <card_number>411111******1111</card_number>
    <payment_id>OP-777</payment_id>
    <payment_authType>0</payment_authType>
    <payment_status>1</payment_status>
    <payment_details><![CDATA[Approved]]></payment_details>
    <payment_risk>0</payment_risk>
    <signValue>${validSign}</signValue>
  </response>`;
  const xmlRes = await provider.verifyWebhook(
    new Request("https://realismthriftglobal.com/api/webhooks/payment", {
      method: "POST",
      headers: { "Content-Type": "application/xml" },
      body: xmlBody,
    })
  );
  assert.equal(xmlRes.valid, true);
  assert.equal(xmlRes.paid, true);
  assert.equal(xmlRes.orderNumber, "RTG-1001");

  const formParams = new URLSearchParams({
    account: "ACCT-01",
    terminal: "TERM-USD",
    order_number: "RTG-1001",
    order_currency: "USD",
    order_amount: "228.00",
    card_number: "411111******1111",
    payment_id: "OP-777",
    payment_authType: "0",
    payment_status: "1",
    payment_details: "Approved",
    payment_risk: "0",
    signValue: validSign,
  });
  const formRes = await provider.verifyWebhook(
    new Request("https://realismthriftglobal.com/api/webhooks/payment", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: formParams.toString(),
    })
  );
  assert.equal(formRes.valid, true);
  assert.equal(formRes.paid, true);

  // Even with a valid SHA-256 signature for the wrong account/terminal, reject!
  const wrongTermSign = await computeOceanpaymentWebhookSignValue({
    ...baseFields,
    terminal: "TERM-OTHER",
  });
  const mismatchParams = new URLSearchParams({
    account: "ACCT-01",
    terminal: "TERM-OTHER",
    order_number: "RTG-1001",
    order_currency: "USD",
    order_amount: "228.00",
    card_number: "411111******1111",
    payment_id: "OP-777",
    payment_authType: "0",
    payment_status: "1",
    payment_details: "Approved",
    payment_risk: "0",
    signValue: wrongTermSign,
  });
  const mismatchRes = await provider.verifyWebhook(
    new Request("https://realismthriftglobal.com/api/webhooks/payment", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: mismatchParams.toString(),
    })
  );
  assert.equal(mismatchRes.valid, false);
  assert.match(String(mismatchRes.reason), /mismatch/i);

  const missingAcctParams = new URLSearchParams({
    terminal: "TERM-USD",
    order_number: "RTG-1001",
    order_currency: "USD",
    order_amount: "228.00",
    signValue: validSign,
  });
  const missingAcctRes = await provider.verifyWebhook(
    new Request("https://realismthriftglobal.com/api/webhooks/payment", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: missingAcctParams.toString(),
    })
  );
  assert.equal(missingAcctRes.valid, false);
});

test("commerce/src/plugins/ contains zero imports or references to preview- modules", () => {
  const files = collectFiles("commerce/src/plugins");
  assert.ok(files.length > 0);
  for (const file of files) {
    const content = readFileSync(file, "utf8");
    assert.equal(
      /preview-/.test(content),
      false,
      `Forbidden preview- reference found in ${file}`
    );
  }
});

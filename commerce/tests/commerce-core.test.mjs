import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateBaleDeliveryQuote,
  resolvePostalCode,
  SUPPORTED_MARKETS,
} from "../dist/plugins/zip-freight-tax/rates-and-rules.js";
import {
  computeOceanpaymentRequestSign,
  computeOceanpaymentWebhookSign,
  constantTimeEqualHex,
  resolveOceanpaymentEndpoint,
  resolveOceanpaymentTerminal,
} from "../dist/plugins/oceanpayment/oceanpayment.crypto.js";
import { baleInspectionOrderProcess } from "../dist/plugins/bale-inspection/bale-inspection.process.js";

test("supports US, UK, and all 27 EU member states (29 total)", () => {
  assert.equal(SUPPORTED_MARKETS.length, 29);
  assert.equal(SUPPORTED_MARKETS.filter((m) => m.zone === "EU").length, 27);
  assert.equal(
    SUPPORTED_MARKETS.find((m) => m.code === "US")?.pricesIncludeTax,
    false
  );
  assert.equal(
    SUPPORTED_MARKETS.find((m) => m.code === "GB")?.pricesIncludeTax,
    true
  );
  assert.equal(
    SUPPORTED_MARKETS.find((m) => m.code === "FR")?.pricesIncludeTax,
    true
  );
});

test("preserves US ZIP leading zeros, ZIP+4, and detects remote AK/HI/PR", () => {
  const boston = resolvePostalCode("US", "02108-1234");
  assert.equal(boston.valid, true);
  assert.equal(boston.normalizedPostalCode, "02108-1234");
  assert.equal(boston.stateCode, "MA");
  assert.equal(boston.isRemote, false);

  const honolulu = resolvePostalCode("US", "96815");
  assert.equal(honolulu.valid, true);
  assert.equal(honolulu.stateCode, "HI");
  assert.equal(honolulu.isRemote, true);
});

test("normalizes UK postcodes and flags Highlands/Islands/NI remote surcharge", () => {
  const london = resolvePostalCode("GB", "sw1a1aa");
  assert.equal(london.valid, true);
  assert.equal(london.normalizedPostalCode, "SW1A 1AA");
  assert.equal(london.isRemote, false);

  const belfast = resolvePostalCode("GB", "BT1 5GS");
  assert.equal(belfast.valid, true);
  assert.equal(belfast.isRemote, true);
});

test("calculates US pre-tax vs UK/EU VAT-inclusive quotes without double-charging", () => {
  const items = [{ weightKg: 18, baseProductPriceUsdCents: 21000, quantity: 1 }];

  // US (Brooklyn NY 11249): pre-tax product $210 + standard delivery $68 + NY 8.875% tax
  const usQuote = calculateBaleDeliveryQuote({
    countryCode: "US",
    postalCode: "11249",
    speed: "standard",
    items,
  });
  assert.equal(usQuote.currency, "USD");
  assert.equal(usQuote.pricesIncludeTax, false);
  assert.equal(usQuote.productSubtotalMinor, 21000);
  assert.equal(usQuote.selectedShippingMinor, 6800);
  assert.equal(usQuote.taxRatePercent, 8.875);
  assert.equal(
    usQuote.grandTotalMinor,
    usQuote.productSubtotalMinor +
      usQuote.selectedShippingMinor +
      usQuote.taxAmountMinor
  );

  // UK (London SW1A 1AA): GBP VAT-inclusive (20% embedded, NOT added on top of total)
  const ukQuote = calculateBaleDeliveryQuote({
    countryCode: "GB",
    postalCode: "SW1A 1AA",
    speed: "standard",
    items,
  });
  assert.equal(ukQuote.currency, "GBP");
  assert.equal(ukQuote.pricesIncludeTax, true);
  assert.equal(ukQuote.taxRatePercent, 20);
  assert.equal(
    ukQuote.grandTotalMinor,
    ukQuote.productSubtotalMinor + ukQuote.selectedShippingMinor
  );
  assert.ok(ukQuote.taxAmountMinor > 0);

  // France (Paris 75003): EUR VAT-inclusive (20% French VAT embedded)
  const frQuote = calculateBaleDeliveryQuote({
    countryCode: "FR",
    postalCode: "75003",
    speed: "express",
    items,
  });
  assert.equal(frQuote.currency, "EUR");
  assert.equal(frQuote.pricesIncludeTax, true);
  assert.equal(frQuote.taxRatePercent, 20);
  assert.equal(
    frQuote.grandTotalMinor,
    frQuote.productSubtotalMinor + frQuote.selectedShippingMinor
  );
});

test("guards Oceanpayment sandbox vs production endpoint mismatches and resolves currency terminals", () => {
  const mismatch = resolveOceanpaymentEndpoint({
    OCEANPAYMENT_ENV: "sandbox",
    OCEANPAYMENT_API_URL: "https://secure.oceanpayment.com/gateway/service/pay",
  });
  assert.equal(mismatch.ok, false);

  const validSandbox = resolveOceanpaymentEndpoint({
    OCEANPAYMENT_ENV: "sandbox",
  });
  assert.equal(validSandbox.ok, true);
  if (validSandbox.ok) {
    assert.equal(
      validSandbox.apiUrl,
      "https://test-secure.oceanpayment.com/gateway/service/test"
    );
  }

  assert.equal(
    resolveOceanpaymentTerminal("EUR", {
      OCEANPAYMENT_TERMINAL: "1001",
      OCEANPAYMENT_TERMINAL_EUR: "1002",
    }),
    "1002"
  );

  const reqSign = computeOceanpaymentRequestSign({
    account: "123456",
    terminal: "12345601",
    backUrl: "https://realismthriftglobal.com/checkout?returned=1&order=ORD-1",
    orderNumber: "ORD-1",
    orderCurrency: "EUR",
    orderAmount: "290.00",
    billingFirstName: "Camille",
    billingLastName: "Laurent",
    billingEmail: "camille@example.invalid",
    secureCode: "secret",
  });
  assert.equal(reqSign.length, 64);

  const whSign = computeOceanpaymentWebhookSign({
    account: "123456",
    terminal: "12345601",
    orderNumber: "ORD-1",
    orderCurrency: "EUR",
    orderAmount: "290.00",
    orderNotes: "",
    cardNumber: "411111******1111",
    paymentId: "PAY-1",
    paymentAuthType: "0",
    paymentStatus: "1",
    paymentDetails: "Approved",
    paymentRisk: "0",
    secureCode: "secret",
  });
  assert.equal(constantTimeEqualHex(whSign, whSign.toLowerCase()), true);
});

test("blocks shipping transition unless order is in InspectionApproved state", async () => {
  const blocked = await baleInspectionOrderProcess.onTransitionStart?.(
    "AwaitingBuyerApproval",
    "Shipped",
    {
      ctx: {},
      order: { id: "1", lines: [] },
    }
  );
  assert.equal(typeof blocked, "string");
  assert.match(String(blocked), /inspection video/i);
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  defaultOrderProcess,
  mergeTransitionDefinitions,
  validateTransitionDefinition,
} from "@vendure/core";
import { buildSchema, parse, validate } from "graphql";
import {
  calculateBaleDeliveryQuote,
  resolvePostalCode,
  SUPPORTED_MARKETS,
} from "../dist/plugins/zip-freight-tax/rates-and-rules.js";
import { zipFreightTaxShopSchemaSdl } from "../dist/plugins/zip-freight-tax/zip-freight-tax.plugin.js";
import {
  computeOceanpaymentRequestSign,
  computeOceanpaymentWebhookSign,
  constantTimeEqualHex,
  resolveOceanpaymentEndpoint,
  resolveOceanpaymentTerminal,
} from "../dist/plugins/oceanpayment/oceanpayment.crypto.js";
import { oceanpaymentHandler } from "../dist/plugins/oceanpayment/oceanpayment.handler.js";
import {
  baleInspectionFulfillmentProcess,
  baleInspectionOrderProcess,
} from "../dist/plugins/bale-inspection/bale-inspection.process.js";
import { evaluateLineApprovalCoverage } from "../dist/plugins/bale-inspection/bale-inspection.service.js";
import { assertProductionConfig } from "../dist/vendure-config.js";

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

test("preserves US ZIP leading zeros, ZIP+4, boundary exceptions, and remote AK/HI/PR", () => {
  const boston = resolvePostalCode("US", "02108-1234");
  assert.equal(boston.valid, true);
  assert.equal(boston.normalizedPostalCode, "02108-1234");
  assert.equal(boston.stateCode, "MA");
  assert.equal(boston.isRemote, false);

  // Boundary exceptions verified against USPS ZIP assignments
  assert.equal(resolvePostalCode("US", "20190").stateCode, "VA");
  assert.equal(resolvePostalCode("US", "73301").stateCode, "TX");
  assert.equal(resolvePostalCode("US", "06390").stateCode, "NY");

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

test("calculates US pre-tax (explicit nexus) vs UK/EU unified VAT-inclusive quotes without double-charging", () => {
  const items = [{ weightKg: 18, baseProductPriceUsdCents: 21000, quantity: 1 }];

  // US with empty nexus list: collects $0 sales tax (matches Vendure 0% US seed)
  const usNoNexus = calculateBaleDeliveryQuote({
    countryCode: "US",
    postalCode: "11249",
    speed: "standard",
    items,
    usNexusStates: [],
  });
  assert.equal(usNoNexus.currency, "USD");
  assert.equal(usNoNexus.pricesIncludeTax, false);
  assert.equal(usNoNexus.taxRatePercent, 0);
  assert.equal(usNoNexus.taxAmountMinor, 0);

  // US with explicit NY nexus: collects 8.875% NY sales tax
  const usNyNexus = calculateBaleDeliveryQuote({
    countryCode: "US",
    postalCode: "11249",
    speed: "standard",
    items,
    usNexusStates: ["NY"],
  });
  assert.equal(usNyNexus.taxRatePercent, 8.875);
  assert.equal(
    usNyNexus.grandTotalMinor,
    usNyNexus.productSubtotalMinor +
      usNyNexus.selectedShippingMinor +
      usNyNexus.taxAmountMinor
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

  // France (Paris 75003, 20% VAT) & Germany (Berlin 10115, 19% VAT):
  // Unified EU EUR retail product price (€235) and total (€422) match Vendure EU channel,
  // while embedded VAT reflects each destination member state's rate.
  const frQuote = calculateBaleDeliveryQuote({
    countryCode: "FR",
    postalCode: "75003",
    speed: "express",
    items,
  });
  const deQuote = calculateBaleDeliveryQuote({
    countryCode: "DE",
    postalCode: "10115",
    speed: "express",
    items,
  });
  assert.equal(frQuote.currency, "EUR");
  assert.equal(deQuote.currency, "EUR");
  assert.equal(frQuote.pricesIncludeTax, true);
  assert.equal(deQuote.pricesIncludeTax, true);
  assert.equal(frQuote.productSubtotalMinor, 23500);
  assert.equal(deQuote.productSubtotalMinor, 23500);
  assert.equal(frQuote.grandTotalMinor, 42200);
  assert.equal(deQuote.grandTotalMinor, 42200);
  assert.equal(frQuote.taxRatePercent, 20);
  assert.equal(deQuote.taxRatePercent, 19);
  assert.notEqual(frQuote.taxAmountMinor, deQuote.taxAmountMinor);
});

test("validates merged Vendure order state machine, ArrangingPayment ZIP guard, and FulfillmentProcess guard", async () => {
  const merged = mergeTransitionDefinitions(
    defaultOrderProcess.transitions,
    baleInspectionOrderProcess.transitions
  );
  const validation = validateTransitionDefinition(merged, "Created");
  assert.equal(
    validation.valid,
    true,
    `Invalid order state machine: ${validation.error ?? "unknown error"}`
  );

  // PaymentSettled must route through AwaitingInspection and NOT directly to Shipped
  assert.ok(merged.PaymentSettled.to.includes("AwaitingInspection"));
  assert.ok(!merged.PaymentSettled.to.includes("Shipped"));
  assert.ok(merged.InspectionApproved.to.includes("Shipped"));

  // Guard blocks ArrangingPayment when ZIP/postal code is missing or invalid
  const missingZip = await baleInspectionOrderProcess.onTransitionStart?.(
    "AddingItems",
    "ArrangingPayment",
    {
      ctx: {},
      order: {
        id: "1",
        shippingAddress: { countryCode: "US", postalCode: "" },
        shippingLines: [{ id: "1" }],
        lines: [],
      },
    }
  );
  assert.equal(typeof missingZip, "string");
  assert.match(String(missingZip), /ZIP \/ postal code/i);

  const validZip = await baleInspectionOrderProcess.onTransitionStart?.(
    "AddingItems",
    "ArrangingPayment",
    {
      ctx: {},
      order: {
        id: "1",
        shippingAddress: { countryCode: "US", postalCode: "99501" },
        shippingLines: [{ id: "1" }],
        lines: [],
      },
    }
  );
  assert.equal(validZip, undefined);

  // Guard blocks direct shipment from unapproved states on Order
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

  // Guard allows PartiallyShipped -> Shipped once inspection approved
  const allowedPartial = await baleInspectionOrderProcess.onTransitionStart?.(
    "PartiallyShipped",
    "Shipped",
    {
      ctx: {},
      order: { id: "1", lines: [] },
    }
  );
  assert.equal(allowedPartial, undefined);

  // FulfillmentProcess blocks Shipped & Delivered transitions on unapproved orders
  const blockedFulfillment = await baleInspectionFulfillmentProcess.onTransitionStart?.(
    "Pending",
    "Shipped",
    {
      ctx: {},
      fulfillment: { id: "10" },
      orders: [{ id: "1", code: "ORD-UNAPPROVED", state: "PaymentSettled", lines: [] }],
    }
  );
  assert.equal(typeof blockedFulfillment, "string");
  assert.match(String(blockedFulfillment), /Blocked fulfillment transition/i);
});

test("validates storefront QUOTE_BALE_DELIVERY_QUERY against ZipFreightTaxPlugin GraphQL schema", () => {
  const storefrontClientSrc = readFileSync(
    path.resolve(process.cwd(), "../src/lib/vendure/client.ts"),
    "utf8"
  );
  const match = /QUOTE_BALE_DELIVERY_QUERY\s*=\s*\/\* GraphQL \*\/\s*`([\s\S]*?)`/.exec(
    storefrontClientSrc
  );
  assert.ok(match, "Could not locate QUOTE_BALE_DELIVERY_QUERY in client.ts");

  const fullSdl = `type Query { _empty: String }\n${zipFreightTaxShopSchemaSdl}`;
  const schema = buildSchema(fullSdl);
  const errors = validate(schema, parse(match[1]));
  assert.deepEqual(
    errors.map((e) => e.message),
    [],
    "Storefront GraphQL query drifted from ZipFreightTaxPlugin schema"
  );
});

test("enforces full multi-bale quantity coverage per order line before allowing shipment", () => {
  const required = [{ lineId: "line-1", quantity: 3 }];

  // Only 1 of 3 bales covered -> blocked
  const partial = evaluateLineApprovalCoverage(required, [
    {
      orderLineId: "line-1",
      videoVersion: 1,
      status: "approved",
      coveredQuantity: 1,
    },
  ]);
  assert.equal(partial.allowed, false);
  assert.deepEqual(partial.pendingLineIds, ["line-1"]);

  // Superseded v1 approved, v2 awaiting approval -> blocked
  const superseded = evaluateLineApprovalCoverage(required, [
    {
      orderLineId: "line-1",
      videoVersion: 1,
      status: "superseded",
      coveredQuantity: 3,
    },
    {
      orderLineId: "line-1",
      videoVersion: 2,
      status: "awaiting_approval",
      coveredQuantity: 3,
    },
  ]);
  assert.equal(superseded.allowed, false);

  // Latest v2 approved covering all 3 bales -> allowed
  const complete = evaluateLineApprovalCoverage(required, [
    {
      orderLineId: "line-1",
      videoVersion: 1,
      status: "superseded",
      coveredQuantity: 3,
    },
    {
      orderLineId: "line-1",
      videoVersion: 2,
      status: "approved",
      coveredQuantity: 3,
    },
  ]);
  assert.equal(complete.allowed, true);
  assert.deepEqual(complete.pendingLineIds, []);
});

test("guards Oceanpayment sandbox/prod mismatch, default-off isolation, and unverified settlement", async () => {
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

  // Default disabled unless OCEANPAYMENT_ENABLED=true
  delete process.env.OCEANPAYMENT_ENABLED;
  const disabledCreate = await oceanpaymentHandler.createPayment(
    {},
    { code: "ORD-1", currencyCode: "USD" },
    21000,
    [{ name: "methods", value: "Credit Card" }],
    {}
  );
  assert.equal(disabledCreate.state, "Declined");

  // Cannot settle without webhookVerified: true metadata
  const unverifiedSettle = await oceanpaymentHandler.settlePayment(
    {},
    { code: "ORD-1" },
    { transactionId: "OP-ORD-1", metadata: { webhookVerified: false } },
    []
  );
  assert.equal(unverifiedSettle.success, false);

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

test("refuses production startup when required secrets are missing or placeholders", () => {
  assert.throws(
    () =>
      assertProductionConfig({
        NODE_ENV: "production",
        DATABASE_URL: "postgres://user:pass@host:5432/db",
        SUPERADMIN_USERNAME: "superadmin",
        SUPERADMIN_PASSWORD: "superadmin",
        COOKIE_SECRET: "dev-only-change-in-railway",
      }),
    /Refusing to start Vendure in production/
  );

  assert.doesNotThrow(() =>
    assertProductionConfig({
      NODE_ENV: "production",
      DATABASE_URL: "postgres://user:pass@host:5432/db",
      SUPERADMIN_USERNAME: "ops-admin",
      SUPERADMIN_PASSWORD: "Strong-Prod-Password-2026!",
      COOKIE_SECRET: "a".repeat(64),
    })
  );
});

test("staging accepts unique sample SKUs and rejects invalid or ambiguous bags", async () => {
  const { parseBag } = await import("../dist/preview-market.js");
  const item = { sku: "RTG-HD-18A", quantity: 1 };
  const us = (items) => parseBag(items, "US", "90210", "standard");
  assert.deepEqual(us([]).items, []);
  assert.throws(() => us([item, item]));
  assert.throws(() => us([{ ...item, sku: "OTHER" }]));
  for (const quantity of [-1, 0, 0.5, "1", 100])
    assert.throws(() => us([{ ...item, quantity }]));
  assert.throws(() => parseBag([item], "GB", "90210", "standard"));
  assert.throws(() => parseBag([item], "US", "90210", "overnight"));
  assert.throws(() => parseBag([item], "ZZ", "90210", "standard"));
});

test("staging quote uses live channel prices and rounds VAT per Vendure line", async () => {
  const { parseBag, marketQuote } = await import("../dist/preview-market.js");
  const items = [{ sku: "RTG-HD-18A", quantity: 2 }, { sku: "RTG-HD-25Z", quantity: 1 }];
  const quote = marketQuote(parseBag(items, "DE", "10115", "standard"), [
    { quantity: 2, weightKg: 18, unitPrice: 25600 },
    { quantity: 1, weightKg: 25, unitPrice: 38000 },
  ]);
  assert.equal(quote.currency, "EUR");
  assert.equal(quote.productSubtotalMinor, 89200);
  assert.equal(quote.selectedShippingMinor, 24700);
  assert.equal(quote.taxAmountMinor, 18186);
  assert.equal(quote.grandTotalMinor, 113900);
});

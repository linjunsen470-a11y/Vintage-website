// Run against a local, bundled Wrangler dry-run. No cloud bindings or network egress.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { Miniflare, convertV4MiniflareOptions } = createRequire(require.resolve('wrangler'))('miniflare');
const worker = new Miniflare(convertV4MiniflareOptions({
  modules: true, modulesRoot: dirname(resolve(process.argv[2])), scriptPath: resolve(process.argv[2]), compatibilityDate: '2026-12-01',
  compatibilityFlags: ['nodejs_compat'], outboundService: () => new Response(null, {status: 403}),
  d1Databases: ['DB'], r2Buckets: ['MEDIA'],
  bindings: { ALLOW_LOCAL_DEV_BYPASS: 'true', ALLOW_MOCK_PAYMENTS: 'true', PAYMENT_PROVIDER: 'mock' },
}));
async function request(path, status, body, method = body ? 'POST' : 'GET', extraHeaders = {}) {
  const response = await worker.dispatchFetch('http://localhost/api/' + path, {
    method, headers: {'content-type': 'application/json', ...extraHeaders}, body: JSON.stringify(body),
  });
  const result = await response.text();
  assert.equal(response.status, status, path + ' ' + result.slice(0, 240));
  return JSON.parse(result);
}
try {
  const db = await worker.getD1Database('DB');
  const media = await worker.getR2Bucket('MEDIA');
  for (const file of ['0000_initial', 'seed']) {
    const sql = readFileSync('drizzle/' + file + '.sql', 'utf8').replace(/^--.*$/gm, '');
    for (const statement of sql.split(/;\s*\n/).filter(s => s.trim())) {
      await db.prepare(statement.trim()).run();
    }
  }
  const catalog = await request('products', 200);
  assert.equal(catalog.count, 12);
  const {slug, stockCount} = catalog.items[0];
  const edit = (fields, status = 200, headers = {}) => request('admin/products', status, {slug,...fields}, 'PATCH', headers);
  await edit({stockCount: 1, expectedStockCount: stockCount}, 403, { origin: 'https://evil.example' });
  await edit({stockCount: 1, expectedStockCount: stockCount}, 403, { 'sec-fetch-site': 'cross-site' });
  await edit({stockCount: 1, expectedStockCount: stockCount});
  const buyer = { productSlug: slug, buyerName: 'Test Buyer', buyerEmail: 'buyer@example.invalid',
    buyerWhatsapp: '+12025550123', shippingAddress: 'Test address', shippingMethod: 'air_ddp', destinationRegion: 'US', destinationCountry: 'US' };
  for (const destinationCountry of [undefined, 'ZZ', 'FR', 123]) {
    await request('checkout', 400, {...buyer, destinationCountry});
  }
  const {orderId, approvalToken} = await request('checkout', 201, buyer);
  assert.equal((await edit({airDdpUsd: 505})).item.stockCount, 0);
  await edit({stockCount: 2, expectedStockCount: 1}, 409);
  await request('checkout', 409, buyer);
  const order = (fields, status = 200) => request('admin/orders', status, {orderId,...fields}, 'PATCH');
  await order({action: 'mark_paid'});
  const attach = async (name, pieces) => {
    const key = 'inspections/' + orderId + '/' + name + '.mp4';
    await media.put(key, 'local fixture ' + name);
    return (await order({action:'attach_video', r2ObjectKey:key, pieceCountVerified:pieces})).order.approval.token;
  };
  const a = await attach('A', 30);
  assert.equal(a, approvalToken);
  const b = await attach('B', 25);
  assert.notEqual(a,b);
  await request('approvals/'+a, 409, {confirmed:true});
  await request('media/inspection/'+a, 409);
  const c = (await order({action:'attach_video', pieceCountVerified:24})).order.approval.token;
  assert.notEqual(b,c);
  await request('approvals/'+b, 409, {confirmed:true});
  await request('approvals/'+c, 400, {confirmed:false});
  assert.equal((await request('approvals/'+c, 200, {confirmed:true})).orderStatus,'approved_to_ship');
  await order({action:'attach_video',pieceCountVerified:19},409);
  await edit({stockCount:1, expectedStockCount:0});
  const pending = await request('checkout', 201, {
    ...buyer, destinationCountry: 'FR', destinationRegion: 'EU', shippingAddress: 'Paris, France',
  });
  assert.equal(pending.amountUsd, 505 + 12);
  await db.prepare("UPDATE orders SET created_at='2000-01-01' WHERE id=?").bind(pending.orderId).run();
  for(let i=0;i<2;i++) assert.equal((await request('products',200)).items.find(p=>p.slug===slug).stockCount,1);
  // Verify 4-destination checkout summary == submitted order amount & USD currency consistency
  await edit({ stockCount: 10, expectedStockCount: 1 });
  const freshProduct = (await request('products', 200)).items.find((p) => p.slug === slug);
  const regionAdj = { US: 0, EU: 12, UK: 15 };
  for (const [country, region, zip, city] of [
    ['US', 'US', '02108', 'Boston, MA'],
    ['US', 'US', '99501', 'Anchorage, AK'],
    ['GB', 'UK', 'E1 6RU', 'London'],
    ['FR', 'EU', '75003', 'Paris'],
  ]) {
    const expectedTotalUsd = freshProduct.airDdpUsd + regionAdj[region];
    const placed = await request('checkout', 201, {
      ...buyer,
      destinationCountry: country,
      destinationRegion: region,
      expectedTotalUsd,
      shippingAddress: `100 Main St, ${city} ${zip}`,
    });
    assert.equal(placed.amountUsd, expectedTotalUsd);
  }
  const inquiry = await request('bulk-inquiries',201,{contactName:'Test Buyer', email:buyer.buyerEmail,
    whatsapp:buyer.buyerWhatsapp, businessName:'Fixture',destinationCountry:'US',targetWeightKg:550,priorTrialOrderNumber:'unverified'});
  assert.equal(inquiry.estimatedCreditUsd,0);
  const usQuote = await request('quote', 200, { countryCode: 'US', postalCode: '02108', speed: 'standard', items: [{ slug, quantity: 1 }] });
  assert.equal(usQuote.quote.currency, 'USD');
  assert.equal(usQuote.quote.pricesIncludeTax, false);
  assert.equal(usQuote.quote.postal.normalizedPostalCode, '02108');
  assert.equal(usQuote.quote.postal.stateCode, 'MA');
  assert.equal(usQuote.quote.taxAmountMinor, 0);
  const vaQuote = await request('quote', 200, { countryCode: 'US', postalCode: '20190', speed: 'standard', items: [{ slug, quantity: 1 }] });
  assert.equal(vaQuote.quote.postal.stateCode, 'VA');
  const txQuote = await request('quote', 200, { countryCode: 'US', postalCode: '73301', speed: 'standard', items: [{ slug, quantity: 1 }] });
  assert.equal(txQuote.quote.postal.stateCode, 'TX');
  const nyIslandQuote = await request('quote', 200, { countryCode: 'US', postalCode: '06390', speed: 'standard', items: [{ slug, quantity: 1 }] });
  assert.equal(nyIslandQuote.quote.postal.stateCode, 'NY');
  const ukQuote = await request('quote', 200, { countryCode: 'GB', postalCode: 'e16ru', speed: 'standard', items: [{ slug, quantity: 1 }] });
  assert.equal(ukQuote.quote.currency, 'GBP');
  assert.equal(ukQuote.quote.pricesIncludeTax, true);
  assert.equal(ukQuote.quote.postal.normalizedPostalCode, 'E1 6RU');
  const euQuote = await request('quote', 200, { countryCode: 'FR', postalCode: '75003', speed: 'express', items: [{ slug, quantity: 1 }] });
  assert.equal(euQuote.quote.currency, 'EUR');
  assert.equal(euQuote.quote.pricesIncludeTax, true);
  console.log('PASS inventory, stale edits, evidence revisions, sign-off, expiry, 4-market-checkout, credit, zip-quote');
} finally {
  await worker.dispose();
}
// Verify COMMERCE_BACKEND=vendure with missing VENDURE_SHOP_API_URL fails closed (HTTP 503) in prod mode
const misconfiguredWorker = new Miniflare(convertV4MiniflareOptions({
  modules: true, modulesRoot: dirname(resolve(process.argv[2])), scriptPath: resolve(process.argv[2]), compatibilityDate: '2026-12-01',
  compatibilityFlags: ['nodejs_compat'], outboundService: () => new Response(null, {status: 403}),
  d1Databases: ['DB'], r2Buckets: ['MEDIA'],
  bindings: { ALLOW_LOCAL_DEV_BYPASS: 'false', COMMERCE_BACKEND: 'vendure' },
}));
try {
  const db2 = await misconfiguredWorker.getD1Database('DB');
  for (const file of ['0000_initial', 'seed']) {
    const sql = readFileSync('drizzle/' + file + '.sql', 'utf8').replace(/^--.*$/gm, '');
    for (const statement of sql.split(/;\s*\n/).filter(s => s.trim())) {
      await db2.prepare(statement.trim()).run();
    }
  }
  const resp = await misconfiguredWorker.dispatchFetch('http://localhost/api/quote', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ countryCode: 'US', postalCode: '02108', speed: 'standard', items: [{ slug: 'heavyweight-90s-hoodies-trial-18kg', quantity: 1 }] }),
  });
  assert.equal(resp.status, 503, 'Expected 503 when COMMERCE_BACKEND=vendure lacks VENDURE_SHOP_API_URL');
  console.log('PASS vendure-missing-url-503');
} finally {
  await misconfiguredWorker.dispose();
}

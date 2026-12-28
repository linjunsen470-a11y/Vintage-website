import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../deploy/demo.mjs";

const origin = "https://preview.realismthriftglobal.com";
const env = { QUOTE_ORIGIN: "https://staging.up.railway.app" };
const post = (headers, path = "/test/api") =>
  worker.fetch(
    new Request(origin + path, {
      method: "POST",
      headers: { origin, "content-type": "application/json", ...headers },
      body: "{}",
    }),
    env,
  );

test("checkout fails closed without Access or same-origin JSON", async () => {
  assert.equal(
    (await worker.fetch(new Request(origin + "/test"), env)).status,
    403,
  );
  assert.equal((await post({ authorization: "Bearer invalid" })).status, 403);
  const headers = { "cf-access-jwt-assertion": "fixture" };
  assert.equal(
    (await post({ ...headers, origin: "https://example.org" })).status,
    403,
  );
  assert.equal(
    (await post({ ...headers, "content-type": "text/plain" })).status,
    403,
  );
  assert.equal((await post(headers, "/api/test")).status, 405);
});

test("only the assertion, session and content type reach the fixed origin", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, env.QUOTE_ORIGIN + "/test");
    assert.equal(init.redirect, "manual");
    assert.deepEqual(Object.fromEntries(init.headers), {
      "cf-access-jwt-assertion": "fixture",
      "x-test-session": "session",
      "content-type": "application/json",
    });
    return new Response("{}", { status: 403 });
  });
  const result = await post({
    "cf-access-jwt-assertion": "fixture",
    "x-test-session": "session",
    authorization: "Bearer invalid",
    cookie: "ignored",
    "vendure-token": "ignored",
  });
  assert.equal(result.status, 403);
  assert.equal(result.headers.get("cache-control"), "no-store");
});

test("inspection desk isolates the admin host, assertion and origin", async (t) => {
  const host = "https://vintage-admin.realismthriftglobal.com";
  const desk = (headers) =>
    worker.fetch(
      new Request(host + "/admin/inspection", {
        method: "POST",
        body: "{}",
        headers: {
          origin: host,
          "content-type": "application/json",
          ...headers,
        },
      }),
      env,
    );
  assert.equal((await desk({})).status, 403);
  const creds = { "cf-access-jwt-assertion": "admin-fixture" };
  assert.equal((await desk({ ...creds, origin })).status, 404);
  assert.equal((await post(creds, "/admin/inspection")).status, 405);
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, env.QUOTE_ORIGIN + "/admin/inspection");
    assert.equal(init.method, "POST");
    assert.equal(init.headers.get("authorization"), null);
    assert.equal(init.headers.get("x-test-session"), null);
    assert.equal(init.headers.get("cf-access-jwt-assertion"), "admin-fixture");
    return new Response("{}");
  });
  const response = await desk({
    ...creds,
    authorization: "Bearer fixture",
    "x-test-session": "buyer",
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("market settings require admin Access and same-origin JSON", async (t) => {
  const admin = "https://vintage-admin.realismthriftglobal.com";
  const request = (headers) =>
    worker.fetch(
      new Request(admin + "/admin/markets", {
        method: "POST",
        headers,
        body: '{"action":"list"}',
      }),
      env,
    );
  const headers = {
    origin: admin,
    "content-type": "application/json",
    "cf-access-jwt-assertion": "admin",
  };
  assert.equal((await request({})).status, 403);
  assert.equal((await request({ ...headers, origin })).status, 404);
  assert.equal(
    (await request({ ...headers, "content-type": "text/plain" })).status,
    404,
  );
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, env.QUOTE_ORIGIN + "/admin/markets");
    assert.deepEqual(Object.fromEntries(init.headers), headers);
    return new Response("{}");
  });
  assert.equal(
    (await request({ ...headers, authorization: "Bearer ignored" })).status,
    200,
  );
});

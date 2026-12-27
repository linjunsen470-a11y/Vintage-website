// Ship alongside Wrangler's bundled worker.js. Bind only isolated sample data.
import app from "./worker.js";

export default {
  async fetch(request, env, ctx) {
    const { hostname, pathname } = new URL(request.url);
    const allowed = /^\/(?:archive|(?:bales|shop)(?:\/[a-z0-9-]+)?|checkout|bulk|guide|api\/products(?:\/[a-z0-9-]+)?|approve\/demo-lot-260408)?\/?$/;
    if (hostname !== "preview.realismthriftglobal.com" || !allowed.test(pathname)) {
      return new Response("Not found", { status: 404 });
    }
    if (!["GET", "HEAD"].includes(request.method)) {
      return new Response("Read-only preview", { status: 405 });
    }
    if (!env.PREVIEW_DB) return new Response("Preview unavailable", { status: 503 });
    const response = await app.fetch(request, {
      DB: env.PREVIEW_DB, ASSETS: env.ASSETS,
      WORKER_SELF_REFERENCE: env.WORKER_SELF_REFERENCE,
      NEXT_PUBLIC_SITE_URL: "https://preview.realismthriftglobal.com",
      ALLOW_LOCAL_DEV_BYPASS: "false", ALLOW_MOCK_PAYMENTS: "false",
    }, ctx);
    const result = new Response(response.body, response);
    result.headers.set("X-Robots-Tag", "noindex, nofollow");
    return result;
  },
};

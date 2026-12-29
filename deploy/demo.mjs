// files is populated at build time by build-demo.mjs.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const p = url.pathname;
    if (url.hostname === "vintage-admin.realismthriftglobal.com") {
      const assertion = request.headers.get("cf-access-jwt-assertion");
      if (
        !assertion ||
        !/^https:\/\/[a-z0-9-]+\.up\.railway\.app$/.test(env.QUOTE_ORIGIN)
      )
        return new Response(null, { status: 403 });
      if (p === "/logout")
        return Response.redirect(url.origin + "/cdn-cgi/access/logout");
      if (p === "/" || p === "/admin")
        return Response.redirect(url.origin + "/admin/");
      const api =
        p === "/admin-api" ||
        ((p === "/admin/inspection" || p === "/admin/markets") &&
          request.method === "POST");
      if (
        api
          ? request.method !== "POST" ||
            request.headers.get("origin") !== url.origin ||
            !request.headers.get("content-type")?.startsWith("application/json")
          : !p.startsWith("/admin/") || request.method !== "GET"
      )
        return new Response(null, { status: 404 });
      const headers = new Headers({ "cf-access-jwt-assertion": assertion });
      if (api) {
        headers.set("content-type", "application/json");
        headers.set("origin", url.origin);
        const channel = request.headers.get("vendure-token");
        if (channel) headers.set("vendure-token", channel);
      }
      const r = await fetch(env.QUOTE_ORIGIN + p + url.search, {
        method: request.method,
        headers,
        body: api ? request.body : undefined,
        redirect: "manual",
      });
      return new Response(r.body, {
        status: r.status,
        headers: {
          "content-type":
            r.headers.get("content-type") || "application/octet-stream",
          "cache-control": "no-store",
          "x-frame-options": "DENY",
          "x-robots-tag": "noindex",
          "referrer-policy": "no-referrer",
        },
      });
    }
    if (url.hostname !== "preview.realismthriftglobal.com")
      return new Response(null, { status: 404 });
    const assertion = request.headers.get("cf-access-jwt-assertion");
    if (/^\/test\/?$/.test(p) && !assertion)
      return new Response(null, { status: 403 });
    if (p === "/test/api") {
      if (
        request.method !== "POST" ||
        request.headers.get("origin") !== url.origin ||
        request.headers.get("content-type") !== "application/json" ||
        !assertion ||
        !/^https:\/\/[a-z0-9-]+\.up\.railway\.app$/.test(env.QUOTE_ORIGIN)
      )
        return new Response(null, { status: 403 });
      const headers = new Headers();
      for (const key of [
        "content-type",
        "cf-access-jwt-assertion",
        "x-test-session",
      ]) {
        const value = request.headers.get(key);
        if (value) headers.set(key, value);
      }
      const response = await fetch(env.QUOTE_ORIGIN + "/test", {
        method: "POST",
        headers,
        body: request.body,
        redirect: "manual",
      });
      return reply(response.body, "application/json", response.status);
    }
    if (!["GET", "HEAD"].includes(request.method))
      return new Response(null, { status: 405 });
    function reply(data, type, status = 200) {
      return new Response(request.method === "HEAD" ? null : data, {
        status,
        headers: {
          "content-type": type,
          "cache-control": "no-store",
          "x-robots-tag": "noindex, nofollow",
          "referrer-policy": "no-referrer",
          "content-security-policy":
            (p === "/test" || p === "/test/"
              ? "img-src 'self' data:; media-src 'self' data:; "
              : "") +
            "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
        },
      });
    }
    if (p === "/api/preview-quote" || p === "/api/preview-catalog") {
      if (
        !/^https:\/\/[a-z0-9-]+\.up\.railway\.app$/.test(env.QUOTE_ORIGIN) ||
        url.search.length > 640
      )
        return reply("{}", "application/json", 503);
      try {
        const q = new URLSearchParams();
        for (const name of ["country", "zip", "speed", "item"])
          for (const value of url.searchParams.getAll(name))
            q.append(name, value);
        const r = await fetch(
          env.QUOTE_ORIGIN +
            (p === "/api/preview-catalog" ? "/catalog" : "/quote?" + q),
          {
            redirect: "manual",
            signal: AbortSignal.timeout(6000),
          },
        );
        if (r.ok)
          return reply(JSON.stringify(await r.json()), "application/json");
      } catch {}
      return reply("{}", "application/json", 503);
    }
    if (/^\/(?:images\/[a-z-]+\.jpg|realism\/[a-z-]+\.webp)$/.test(p))
      return env.ASSETS.fetch(request);
    if (p === "/sample.mp4")
      return reply(
        Uint8Array.from(atob(files[p]), (c) => c.charCodeAt(0)),
        "video/mp4",
      );
    if (p === "/shop.js" || p === "/shop.css")
      return reply(
        files[p],
        p.endsWith("js") ? "application/javascript" : "text/css",
      );
    if (
      !/^\/(?:bales(?:\/[a-z0-9-]+)?|account(?:\/(?:login|register))?|test|cart|checkout|order|bulk|guide|approve\/demo-lot-260408)?\/?$/.test(
        p,
      )
    )
      return new Response(null, { status: 404 });
    return reply(
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${p === "/" ? '<link rel="preload" as="image" href="/images/hoodies-heavyweight-bale.jpg">' : ""}<title>Vintage packs · Realism Thrift</title><link rel="stylesheet" href="/shop.css"><script defer src="/shop.js"></script></head><body><div id="root"></div></body></html>`,
      "text/html;charset=utf-8",
    );
  },
};

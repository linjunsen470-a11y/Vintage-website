import { marketDesk } from "./market-desk";
import type { Markets } from "./preview-settings";
import { desk } from "./inspection-desk";
import type { Inspections } from "./preview-inspection";
import { createHash, timingSafeEqual } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { request, type IncomingMessage, type ServerResponse } from "node:http";
import {
  RequestContextService,
  SessionService,
  TransactionalConnection,
  User,
} from "@vendure/core";

const issuer = process.env.ACCESS_ISSUER;
const audience = process.env.ACCESS_AUD;
const owner = process.env.ACCESS_OWNER;
const keys =
  issuer && /^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer)
    ? createRemoteJWKSet(new URL("/cdn-cgi/access/certs", issuer))
    : undefined;

async function isOwner(
  token: string | undefined,
  audience: string | undefined,
) {
  if (!keys || !issuer || !audience || !owner || !token) return false;
  try {
    const { payload } = await jwtVerify(token, keys, {
      issuer,
      audience,
      algorithms: ["RS256"],
      requiredClaims: ["exp", "email", "sub"],
    });
    return payload.email === owner && payload.type === "app";
  } catch {
    return false;
  }
}

// Separate Access audiences prevent a checkout token from authorizing admin calls.
export async function authorizeTest(req: IncomingMessage) {
  if (req.method !== "POST") return false;
  const assertion = req.headers["cf-access-jwt-assertion"];
  const checkout = process.env.TEST_ACCESS_AUD;
  if (assertion !== undefined)
    return (
      typeof assertion === "string" &&
      checkout !== audience &&
      isOwner(assertion, checkout)
    );

  // Short-lived staging automation only. The Worker never forwards bearer keys.
  const digest = process.env.TEST_SHOP_SHA256;
  const expires = Date.parse(process.env.TEST_SHOP_UNTIL || "");
  const auth = req.headers.authorization;
  if (
    !digest ||
    !/^[a-f0-9]{64}$/.test(digest) ||
    !(Date.now() < expires) ||
    !auth?.startsWith("Bearer ")
  )
    return false;
  return timingSafeEqual(
    Buffer.from(digest, "hex"),
    createHash("sha256").update(auth.slice(7)).digest(),
  );
}

// Only the isolated preview owner is mapped to this staging administrator.
// Never accept a browser-supplied Vendure session or return an internal token.
export function adminProxy(
  db: TransactionalConnection,
  contexts: RequestContextService,
  sessions: SessionService,
  port: number,
  inspection: Inspections,
  settings: Markets,
) {
  async function issue() {
    const user = await db.rawConnection.getRepository(User).findOneOrFail({
      where: { identifier: "preview-internal" },
      relations: ["roles", "roles.channels"],
    });
    const ctx = await contexts.create({ apiType: "admin", user });
    return sessions.createNewAuthenticatedSession(
      ctx,
      user,
      "cloudflare-access",
      undefined,
      "admin",
    );
  }
  let session: ReturnType<typeof issue> | undefined;
  return async (
    req: IncomingMessage,
    res: ServerResponse,
    pathname: string,
  ) => {
    const assertion = req.headers["cf-access-jwt-assertion"];
    const market = pathname === "/admin/markets";
    const inspect = market || pathname === "/admin/inspection";
    const api = pathname === "/admin-api" || (inspect && req.method === "POST");
    if (
      typeof assertion !== "string" ||
      !(await isOwner(assertion, audience))
    ) {
      res.writeHead(403);
      res.end("{}");
      return;
    }
    if (
      api
        ? req.method !== "POST" ||
          req.headers.origin !==
            "https://vintage-admin.realismthriftglobal.com" ||
          !req.headers["content-type"]?.startsWith("application/json")
        : req.method !== "GET"
    ) {
      res.writeHead(405);
      res.end("{}");
      return;
    }
    if (inspect) {
      if (!api) {
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        return res.end(market ? marketDesk : desk);
      }
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 2800000) {
          res.statusCode = 413;
          return res.end("{}");
        }
      }
      try {
        return res.end(
          JSON.stringify(
            market
              ? await settings.run(JSON.parse(raw))
              : await inspection.run(JSON.parse(raw)),
          ),
        );
      } catch {
        res.statusCode = 409;
        return res.end("{}");
      }
    }
    const headers: Record<string, string> = {};
    if (api) {
      if (!session || (await session).expires.getTime() <= Date.now())
        session = issue().catch((e) => {
          session = undefined;
          throw e;
        });
      headers.authorization = "Bearer " + (await session).token;
      headers["content-type"] = "application/json";
      const channel = req.headers["vendure-token"];
      if (typeof channel === "string") headers["vendure-token"] = channel;
    }
    const upstream = request(
      {
        hostname: "127.0.0.1",
        port,
        path: req.url,
        method: req.method,
        headers,
      },
      (reply) => {
        if (api && (reply.statusCode === 401 || reply.statusCode === 403)) {
          session = undefined;
        }
        res.statusCode = reply.statusCode || 502;
        res.setHeader(
          "Content-Type",
          reply.headers["content-type"] || "application/octet-stream",
        );
        reply.pipe(res);
      },
    );
    upstream.on("error", () => {
      if (!res.headersSent) {
        res.statusCode = 502;
        res.end();
      }
    });
    req.pipe(upstream);
  };
}

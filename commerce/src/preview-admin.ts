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

async function isOwner(token: string | undefined) {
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

// Only the isolated preview owner is mapped to this staging administrator.
// Never accept a browser-supplied Vendure session or return an internal token.
export function adminProxy(
  db: TransactionalConnection,
  contexts: RequestContextService,
  sessions: SessionService,
  port: number,
) {
  async function issue() {
    const user = await db.rawConnection
      .getRepository(User)
      .findOneOrFail({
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
    const api = pathname === "/admin-api";
    if (typeof assertion !== "string" || !(await isOwner(assertion))) {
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
        res.statusCode = reply.statusCode || 502;
        res.setHeader(
          "Content-Type",
          reply.headers["content-type"] || "application/octet-stream",
        );
        reply.pipe(res);
      },
    );
    upstream.on("error", () => {
      res.statusCode = 502;
      res.end();
    });
    req.pipe(upstream);
  };
}

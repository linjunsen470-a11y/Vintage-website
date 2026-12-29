import { getCfEnv } from "@/db";

export interface AdminIdentity {
  authenticated: true;
  email: string;
  mode: "cloudflare-access" | "dev-bypass";
}

export type AdminAuthResult =
  | AdminIdentity
  | {
      authenticated: false;
      status: 401 | 403;
      error: string;
    };

interface JwtHeader {
  alg?: string;
  kid?: string;
}

interface JwtPayload {
  aud?: string | string[];
  email?: string;
  exp?: number;
  nbf?: number;
  iss?: string;
  sub?: string;
  type?: string;
}

interface AccessJwk extends JsonWebKey {
  kid?: string;
}

const JWKS_CACHE_TTL_MS = 5 * 60 * 1000;
const jwksCache = new Map<string, { keys: AccessJwk[]; fetchedAt: number }>();

export function clearCloudflareAccessJwksCache(): void {
  jwksCache.clear();
}

async function fetchAccessJwks(
  expectedIssuer: string,
  forceRefresh = false
): Promise<{ keys: AccessJwk[] } | { error: string }> {
  const cached = jwksCache.get(expectedIssuer);
  if (
    !forceRefresh &&
    cached &&
    Date.now() - cached.fetchedAt < JWKS_CACHE_TTL_MS
  ) {
    return { keys: cached.keys };
  }

  const certsResponse = await fetch(`${expectedIssuer}/cdn-cgi/access/certs`, {
    headers: { Accept: "application/json" },
  });
  if (!certsResponse.ok) {
    return {
      error: `Unable to load Cloudflare Access JWKS (HTTP ${certsResponse.status}).`,
    };
  }

  const jwks = (await certsResponse.json()) as { keys?: AccessJwk[] };
  const keys = Array.isArray(jwks.keys) ? jwks.keys : [];
  jwksCache.set(expectedIssuer, { keys, fetchedAt: Date.now() });
  return { keys };
}

function base64UrlToUint8Array(segment: string): Uint8Array {
  const padded = segment
    .replaceAll("-", "+")
    .replaceAll("_", "/")
    .padEnd(Math.ceil(segment.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeBase64UrlJson<T>(segment: string): T | null {
  try {
    const bytes = base64UrlToUint8Array(segment);
    const decoded = new TextDecoder().decode(bytes);
    return JSON.parse(decoded) as T;
  } catch {
    return null;
  }
}

function normalizeTeamDomain(raw: string): string {
  return raw.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
}

function isLocalhostHost(headerSource: Pick<Headers, "get">): boolean {
  const rawHost =
    headerSource.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    headerSource.get("host")?.trim() ||
    "";
  if (!rawHost) return false;
  const hostWithoutPort = rawHost.startsWith("[")
    ? rawHost.slice(0, rawHost.indexOf("]") + 1)
    : rawHost.split(":")[0];
  const normalized = hostWithoutPort.toLowerCase();
  return (
    normalized === "localhost" ||
    normalized === "127.0.0.1" ||
    normalized === "[::1]"
  );
}

export async function verifyCloudflareAccessJwt(
  jwt: string,
  teamDomain: string,
  expectedAud: string
): Promise<
  | { valid: true; email?: string; type?: string }
  | { valid: false; reason: string }
> {
  const cleanDomain = normalizeTeamDomain(teamDomain);
  const trimmedAud = expectedAud.trim();
  if (!cleanDomain || !trimmedAud) {
    return {
      valid: false,
      reason:
        "Cloudflare Access configuration is incomplete (CF_ACCESS_TEAM_DOMAIN and CF_ACCESS_AUD are required).",
    };
  }

  const parts = jwt.split(".");
  if (parts.length !== 3) {
    return { valid: false, reason: "Malformed Cf-Access-Jwt-Assertion token." };
  }

  const [headerSeg, payloadSeg, sigSeg] = parts;
  const header = decodeBase64UrlJson<JwtHeader>(headerSeg);
  const payload = decodeBase64UrlJson<JwtPayload>(payloadSeg);
  if (!header || !payload) {
    return { valid: false, reason: "Unable to parse Cloudflare Access JWT." };
  }

  if (header.alg !== "RS256") {
    return {
      valid: false,
      reason: "Unsupported Cloudflare Access JWT signing algorithm.",
    };
  }

  if (payload.type !== undefined && payload.type !== "app") {
    return {
      valid: false,
      reason: "Unsupported Cloudflare Access JWT token type.",
    };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== "number" || !Number.isFinite(payload.exp)) {
    return {
      valid: false,
      reason: "Cloudflare Access JWT is missing a valid expiration (exp).",
    };
  }
  if (payload.exp <= nowSec) {
    return { valid: false, reason: "Cloudflare Access session has expired." };
  }

  if (
    payload.nbf !== undefined &&
    (typeof payload.nbf !== "number" ||
      !Number.isFinite(payload.nbf) ||
      payload.nbf > nowSec + 60)
  ) {
    return {
      valid: false,
      reason: "Cloudflare Access JWT is not valid yet (nbf).",
    };
  }

  const expectedIssuer = `https://${cleanDomain}`;
  if (
    typeof payload.iss !== "string" ||
    payload.iss.replace(/\/+$/, "") !== expectedIssuer
  ) {
    return { valid: false, reason: "Cloudflare Access issuer (iss) mismatch." };
  }

  const audList = Array.isArray(payload.aud)
    ? payload.aud
    : typeof payload.aud === "string" && payload.aud.trim().length > 0
      ? [payload.aud]
      : [];
  if (!audList.includes(trimmedAud)) {
    return { valid: false, reason: "Cloudflare Access audience (AUD) mismatch." };
  }

  // Verify RS256 signature against cached Cloudflare Zero Trust team JWKS via Web Crypto
  try {
    let jwksResult = await fetchAccessJwks(expectedIssuer, false);
    if ("error" in jwksResult) {
      return { valid: false, reason: jwksResult.error };
    }

    let candidateKeys = jwksResult.keys.filter(
      (k) => !header.kid || k.kid === header.kid
    );

    if (candidateKeys.length === 0 && header.kid) {
      jwksResult = await fetchAccessJwks(expectedIssuer, true);
      if ("error" in jwksResult) {
        return { valid: false, reason: jwksResult.error };
      }
      candidateKeys = jwksResult.keys.filter((k) => k.kid === header.kid);
    }

    if (candidateKeys.length === 0) {
      return {
        valid: false,
        reason: "No matching signing key found in Cloudflare Access JWKS.",
      };
    }

    const signedData = new TextEncoder().encode(`${headerSeg}.${payloadSeg}`);
    const signatureBytes = base64UrlToUint8Array(sigSeg);
    const sigBuffer = new ArrayBuffer(signatureBytes.byteLength);
    new Uint8Array(sigBuffer).set(signatureBytes);

    for (const jwk of candidateKeys) {
      try {
        const cryptoKey = await crypto.subtle.importKey(
          "jwk",
          jwk,
          { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
          false,
          ["verify"]
        );
        const verified = await crypto.subtle.verify(
          "RSASSA-PKCS1-v1_5",
          cryptoKey,
          sigBuffer,
          signedData
        );
        if (verified) {
          return { valid: true, email: payload.email, type: payload.type };
        }
      } catch {
        // Try next JWK
      }
    }

    return {
      valid: false,
      reason: "Cloudflare Access JWT signature verification failed.",
    };
  } catch {
    return {
      valid: false,
      reason: "Failed to contact Cloudflare Access certificate endpoint.",
    };
  }
}

export async function verifyAdminHeaders(
  headerSource: Pick<Headers, "get">
): Promise<AdminAuthResult> {
  const env = await getCfEnv();
  const jwt = headerSource.get("cf-access-jwt-assertion")?.trim();
  const emailHeader = headerSource
    .get("cf-access-authenticated-user-email")
    ?.trim();

  const teamDomain = env.CF_ACCESS_TEAM_DOMAIN;
  const aud = env.CF_ACCESS_AUD;

  // Fail closed if only one of CF_ACCESS_TEAM_DOMAIN / CF_ACCESS_AUD is configured
  if (Boolean(teamDomain) !== Boolean(aud)) {
    return {
      authenticated: false,
      status: 403,
      error:
        "Cloudflare Access configuration is incomplete. Both CF_ACCESS_TEAM_DOMAIN and CF_ACCESS_AUD must be set.",
    };
  }

  // Neither Access variable is set: allow bypass ONLY in explicit local development
  if (!teamDomain || !aud) {
    const explicitLocalBypass =
      env.ALLOW_LOCAL_DEV_BYPASS === "true" &&
      (process.env.NODE_ENV === "development" || isLocalhostHost(headerSource));

    if (explicitLocalBypass) {
      return {
        authenticated: true,
        email: emailHeader || "local-dev@realismthriftglobal.com",
        mode: "dev-bypass",
      };
    }

    return {
      authenticated: false,
      status: 403,
      error:
        "Cloudflare Access is not configured. Set CF_ACCESS_TEAM_DOMAIN and CF_ACCESS_AUD (or ALLOW_LOCAL_DEV_BYPASS=true for local development).",
    };
  }

  if (!jwt) {
    return {
      authenticated: false,
      status: 401,
      error:
        "Cloudflare Access authentication required. Missing Cf-Access-Jwt-Assertion header.",
    };
  }

  const verification = await verifyCloudflareAccessJwt(jwt, teamDomain, aud);

  if (!verification.valid) {
    return {
      authenticated: false,
      status: 403,
      error: verification.reason,
    };
  }

  const allowedEmails = (env.CF_ACCESS_ALLOWED_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (allowedEmails.length > 0) {
    const normalizedEmail = verification.email?.trim().toLowerCase() ?? "";
    if (
      verification.type !== "app" ||
      !normalizedEmail ||
      !allowedEmails.includes(normalizedEmail)
    ) {
      return {
        authenticated: false,
        status: 403,
        error: "Cloudflare Access identity is not authorized for admin access.",
      };
    }
  }

  return {
    authenticated: true,
    email:
      verification.email ||
      emailHeader ||
      "authenticated-operator@realismthriftglobal.com",
    mode: "cloudflare-access",
  };
}

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function getAllowedAdminOrigins(request: Request, siteUrl: string): Set<string> {
  const origins = new Set<string>([new URL(request.url).origin]);
  try {
    origins.add(new URL(siteUrl).origin);
  } catch {
    // Ignore malformed NEXT_PUBLIC_SITE_URL
  }
  return origins;
}

function forbiddenResponse(error: string): Response {
  return new Response(JSON.stringify({ error }), {
    status: 403,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "private, no-store",
    },
  });
}

export async function requireAdminAccess(
  request: Request
): Promise<
  { ok: true; identity: AdminIdentity } | { ok: false; response: Response }
> {
  const result = await verifyAdminHeaders(request.headers);
  if (!result.authenticated) {
    return {
      ok: false,
      response: new Response(JSON.stringify({ error: result.error }), {
        status: result.status,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "private, no-store",
        },
      }),
    };
  }

  if (MUTATING_METHODS.has(request.method.toUpperCase())) {
    const fetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
    if (fetchSite === "cross-site") {
      return {
        ok: false,
        response: forbiddenResponse("Cross-site admin request blocked."),
      };
    }

    const env = await getCfEnv();
    const allowedOrigins = getAllowedAdminOrigins(
      request,
      env.NEXT_PUBLIC_SITE_URL
    );
    const originHeader = request.headers.get("origin")?.trim();
    if (originHeader) {
      if (!allowedOrigins.has(originHeader)) {
        return {
          ok: false,
          response: forbiddenResponse("Invalid admin request origin."),
        };
      }
    } else if (
      result.mode === "cloudflare-access" &&
      request.headers.get("cookie")
    ) {
      const refererHeader = request.headers.get("referer")?.trim();
      let refererOrigin = "";
      if (refererHeader) {
        try {
          refererOrigin = new URL(refererHeader).origin;
        } catch {
          refererOrigin = "";
        }
      }
      if (!refererOrigin || !allowedOrigins.has(refererOrigin)) {
        return {
          ok: false,
          response: forbiddenResponse(
            "Same-origin header is required for cookie-authenticated admin mutations."
          ),
        };
      }
    }
  }

  return { ok: true, identity: result };
}

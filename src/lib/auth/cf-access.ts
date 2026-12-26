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
  iss?: string;
  sub?: string;
}

interface AccessJwk extends JsonWebKey {
  kid?: string;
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

async function verifyCloudflareAccessJwt(
  jwt: string,
  teamDomain: string,
  expectedAud?: string
): Promise<{ valid: true; email?: string } | { valid: false; reason: string }> {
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

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp === "number" && payload.exp < nowSec) {
    return { valid: false, reason: "Cloudflare Access session has expired." };
  }

  const cleanDomain = normalizeTeamDomain(teamDomain);
  const expectedIssuer = `https://${cleanDomain}`;
  if (payload.iss && payload.iss.replace(/\/+$/, "") !== expectedIssuer) {
    return { valid: false, reason: "Cloudflare Access issuer mismatch." };
  }

  if (expectedAud) {
    const audList = Array.isArray(payload.aud)
      ? payload.aud
      : payload.aud
        ? [payload.aud]
        : [];
    if (!audList.includes(expectedAud)) {
      return { valid: false, reason: "Cloudflare Access audience (AUD) mismatch." };
    }
  }

  // Verify RS256 signature against Cloudflare Zero Trust team JWKS via Web Crypto
  try {
    const certsResponse = await fetch(`${expectedIssuer}/cdn-cgi/access/certs`, {
      headers: { Accept: "application/json" },
    });
    if (!certsResponse.ok) {
      return {
        valid: false,
        reason: `Unable to load Cloudflare Access JWKS (HTTP ${certsResponse.status}).`,
      };
    }

    const jwks = (await certsResponse.json()) as { keys?: AccessJwk[] };
    const candidateKeys = (jwks.keys ?? []).filter(
      (k) => !header.kid || k.kid === header.kid
    );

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
          return { valid: true, email: payload.email };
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

  if (!env.CF_ACCESS_TEAM_DOMAIN) {
    // Local development / unprovisioned preview bypass (explicitly badged in /admin)
    return {
      authenticated: true,
      email: emailHeader || "local-dev@realismthriftglobal.com",
      mode: "dev-bypass",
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

  const verification = await verifyCloudflareAccessJwt(
    jwt,
    env.CF_ACCESS_TEAM_DOMAIN,
    env.CF_ACCESS_AUD
  );

  if (!verification.valid) {
    return {
      authenticated: false,
      status: 403,
      error: verification.reason,
    };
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

export async function requireAdminAccess(
  request: Request
): Promise<
  { ok: true; identity: AdminIdentity } | { ok: false; response: Response }
> {
  const result = await verifyAdminHeaders(request.headers);
  if (result.authenticated) {
    return { ok: true, identity: result };
  }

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

import { AwsClient } from "aws4fetch";
import type { AdminUploadUrlResponse } from "@/lib/api-types";
import { getCfEnv } from "@/db";

const ALLOWED_VIDEO_MIME_TYPES = new Set([
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "video/x-m4v",
  "application/octet-stream",
]);

const DEFAULT_EXPIRY_SECONDS = 600; // 10 minutes
const MAX_VIDEO_BYTES = 500 * 1024 * 1024; // 500 MB direct-to-R2 safety ceiling

export function sanitizePathSegment(value: string): string {
  return value
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function isValidInspectionObjectKey(
  orderId: string,
  objectKey: string
): boolean {
  const safeOrderId = sanitizePathSegment(orderId);
  if (!safeOrderId) return false;
  const trimmed = objectKey.trim();
  if (!trimmed || trimmed.includes("..")) return false;
  const prefix = `inspections/${safeOrderId}/`;
  if (!trimmed.startsWith(prefix)) return false;
  const filename = trimmed.slice(prefix.length);
  return filename.length > 0 && !filename.includes("/") && /^[a-zA-Z0-9._-]+$/.test(filename);
}

export function validateVideoUploadParams(params: {
  orderId: string;
  filename: string;
  contentType: string;
  fileSizeBytes?: number;
}): { ok: true; contentType: string; safeOrderId: string; safeName: string } | { ok: false; error: string } {
  const safeOrderId = sanitizePathSegment(params.orderId);
  if (!safeOrderId) {
    return { ok: false, error: "Valid orderId is required." };
  }

  const safeName = sanitizePathSegment(params.filename) || "inspection.mp4";
  const normalizedType = (params.contentType || "video/mp4")
    .split(";")[0]
    .trim()
    .toLowerCase();

  if (!ALLOWED_VIDEO_MIME_TYPES.has(normalizedType)) {
    return {
      ok: false,
      error: `Unsupported video content type "${normalizedType}". Upload MP4, MOV, or WebM.`,
    };
  }

  if (
    typeof params.fileSizeBytes === "number" &&
    (!Number.isFinite(params.fileSizeBytes) ||
      params.fileSizeBytes <= 0 ||
      params.fileSizeBytes > MAX_VIDEO_BYTES)
  ) {
    return {
      ok: false,
      error: "Inspection video must be between 1 byte and 500 MB.",
    };
  }

  return {
    ok: true,
    contentType: normalizedType,
    safeOrderId,
    safeName,
  };
}

/**
 * Generates a short-lived S3-compatible presigned PUT URL using aws4fetch so the
 * browser uploads pre-shipment inspection videos directly to private R2 storage
 * without streaming video binaries through Cloudflare Workers.
 */
export async function createPresignedUploadUrl(params: {
  orderId: string;
  filename: string;
  contentType: string;
  fileSizeBytes?: number;
  expiresInSeconds?: number;
}): Promise<AdminUploadUrlResponse> {
  const validated = validateVideoUploadParams(params);
  if (!validated.ok) {
    throw new Error(validated.error);
  }

  const env = await getCfEnv();
  const expiresInSeconds = Math.min(
    900,
    Math.max(60, Math.floor(params.expiresInSeconds ?? DEFAULT_EXPIRY_SECONDS))
  );
  const objectKey = `inspections/${validated.safeOrderId}/${Date.now()}-${validated.safeName}`;

  if (
    !env.CLOUDFLARE_ACCOUNT_ID ||
    !env.R2_ACCESS_KEY_ID ||
    !env.R2_SECRET_ACCESS_KEY
  ) {
    return {
      uploadUrl: null,
      objectKey,
      expiresInSeconds,
      configured: false,
      message:
        "R2 S3 upload credentials (CLOUDFLARE_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY) are not configured yet. Set them as Workers secrets to enable direct browser-to-R2 uploads.",
    };
  }

  const aws = new AwsClient({
    accessKeyId: env.R2_ACCESS_KEY_ID,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY,
    service: "s3",
    region: "auto",
  });

  const encodedKey = objectKey
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");

  const endpointUrl = new URL(
    `https://${env.CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com/${encodeURIComponent(
      env.R2_BUCKET_NAME
    )}/${encodedKey}`
  );
  endpointUrl.searchParams.set("X-Amz-Expires", String(expiresInSeconds));

  const signedRequest = await aws.sign(
    new Request(endpointUrl.toString(), {
      method: "PUT",
      headers: {
        "Content-Type": validated.contentType,
      },
    }),
    {
      aws: {
        signQuery: true,
      },
    }
  );

  return {
    uploadUrl: signedRequest.url,
    objectKey,
    expiresInSeconds,
    configured: true,
  };
}

interface ParsedRange {
  offset?: number;
  length?: number;
  suffix?: number;
}

function parseByteRangeHeader(rangeHeader: string | null): ParsedRange | null {
  if (!rangeHeader || !rangeHeader.startsWith("bytes=")) {
    return null;
  }

  const firstSpec = rangeHeader.slice("bytes=".length).split(",")[0]?.trim();
  if (!firstSpec) return null;

  const [startStr, endStr] = firstSpec.split("-");
  if (startStr === "" && endStr) {
    const suffix = Number.parseInt(endStr, 10);
    if (!Number.isFinite(suffix) || suffix <= 0) return null;
    return { suffix };
  }

  const start = Number.parseInt(startStr, 10);
  if (!Number.isFinite(start) || start < 0) return null;

  if (!endStr) {
    return { offset: start };
  }

  const end = Number.parseInt(endStr, 10);
  if (!Number.isFinite(end) || end < start) return null;

  return { offset: start, length: end - start + 1 };
}

export interface R2HttpMetadataBinding {
  contentType?: string;
}

export type R2RangeBinding =
  | { offset?: number; length?: number }
  | { suffix?: number };

export interface R2HeadObjectBinding {
  key: string;
  size: number;
  httpEtag?: string;
  httpMetadata?: R2HttpMetadataBinding;
}

export interface R2ObjectBodyBinding {
  body: ReadableStream<Uint8Array>;
  size: number;
  httpEtag?: string;
  httpMetadata?: R2HttpMetadataBinding;
  range?: R2RangeBinding;
}

export interface R2BucketBinding {
  head(key: string): Promise<R2HeadObjectBinding | null>;
  get(
    key: string,
    options?: { range?: R2RangeBinding }
  ): Promise<R2ObjectBodyBinding | null>;
}

/**
 * Verifies that an inspection video object key belongs to the order and actually
 * exists as a non-empty object in private R2 storage.
 */
export async function verifyInspectionVideoInR2(
  bucket: R2BucketBinding | undefined,
  orderId: string,
  objectKey: string
): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (!isValidInspectionObjectKey(orderId, objectKey)) {
    return {
      ok: false,
      reason:
        "Invalid R2 object key. Inspection video keys must be generated for this order under inspections/<orderId>/.",
    };
  }

  if (!bucket) {
    return {
      ok: false,
      reason:
        "R2 MEDIA binding is not attached, so the uploaded inspection video cannot be verified in private storage.",
    };
  }

  const head = await bucket.head(objectKey);
  if (!head || head.size <= 0) {
    return {
      ok: false,
      reason: `Inspection video object "${objectKey}" was not found in private R2 bucket. Upload the file before marking video ready.`,
    };
  }

  return { ok: true };
}

/**
 * Streams a private R2 inspection video object directly from env.MEDIA without
 * buffering in memory, supporting HTTP Range requests for HTML5 video scrubbing.
 */
export async function streamR2Object(
  bucket: R2BucketBinding,
  objectKey: string,
  request: Request
): Promise<Response> {
  const rangeHeader = request.headers.get("range");
  const parsedRange = parseByteRangeHeader(rangeHeader);

  const object = await bucket.get(
    objectKey,
    parsedRange ? { range: parsedRange } : undefined
  );

  if (!object) {
    return new Response(
      JSON.stringify({ error: "Inspection video object not found in R2." }),
      {
        status: 404,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "private, no-store",
        },
      }
    );
  }

  const headers = new Headers();
  const contentType = object.httpMetadata?.contentType || "video/mp4";
  headers.set("Content-Type", contentType);
  headers.set("Accept-Ranges", "bytes");
  headers.set("Cache-Control", "private, no-store");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Content-Disposition", "inline");
  if (object.httpEtag) {
    headers.set("ETag", object.httpEtag);
  }

  if (parsedRange && object.range) {
    const totalSize = object.size;
    let start = 0;
    let length = totalSize;

    if ("suffix" in object.range && typeof object.range.suffix === "number") {
      length = Math.min(object.range.suffix, totalSize);
      start = Math.max(0, totalSize - length);
    } else if ("offset" in object.range) {
      start = object.range.offset ?? 0;
      const requestedLength = object.range.length ?? totalSize - start;
      length = Math.max(0, Math.min(requestedLength, totalSize - start));
    }

    if (start >= totalSize || length <= 0) {
      headers.set("Content-Range", `bytes */${totalSize}`);
      return new Response(null, { status: 416, headers });
    }

    const end = start + length - 1;
    headers.set("Content-Range", `bytes ${start}-${end}/${totalSize}`);
    headers.set("Content-Length", String(length));

    return new Response(object.body, {
      status: 206,
      headers,
    });
  }

  headers.set("Content-Length", String(object.size));
  return new Response(object.body, {
    status: 200,
    headers,
  });
}

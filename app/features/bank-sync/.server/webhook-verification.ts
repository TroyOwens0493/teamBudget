import { createHash, createPublicKey, timingSafeEqual, verify } from "node:crypto";

import type { Plaid } from "plaid";

/** Plaid says to reject webhooks signed more than 5 minutes ago. */
const MAX_WEBHOOK_AGE_SECONDS = 5 * 60;

export type GetVerificationKey = (keyId: string) => Promise<Plaid.JwkPublicKey>;

export interface VerifyWebhookInput {
  /** The raw request body, exactly as Plaid sent it. */
  body: string;
  /** The value of the Plaid-Verification header. */
  signedJwt: string | null;
  getVerificationKey: GetVerificationKey;
  nowMs?: number;
}

function decodeJsonSegment(segment: string): unknown {
  return JSON.parse(Buffer.from(segment, "base64url").toString("utf8"));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function equalHex(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Checks that a webhook really came from Plaid and was not changed.
 *
 * Plaid signs each webhook with a JWT (ES256) in the Plaid-Verification
 * header. The JWT payload has a SHA-256 hash of the body. See
 * https://plaid.com/docs/api/webhooks/webhook-verification/
 */
export async function verifyPlaidWebhook({
  body,
  signedJwt,
  getVerificationKey,
  nowMs = Date.now(),
}: VerifyWebhookInput): Promise<boolean> {
  if (!signedJwt) {
    return false;
  }

  const parts = signedJwt.split(".");
  if (parts.length !== 3) {
    return false;
  }
  const [encodedHeader, encodedPayload, encodedSignature] = parts;

  try {
    const header = decodeJsonSegment(encodedHeader);
    if (
      !isRecord(header) ||
      header.alg !== "ES256" ||
      typeof header.kid !== "string"
    ) {
      return false;
    }

    const key = await getVerificationKey(header.kid);
    if (key.expired_at !== null) {
      return false;
    }

    const publicKey = createPublicKey({
      key: { kty: key.kty, crv: key.crv, x: key.x, y: key.y },
      format: "jwk",
    });
    const signatureIsValid = verify(
      "sha256",
      Buffer.from(`${encodedHeader}.${encodedPayload}`),
      { key: publicKey, dsaEncoding: "ieee-p1363" },
      Buffer.from(encodedSignature, "base64url"),
    );
    if (!signatureIsValid) {
      return false;
    }

    const payload = decodeJsonSegment(encodedPayload);
    if (
      !isRecord(payload) ||
      typeof payload.iat !== "number" ||
      typeof payload.request_body_sha256 !== "string"
    ) {
      return false;
    }

    const ageSeconds = nowMs / 1000 - payload.iat;
    if (ageSeconds > MAX_WEBHOOK_AGE_SECONDS || ageSeconds < -60) {
      return false;
    }

    const bodyHash = createHash("sha256").update(body, "utf8").digest("hex");
    return equalHex(bodyHash, payload.request_body_sha256);
  } catch {
    // Bad base64, bad JSON, an unknown key ID, or a key Node cannot import.
    return false;
  }
}

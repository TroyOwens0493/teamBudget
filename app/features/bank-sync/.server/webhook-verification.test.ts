import { createHash, generateKeyPairSync, sign } from "node:crypto";

import type { Plaid } from "plaid";
import { describe, expect, it } from "vitest";

import { createTestBankSync } from "./testing/fake-plaid";
import { verifyPlaidWebhook } from "./webhook-verification";

const NOW_MS = Date.parse("2026-12-01T12:00:00Z");
const NOW_SECONDS = NOW_MS / 1000;
const KEY_ID = "key_1";

const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const jwk = publicKey.export({ format: "jwk" });

function verificationKey(overrides: Partial<Plaid.JwkPublicKey> = {}): Plaid.JwkPublicKey {
  return {
    alg: "ES256",
    crv: String(jwk.crv),
    kid: KEY_ID,
    kty: String(jwk.kty),
    use: "sig",
    x: String(jwk.x),
    y: String(jwk.y),
    created_at: NOW_SECONDS - 86_400,
    expired_at: null,
    ...overrides,
  };
}

function base64url(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

/** Signs a webhook the way Plaid does. */
function signWebhook(
  body: string,
  options: { iat?: number; alg?: string; bodyHash?: string } = {},
): string {
  const header = base64url({ alg: options.alg ?? "ES256", kid: KEY_ID, typ: "JWT" });
  const payload = base64url({
    iat: options.iat ?? NOW_SECONDS,
    request_body_sha256:
      options.bodyHash ?? createHash("sha256").update(body).digest("hex"),
  });
  const signature = sign("sha256", Buffer.from(`${header}.${payload}`), {
    key: privateKey,
    dsaEncoding: "ieee-p1363",
  }).toString("base64url");
  return `${header}.${payload}.${signature}`;
}

const BODY = JSON.stringify({
  webhook_type: "TRANSACTIONS",
  webhook_code: "SYNC_UPDATES_AVAILABLE",
  item_id: "item_1",
});

function verify(
  body: string,
  signedJwt: string | null,
  key: Plaid.JwkPublicKey = verificationKey(),
) {
  return verifyPlaidWebhook({
    body,
    signedJwt,
    getVerificationKey: async () => key,
    nowMs: NOW_MS,
  });
}

describe("verifyPlaidWebhook", () => {
  it("accepts a correctly signed webhook", async () => {
    await expect(verify(BODY, signWebhook(BODY))).resolves.toBe(true);
  });

  it("rejects a webhook without a signature", async () => {
    await expect(verify(BODY, null)).resolves.toBe(false);
    await expect(verify(BODY, "not-a-jwt")).resolves.toBe(false);
  });

  it("rejects a body that was changed after signing", async () => {
    const tampered = BODY.replace("item_1", "item_2");
    await expect(verify(tampered, signWebhook(BODY))).resolves.toBe(false);
  });

  it("rejects a signature made with a different key", async () => {
    const other = generateKeyPairSync("ec", { namedCurve: "P-256" }).publicKey.export({
      format: "jwk",
    });
    const wrongKey = verificationKey({ x: String(other.x), y: String(other.y) });
    await expect(verify(BODY, signWebhook(BODY), wrongKey)).resolves.toBe(false);
  });

  it("rejects webhooks signed more than five minutes ago", async () => {
    const old = signWebhook(BODY, { iat: NOW_SECONDS - 301 });
    await expect(verify(BODY, old)).resolves.toBe(false);
  });

  it("rejects algorithms other than ES256", async () => {
    await expect(verify(BODY, signWebhook(BODY, { alg: "none" }))).resolves.toBe(false);
  });

  it("rejects an expired verification key", async () => {
    const expired = verificationKey({ expired_at: NOW_SECONDS - 10 });
    await expect(verify(BODY, signWebhook(BODY), expired)).resolves.toBe(false);
  });

  it("rejects the webhook when the key lookup fails", async () => {
    const result = await verifyPlaidWebhook({
      body: BODY,
      signedJwt: signWebhook(BODY),
      getVerificationKey: async () => {
        throw new Error("unknown key");
      },
      nowMs: NOW_MS,
    });
    expect(result).toBe(false);
  });
});

describe("BankSync.verifyWebhook", () => {
  it("fetches the key again after an hour, so an expired key stops working", async () => {
    let nowMs = NOW_MS;
    const { api, bankSync } = createTestBankSync({ now: () => new Date(nowMs) });
    api
      .on("/webhook_verification_key/get", { body: { key: verificationKey(), request_id: "r" } })
      .on("/webhook_verification_key/get", {
        body: { key: verificationKey({ expired_at: NOW_SECONDS }), request_id: "r" },
      });

    await expect(bankSync.verifyWebhook(BODY, signWebhook(BODY))).resolves.toBe(true);

    nowMs = NOW_MS + 61 * 60 * 1000;
    const freshJwt = signWebhook(BODY, { iat: nowMs / 1000 });
    await expect(bankSync.verifyWebhook(BODY, freshJwt)).resolves.toBe(false);
    expect(api.requestsTo("/webhook_verification_key/get")).toHaveLength(2);
  });

  it("remembers unknown key IDs, so fake webhooks cannot flood Plaid", async () => {
    const { api, bankSync } = createTestBankSync({ now: () => new Date(NOW_MS) });
    api.on("/webhook_verification_key/get", {
      status: 400,
      body: {
        error_type: "INVALID_INPUT",
        error_code: "INVALID_WEBHOOK_VERIFICATION_KEY_ID",
        error_message: "invalid key_id provided",
        display_message: null,
      },
    });

    await expect(bankSync.verifyWebhook(BODY, signWebhook(BODY))).resolves.toBe(false);
    await expect(bankSync.verifyWebhook(BODY, signWebhook(BODY))).resolves.toBe(false);

    expect(api.requestsTo("/webhook_verification_key/get")).toHaveLength(1);
  });

  it("gets the key from Plaid once and then reuses it", async () => {
    const { api, bankSync } = createTestBankSync({ now: () => new Date(NOW_MS) });
    api.on("/webhook_verification_key/get", {
      body: { key: verificationKey(), request_id: "r" },
    });

    await expect(bankSync.verifyWebhook(BODY, signWebhook(BODY))).resolves.toBe(true);
    await expect(bankSync.verifyWebhook(BODY, signWebhook(BODY))).resolves.toBe(true);

    expect(api.requestsTo("/webhook_verification_key/get")).toEqual([{ key_id: KEY_ID }]);
  });
});

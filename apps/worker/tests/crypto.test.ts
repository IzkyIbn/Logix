import assert from "node:assert/strict";
import test from "node:test";
import { PBKDF2_ITERATIONS, detectImageMime, hashPassword, signToken, verifyPassword, verifyToken } from "../src/lib/crypto";

test("hashPassword stays within Cloudflare Workers 100,000 PBKDF2 iteration limit", async () => {
  assert.ok(PBKDF2_ITERATIONS <= 100_000);
  const hash = await hashPassword("Rahasia123");
  const [scheme, rawIterations] = hash.split("$");
  assert.equal(scheme, "pbkdf2-sha256");
  assert.equal(Number(rawIterations), 100_000);
  assert.equal(await verifyPassword("Rahasia123", hash), true);
  assert.equal(await verifyPassword("Salah123", hash), false);
});

test("verifyPassword rejects iteration counts above Cloudflare Workers limit without throwing", async () => {
  const overLimitHash = `pbkdf2-sha256$120000$${"ab".repeat(16)}$${"cd".repeat(32)}`;
  assert.equal(await verifyPassword("Rahasia123", overLimitHash), false);
  assert.equal(await verifyPassword("Rahasia123", "pbkdf2-sha256$100000$not-hex$zz"), false);
});

test("verifyToken enforces HS256 JWT header and valid signature", async () => {
  const secret = "test-secret-0123456789abcdef0123456789abcdef";
  const nowSec = Math.floor(Date.now() / 1000);
  const token = await signToken({ sub: "u1", sid: "s1", iat: nowSec, exp: nowSec + 300 }, secret);
  const verified = await verifyToken(token, secret);
  assert.equal(verified?.sub, "u1");

  const [, body, sig] = token.split(".");
  const noneHeader = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
  assert.equal(await verifyToken(`${noneHeader}.${body}.${sig}`, secret), null);
});

test("detectImageMime validates real JPEG, PNG, and WebP magic bytes and rejects disguised text/HTML", () => {
  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const webp = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  const html = new TextEncoder().encode("<html><script>alert(1)</script></html>");
  const svg = new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'></svg>");

  assert.equal(detectImageMime(jpeg), "image/jpeg");
  assert.equal(detectImageMime(png), "image/png");
  assert.equal(detectImageMime(webp), "image/webp");
  assert.equal(detectImageMime(html), null);
  assert.equal(detectImageMime(svg), null);
});

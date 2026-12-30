import assert from "node:assert/strict";
import test from "node:test";
import { PBKDF2_ITERATIONS, hashPassword, verifyPassword } from "../src/lib/crypto";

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

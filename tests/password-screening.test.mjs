import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { screenNewPassword } from "../lib/password-screening.ts";

const password = "Synthetic fixture only – ฿ookedIn";
const hash = createHash("sha1").update(password).digest("hex").toUpperCase();
const suffix = hash.slice(5);
const unrelated = "0".repeat(35);

test("only the hash prefix is sent using a padded, bounded lookup", async () => {
  const result = await screenNewPassword(password, async (url, options) => {
    assert.equal(url, `https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`);
    assert.deepEqual(options.headers, { "Add-Padding": "true" });
    assert.equal(options.body, undefined);
    assert.equal(options.cache, "no-store");
    assert.equal(options.redirect, "error");
    assert.ok(options.signal instanceof AbortSignal);
    return new Response(`${unrelated}:42\r\n${suffix.toLowerCase()}:5\r\n`);
  });
  assert.equal(result, "password_leaked");
});

test("unmatched hashes and zero-count padding do not block new passwords", async () => {
  const range = `${unrelated}:42\n${suffix}:0`;
  assert.equal(await screenNewPassword(password, async () => new Response(range)), null);
});

test("screens fail closed for failed, empty, or malformed lookups", async () => {
  for (const response of [
    new Response(null, { status: 503 }),
    new Response(null, { status: 204 }),
    new Response(""),
    new Response("invalid-range"),
  ]) {
    assert.equal(await screenNewPassword(password, async () => response), "password_check_unavailable");
  }
  assert.equal(await screenNewPassword(password, async () => {
    throw new DOMException("Mock timeout", "TimeoutError");
  }), "password_check_unavailable");
});

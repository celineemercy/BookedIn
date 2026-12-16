import assert from "node:assert/strict";
import test from "node:test";
import { safeRedirectPath } from "../lib/redirect.ts";

test("auth redirects retain local destinations and reject external URL forms", () => {
  assert.equal(safeRedirectPath("/account?tab=bookings"), "/account?tab=bookings");
  for (const value of [null, "", "https://example.com", "//example.com", "/\\example.com", "/\n/example.com"]) {
    assert.equal(safeRedirectPath(value), "/account");
  }
});

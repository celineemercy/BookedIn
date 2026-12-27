import assert from "node:assert/strict";
import test from "node:test";
import { safeRedirectPath } from "../lib/redirect.ts";
import { requirePreviewTarget } from "../scripts/preview-target.mjs";

test("auth redirects preserve same-origin paths and reject ambiguous destinations", () => {
  assert.equal(safeRedirectPath("/account?tab=favorites#shops"), "/account?tab=favorites#shops");
  for (const destination of [null, "", "https://example.invalid", "//example.invalid", "/\\example.invalid", "/\n/example.invalid"]) {
    assert.equal(safeRedirectPath(destination), "/account");
  }
});

test("seed scripts require a matching Preview project and explicit opt-in", () => {
  const ref = "abcdefghijklmnopqrst";
  const preview = `https://${ref}.supabase.co`;
  const env = { BOOKEDIN_PREVIEW_PROJECT_REF: ref, BOOKEDIN_ALLOW_PREVIEW_SEED: "true" };
  assert.doesNotThrow(() => requirePreviewTarget(preview, env));
  assert.throws(() => requirePreviewTarget(preview, {}));
  assert.throws(() => requirePreviewTarget("https://unrelated.supabase.co", env));
  const production = "vsgkpmbbfcgdxdxmbtna";
  assert.throws(() => requirePreviewTarget(`https://${production}.supabase.co`, { ...env, BOOKEDIN_PREVIEW_PROJECT_REF: production }));
});

import assert from "node:assert/strict";
import test from "node:test";
import { emailDeliveryMode } from "../lib/email-delivery.ts";

test("email is disabled by default and production requires launch opt-in", () => {
  assert.equal(emailDeliveryMode({}), null);
  assert.equal(emailDeliveryMode({ BOOKING_EMAIL_MODE: "production" }), null);
});

test("Preview delivery requires a single controlled inbox and rejects production", () => {
  const env = {
    BOOKING_EMAIL_MODE: "preview", BOOKING_EMAIL_TEST_INBOX: "test@example.invalid",
    NEXT_PUBLIC_SUPABASE_URL: "https://preview.supabase.co", VERCEL_ENV: "preview",
  };
  assert.deepEqual(emailDeliveryMode(env), { kind: "preview", inbox: "test@example.invalid" });
  assert.equal(emailDeliveryMode({ ...env, VERCEL_ENV: "production" }), null);
  assert.equal(emailDeliveryMode({ ...env, NEXT_PUBLIC_SUPABASE_URL: "https://vsgkpmbbfcgdxdxmbtna.supabase.co" }), null);
  assert.equal(emailDeliveryMode({ ...env, BOOKING_EMAIL_TEST_INBOX: "test@example.invalid,other@example.invalid" }), null);
});

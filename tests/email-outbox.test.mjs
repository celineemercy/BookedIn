import assert from "node:assert/strict";
import { test } from "node:test";
import { runEmailOutbox } from "../lib/email-outbox.ts";

const row = { id: "email-1", booking_id: "booking-1", recipient_email: "test@example.com",
  event: "customer_pending", attempts: 1, claim_id: "lease-1" };
const now = () => Date.UTC(2026, 11, 25);

test("provider success is counted only after the delivery record is written", async () => {
  const sentIds = [];
  const send = async (item) => { sentIds.push(item.id); };
  const failedWrite = await runEmailOutbox({
    claim: async () => row, send, now, limit: 1,
    persist: async () => { throw new Error("database unavailable"); },
  });
  assert.deepEqual(failedWrite, { sent: 0, claimed: 1, failed: 0, persistenceFailures: 1 });

  const retry = await runEmailOutbox({
    claim: async () => ({ ...row, claim_id: "lease-2" }), send, now, limit: 1,
    persist: async (item, update) => {
      assert.equal(item.claim_id, "lease-2");
      assert.deepEqual(update, { sent_at: "2026-12-25T00:00:00.000Z", last_error: null });
    },
  });
  assert.equal(retry.sent, 1);
  assert.deepEqual(sentIds, [row.id, row.id]);
});

test("provider rejection records a retry without incrementing sent", async () => {
  let recorded;
  const result = await runEmailOutbox({
    claim: async () => row, limit: 1, now,
    send: async () => { throw new Error("Temporary failure"); },
    persist: async (_item, update) => { recorded = update; },
  });
  assert.deepEqual(result, { sent: 0, claimed: 1, failed: 1, persistenceFailures: 0 });
  assert.deepEqual(recorded, { attempts: 2, next_attempt_at: "2026-12-25T00:04:00.000Z", last_error: "Temporary failure" });
});

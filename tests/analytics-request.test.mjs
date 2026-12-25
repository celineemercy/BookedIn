import assert from "node:assert/strict";
import { test } from "node:test";
import { analyticsSourceKey, readAnalyticsEvent } from "../lib/analytics-request.ts";

const session = "11111111-1111-4111-8111-111111111111";
const body = JSON.stringify({ event: "home_viewed", session });

function post(payload, options = {}) {
  return new Request("https://bookedin.example/api/events", { method: "POST", body: payload, ...options });
}

test("analytics reads the current event payload and rejects invalid JSON shapes", async () => {
  assert.deepEqual(await readAnalyticsEvent(post(body)), { ok: true, event: "home_viewed", session });
  for (const invalid of ["null", "[]", "{", JSON.stringify({ event: "home_viewed", session: "invalid" })]) {
    assert.deepEqual(await readAnalyticsEvent(post(invalid)), { ok: false, status: 400 });
  }
});

test("analytics bounds the actual request bytes before parsing JSON", async () => {
  const padded = body.padEnd(300);
  assert.equal((await readAnalyticsEvent(post(padded))).ok, true);
  assert.deepEqual(await readAnalyticsEvent(post(body, { headers: { "content-length": "301" } })),
    { ok: false, status: 413 });
  const encoder = new TextEncoder();
  let canceled = false;
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(padded));
      controller.enqueue(encoder.encode("é"));
    },
    cancel() { canceled = true; },
  });
  const request = post(stream, { duplex: "half", headers: { "content-length": "1" } });
  assert.deepEqual(await readAnalyticsEvent(request), { ok: false, status: 413 });
  assert.equal(canceled, true);
});

test("only the Vercel client header can provide a network rate limit key", () => {
  const headers = new Headers({ "x-forwarded-for": "192.0.2.1", "x-vercel-forwarded-for": "192.0.2.2" });
  const key = analyticsSourceKey(headers, session, true, "test-secret");
  assert.match(key, /^ip:[a-f0-9]{64}$/);
  assert.equal(key, analyticsSourceKey(headers, "22222222-2222-4222-8222-222222222222", true, "test-secret"));
  assert.equal(analyticsSourceKey(headers, session, false, "test-secret"), `session:${session}`);
  headers.delete("x-vercel-forwarded-for");
  assert.equal(analyticsSourceKey(headers, session, true, "test-secret"), `session:${session}`);
});

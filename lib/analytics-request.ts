import { createHmac } from "node:crypto";
import { isIP } from "node:net";

const MAX_BYTES = 300;
const SESSION_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function readAnalyticsEvent(request: Request): Promise<
  { ok: true; event: string; session: string } | { ok: false; status: 400 | 413 }
> {
  if (Number(request.headers.get("content-length")) > MAX_BYTES) return { ok: false, status: 413 };
  if (!request.body) return { ok: false, status: 400 };

  const reader = request.body.getReader();
  const bytes = new Uint8Array(MAX_BYTES);
  let used = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (used + value.length > MAX_BYTES) {
        void reader.cancel().catch(() => {});
        return { ok: false, status: 413 };
      }
      bytes.set(value, used);
      used += value.length;
    }
    const payload: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, used)));
    if (!payload || typeof payload !== "object" || Array.isArray(payload)
      || !("event" in payload) || typeof payload.event !== "string"
      || !("session" in payload) || typeof payload.session !== "string" || !SESSION_ID.test(payload.session)) {
      return { ok: false, status: 400 };
    }
    return { ok: true, event: payload.event, session: payload.session.toLowerCase() };
  } catch {
    return { ok: false, status: 400 };
  } finally {
    reader.releaseLock();
  }
}

export function analyticsSourceKey(headers: Headers, session: string, vercel: boolean, secret?: string): string {
  // Vercel supplies this header. Ignore forwarding headers on other hosts.
  const ip = vercel ? headers.get("x-vercel-forwarded-for") : null;
  if (ip && isIP(ip) && secret) {
    return `ip:${createHmac("sha256", secret).update("bookedin.analytics.ip:").update(ip).digest("hex")}`;
  }
  return `session:${session}`;
}

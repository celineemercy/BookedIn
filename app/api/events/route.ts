import { NextRequest, NextResponse } from "next/server";
import { PRODUCT_EVENTS } from "@/lib/analytics";
import { analyticsSourceKey, readAnalyticsEvent } from "@/lib/analytics-request";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) return new NextResponse(null, { status: 403 });
  const body = await readAnalyticsEvent(request);
  if (!body.ok) return new NextResponse(null, { status: body.status });
  if (!PRODUCT_EVENTS.includes(body.event as (typeof PRODUCT_EVENTS)[number])) return new NextResponse(null, { status: 400 });

  const admin = createSupabaseAdminClient();
  if (!admin) return new NextResponse(null, { status: 204 });
  const { data: retryAfter, error } = await admin.rpc("record_product_event", {
    p_event_name: body.event,
    p_session_id: body.session,
    p_source_key: analyticsSourceKey(request.headers, body.session, process.env.VERCEL === "1",
      process.env.CRON_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY),
  });
  if (error || typeof retryAfter !== "number") return new NextResponse(null, { status: 503 });
  if (retryAfter > 0) return new NextResponse(null, {
    status: 429,
    headers: { "Retry-After": String(retryAfter), "Cache-Control": "no-store" },
  });
  return new NextResponse(null, { status: 204 });
}

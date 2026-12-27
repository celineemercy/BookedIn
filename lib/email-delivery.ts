const productionDatabase = "vsgkpmbbfcgdxdxmbtna.supabase.co";

export function emailDeliveryMode(env: NodeJS.ProcessEnv): { kind: "preview"; inbox: string } | { kind: "production" } | null {
  if (env.BOOKING_EMAIL_MODE === "preview") {
    const inbox = env.BOOKING_EMAIL_TEST_INBOX?.trim() || "";
    if (env.VERCEL_ENV === "production" || !/^\S+@[^\s@]+\.[^\s@]+$/.test(inbox) || inbox.includes(",")) return null;
    try {
      if (new URL(env.NEXT_PUBLIC_SUPABASE_URL || "").hostname === productionDatabase) return null;
    } catch {
      return null;
    }
    return { kind: "preview", inbox };
  }
  if (env.BOOKING_EMAIL_MODE === "production" && env.BOOKING_LAUNCH_READY === "true") return { kind: "production" };
  return null;
}

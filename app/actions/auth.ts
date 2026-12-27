"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { defaultHomeForRole, normalizeRole } from "@/lib/roles";
import { screenNewPassword } from "@/lib/password-screening";
import { safeRedirectPath } from "@/lib/redirect";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sanitizeNext(next: string | null | undefined): string | null {
  const path = safeRedirectPath(next, "");
  return path && !path.startsWith("/login") ? path : null;
}

export async function signInWithPassword(formData: FormData) {
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "");
  const requestedNext = sanitizeNext(String(formData.get("next") || ""));
  const nextQuery = requestedNext ? `&next=${encodeURIComponent(requestedNext)}` : "";

  if (!EMAIL_RE.test(email)) redirect(`/login?mode=login&error=email${nextQuery}`);
  if (password.length < 8) redirect(`/login?mode=login&error=password_short${nextQuery}`);

  const client = await createSupabaseServerClient();
  if (!client) redirect(`/login?mode=login&error=setup${nextQuery}`);

  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    const msg = (error?.message || "").toLowerCase();
    if (msg.includes("email not confirmed")) redirect(`/login?mode=login&error=unconfirmed${nextQuery}`);
    redirect(`/login?mode=login&error=credentials${nextQuery}`);
  }

  const { data: profile } = await client
    .from("profiles")
    .select("role, is_admin")
    .eq("id", data.user.id)
    .maybeSingle();

  const role = normalizeRole(profile?.role, profile?.is_admin);
  revalidatePath("/", "layout");
  redirect(requestedNext || defaultHomeForRole(role));
}

export async function signUpWithPassword(formData: FormData) {
  const displayName = String(formData.get("displayName") || "").trim();
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "");
  const confirmPassword = String(formData.get("confirmPassword") || "");
  const requestedNext = sanitizeNext(String(formData.get("next") || ""));
  const nextQuery = requestedNext ? `&next=${encodeURIComponent(requestedNext)}` : "";

  if (displayName.length < 2 || displayName.length > 80) redirect(`/login?mode=register&error=name${nextQuery}`);
  if (!EMAIL_RE.test(email)) redirect(`/login?mode=register&error=email${nextQuery}`);
  if (password.length < 8) redirect(`/login?mode=register&error=password_short${nextQuery}`);
  if (password !== confirmPassword) redirect(`/login?mode=register&error=password_mismatch${nextQuery}`);

  const client = await createSupabaseServerClient();
  if (!client) redirect(`/login?mode=register&error=setup${nextQuery}`);

  const screeningError = await screenNewPassword(password);
  if (screeningError) redirect(`/login?mode=register&error=${screeningError}${nextQuery}`);

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const callbackNext = requestedNext || "/account";

  // Role is never accepted from client registration; DB trigger always assigns 'buyer'.
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: {
      data: { display_name: displayName },
      emailRedirectTo: `${siteUrl}/auth/callback?next=${encodeURIComponent(callbackNext)}`,
    },
  });

  if (error) {
    const msg = error.message.toLowerCase();
    if (msg.includes("already registered") || msg.includes("already exists")) {
      redirect(`/login?mode=register&error=exists${nextQuery}`);
    }
    redirect(`/login?mode=register&error=register_failed${nextQuery}`);
  }

  // If Preview auto-confirm is enabled, Supabase returns an active session immediately.
  if (data.session) {
    revalidatePath("/", "layout");
    redirect(callbackNext);
  }

  // Otherwise, email confirmation is required before first sign-in.
  redirect(`/login?mode=login&registered=1${nextQuery}`);
}

export async function requestPasswordReset(formData: FormData) {
  const email = String(formData.get("email") || "").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) redirect("/login?mode=forgot&error=email");

  const client = await createSupabaseServerClient();
  if (!client) redirect("/login?mode=forgot&error=setup");

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const { error } = await client.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteUrl}/auth/callback?next=${encodeURIComponent("/auth/reset-password")}`,
  });

  if (error) redirect("/login?mode=forgot&error=reset_failed");
  redirect("/login?mode=forgot&reset_sent=1");
}

export async function updatePassword(formData: FormData) {
  const password = String(formData.get("password") || "");
  const confirmPassword = String(formData.get("confirmPassword") || "");

  if (password.length < 8) redirect("/auth/reset-password?error=password_short");
  if (password !== confirmPassword) redirect("/auth/reset-password?error=password_mismatch");

  const client = await createSupabaseServerClient();
  if (!client) redirect("/auth/reset-password?error=setup");

  const { data: { user } } = await client.auth.getUser();
  if (!user) redirect("/login?mode=login&error=callback");

  const screeningError = await screenNewPassword(password);
  if (screeningError) redirect(`/auth/reset-password?error=${screeningError}`);

  const { error } = await client.auth.updateUser({ password });
  if (error) redirect("/auth/reset-password?error=update_failed");

  revalidatePath("/", "layout");
  redirect("/account");
}

export async function signOut() {
  const client = await createSupabaseServerClient();
  await client?.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/");
}

"use server";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentUser, getCurrentUserRole } from "@/lib/live-data";

const setupError = "Autentikator tidak tersedia. Coba lagi.";

export async function enrollAuthenticator(): Promise<
  { ok: true; factorId: string; secret: string } | { ok: false; error: string }
> {
  const user = await getCurrentUser();
  const client = await createSupabaseServerClient();
  if (!user || !client) return { ok: false, error: setupError };

  const factors = await client.auth.mfa.listFactors();
  if (factors.error) return { ok: false, error: setupError };
  if (factors.data.totp.some(factor => factor.status === "verified")) {
    return { ok: false, error: "Autentikator sudah terdaftar. Muat ulang halaman untuk memverifikasi kode." };
  }
  for (const factor of factors.data.all.filter(item => item.factor_type === "totp" && item.status === "unverified")) {
    const { error } = await client.auth.mfa.unenroll({ factorId: factor.id });
    if (error) return { ok: false, error: setupError };
  }
  const { data, error } = await client.auth.mfa.enroll({ factorType: "totp", issuer: "BookedIn" });
  if (error || !data) return { ok: false, error: setupError };
  return { ok: true, factorId: data.id, secret: data.totp.secret };
}

export async function verifyAuthenticator(factorId: string, code: string): Promise<
  { ok: true; destination: "/admin" | "/account" } | { ok: false; error: string }
> {
  if (!/^[a-f0-9-]{36}$/i.test(factorId) || !/^\d{6}$/.test(code)) {
    return { ok: false, error: "Masukkan kode enam digit dari aplikasi autentikator." };
  }
  const user = await getCurrentUser();
  const client = await createSupabaseServerClient();
  if (!user || !client) return { ok: false, error: setupError };
  const { error } = await client.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) return { ok: false, error: "Kode tidak valid atau kedaluwarsa. Coba lagi." };
  const role = await getCurrentUserRole(user.id);
  return { ok: true, destination: role === "admin" ? "/admin" : "/account" };
}

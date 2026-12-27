import "server-only";
import { cache } from "react";
import { createSupabaseAdminClient } from "./supabase/admin";
import { getCurrentUser } from "./live-data";
import { createSupabaseServerClient } from "./supabase/server";
import { canAccessAdmin, canAccessSeller, normalizeRole, type UserRole } from "./roles";

export const requireIdentity = cache(async () => {
  const user = await getCurrentUser();
  if (!user) throw new Error("Masuk ke akun untuk melanjutkan.");
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Konfigurasi server (SUPABASE_SERVICE_ROLE_KEY) belum disetel.");
  const { data } = await admin.from("profiles").select("role, is_admin").eq("id", user.id).maybeSingle();
  const role: UserRole = normalizeRole(data?.role, data?.is_admin);
  return { user, admin, role };
});

export async function requireSeller() {
  const identity = await requireIdentity();
  if (!canAccessSeller(identity.role)) throw new Error("Akses pemilik usaha diperlukan.");
  if (identity.role === "admin" && !(await hasAdminAccess())) throw new Error("Verifikasi autentikator diperlukan.");
  return identity;
}

export const hasAdminAccess = cache(async () => {
  const client = await createSupabaseServerClient();
  const result = await client?.rpc("is_admin");
  return !result?.error && result?.data === true;
});

export async function requireAdmin() {
  const identity = await requireIdentity();
  if (!canAccessAdmin(identity.role)) throw new Error("Akses admin diperlukan.");
  if (!(await hasAdminAccess())) throw new Error("Verifikasi autentikator diperlukan.");
  return identity;
}

export async function requireBusinessOwner(businessId: string) {
  const identity = await requireSeller();
  const { data } = await identity.admin.from("businesses").select("id, owner_id, status, gallery_urls").eq("id", businessId).single();
  if (!data || data.owner_id !== identity.user.id) throw new Error("Toko tidak ditemukan untuk akun ini.");
  return { ...identity, business: data };
}

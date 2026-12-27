"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { CATEGORIES } from "@/lib/live-types";
import { requireAdmin, requireBusinessOwner, requireSeller } from "@/lib/permissions";
import { BUSINESS_PHOTO_PATH, hasPhotoSignature, isBusinessPhoto, PHOTO_STAGING_BUCKET, photoExtensions } from "@/lib/business-photo";
import type { ActionResponse } from "./booking";

const basicsSchema = z.object({
  businessId: z.string().uuid().optional(), name: z.string().trim().min(3).max(70),
  category: z.enum([CATEGORIES[0], CATEGORIES[1], CATEGORIES[2], CATEGORIES[3]]), area: z.string().trim().min(3).max(80),
  address: z.string().trim().min(8).max(250), description: z.string().trim().min(20).max(1000),
  contactPhone: z.string().trim().regex(/^[+\d\s()-]{8,25}$/),
  lat: z.number().min(-6.5).max(-5.9), lng: z.number().min(106.5).max(107.2),
});

export async function saveBusinessBasics(input: z.infer<typeof basicsSchema>): Promise<ActionResponse> {
  try {
    const value = basicsSchema.parse(input);
    const { user, admin } = await requireSeller();
    if (value.businessId) {
      const { business } = await requireBusinessOwner(value.businessId);
      const status = business.status === "published" ? "pending_review" : business.status;
      const { error } = await admin.from("businesses").update({
        name: value.name, category: value.category, area: value.area, address: value.address,
        description: value.description, contact_phone: value.contactPhone, lat: value.lat, lng: value.lng, status,
        rejection_reason: null, updated_at: new Date().toISOString(),
      }).eq("id", value.businessId);
      if (error) throw error;
      revalidatePath("/seller/dashboard"); revalidatePath("/explore");
      return { ok: true, id: value.businessId };
    }
    const { data: existingBusiness, error: existingBusinessError } = await admin
      .from("businesses")
      .select("id")
      .eq("owner_id", user.id)
      .maybeSingle();
    if (existingBusinessError) throw existingBusinessError;
    if (existingBusiness) return { ok: false, error: "Satu akun hanya dapat mengelola satu toko." };
    const suffix = crypto.randomUUID().slice(0, 8);
    const slug = `${value.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${suffix}`;
    const { data, error } = await admin.from("businesses").insert({
      owner_id: user.id, slug, name: value.name, category: value.category, area: value.area,
      address: value.address, description: value.description, contact_phone: value.contactPhone, lat: value.lat, lng: value.lng,
    }).select("id").single();
    if (error || !data) {
      if (error?.code === "23505") return { ok: false, error: "Satu akun hanya dapat mengelola satu toko." };
      throw error || new Error("Toko gagal dibuat.");
    }
    const hours = Array.from({ length: 7 }, (_, day) => ({ business_id: data.id, day_of_week: day, opens_at: day === 0 ? null : "09:00", closes_at: day === 0 ? null : "18:00" }));
    await admin.from("weekly_hours").insert(hours);
    revalidatePath("/seller/dashboard");
    return { ok: true, id: data.id };
  } catch (error) { return { ok: false, error: error instanceof z.ZodError ? "Periksa nama, alamat, deskripsi, dan pin lokasi." : error instanceof Error ? error.message : "Toko gagal disimpan." }; }
}

export async function saveService(input: { businessId: string; serviceId?: string; name: string; priceIdr: number; durationMinutes: number; active?: boolean }): Promise<ActionResponse> {
  try {
    const { admin } = await requireBusinessOwner(input.businessId);
    const name = input.name.trim();
    if (!name || name.length > 100 || !Number.isInteger(input.priceIdr) || input.priceIdr < 1000 || !Number.isInteger(input.durationMinutes) || input.durationMinutes < 15 || input.durationMinutes > 480 || input.durationMinutes % 15 !== 0) return { ok: false, error: "Periksa nama, harga, dan durasi layanan." };
    const payload = { name, price_idr: input.priceIdr, duration_minutes: input.durationMinutes, active: input.active ?? true };
    const result = input.serviceId
      ? await admin.from("services").update(payload).eq("id", input.serviceId).eq("business_id", input.businessId).select("id").single()
      : await admin.from("services").insert({ ...payload, business_id: input.businessId }).select("id").single();
    if (result.error || !result.data) throw result.error || new Error("Layanan tidak ditemukan.");
    revalidatePath("/seller/dashboard"); revalidatePath("/explore");
    return { ok: true, id: result.data.id };
  } catch (error) { return { ok: false, error: error instanceof Error ? error.message : "Layanan gagal disimpan." }; }
}

export async function saveWeeklyHours(businessId: string, hours: { day: number; open: string | null; close: string | null }[]): Promise<ActionResponse> {
  try {
    const { admin } = await requireBusinessOwner(businessId);
    if (hours.length !== 7 || new Set(hours.map(item => item.day)).size !== 7 || hours.some(item => item.day < 0 || item.day > 6 || ((item.open === null) !== (item.close === null)) || (item.open !== null && (!/^\d{2}:\d{2}$/.test(item.open) || !/^\d{2}:\d{2}$/.test(item.close || "") || item.open >= (item.close || ""))))) return { ok: false, error: "Jam buka tidak valid." };
    const { data: accepted } = await admin.from("bookings").select("starts_at, ends_at").eq("business_id", businessId).in("status", ["pending", "accepted"]).gte("starts_at", new Date().toISOString());
    for (const booking of accepted || []) {
      const start = new Date(booking.starts_at);
      const end = new Date(booking.ends_at);
      const day = new Date(start.getTime() + 7 * 60 * 60_000).getUTCDay();
      const rule = hours.find(item => item.day === day);
      const startTime = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(start);
      const endTime = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(end);
      if (!rule?.open || !rule.close || startTime < rule.open || endTime > rule.close) return { ok: false, error: "Jam baru bertabrakan dengan booking aktif." };
    }
    const { error } = await admin.from("weekly_hours").upsert(hours.map(item => ({ business_id: businessId, day_of_week: item.day, opens_at: item.open, closes_at: item.close })), { onConflict: "business_id,day_of_week" });
    if (error) throw error;
    revalidatePath("/seller/dashboard"); revalidatePath("/explore");
    return { ok: true };
  } catch (error) { return { ok: false, error: error instanceof Error ? error.message : "Jam buka gagal disimpan." }; }
}

export async function setDateClosure(businessId: string, date: string, closed: boolean): Promise<ActionResponse> {
  try {
    const { admin } = await requireBusinessOwner(businessId);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: "Tanggal tidak valid." };
    if (closed) {
      const start = `${date}T00:00:00+07:00`;
      const end = `${date}T23:59:59+07:00`;
      const { count } = await admin.from("bookings").select("id", { count: "exact", head: true }).eq("business_id", businessId).in("status", ["pending", "accepted"]).gte("starts_at", new Date(start).toISOString()).lte("starts_at", new Date(end).toISOString());
      if (count) return { ok: false, error: "Selesaikan booking aktif sebelum menutup tanggal ini." };
      const { error } = await admin.from("date_blocks").upsert({ business_id: businessId, blocked_date: date }, { onConflict: "business_id,blocked_date" });
      if (error) throw error;
    } else {
      const { error } = await admin.from("date_blocks").delete().eq("business_id", businessId).eq("blocked_date", date);
      if (error) throw error;
    }
    revalidatePath("/seller/dashboard");
    return { ok: true };
  } catch (error) { return { ok: false, error: error instanceof Error ? error.message : "Tanggal gagal diubah." }; }
}

const photoUploadSchema = z.object({
  businessId: z.uuid().transform(id => id.toLowerCase()),
  uploadId: z.uuid().transform(id => id.toLowerCase()),
  kind: z.enum(["cover", "gallery"]),
  contentType: z.string(), size: z.number(),
});
type PhotoUpload = z.infer<typeof photoUploadSchema>;
const invalidPhoto = "Pilih JPG, PNG, atau WebP maksimal 5 MB.";
const fullGallery = "Maksimal lima foto tambahan.";

export async function beginBusinessPhotoUpload(input: PhotoUpload): Promise<
  { ok: true; path: string; token?: string } | { ok: false; error: string }
> {
  const parsed = photoUploadSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: invalidPhoto };
  const { businessId, uploadId, kind, contentType, size } = parsed.data;
  if (!isBusinessPhoto(size, contentType)) return { ok: false, error: invalidPhoto };

  try {
    const { admin, business } = await requireBusinessOwner(businessId);
    const path = `${businessId}/${kind}-${uploadId}.${photoExtensions[contentType]}`;
    const url = BUSINESS_PHOTO_PATH + uploadId;
    if (kind === "gallery" && business.gallery_urls.length >= 5 && !business.gallery_urls.includes(url)) {
      return { ok: false, error: fullGallery };
    }
    const staging = admin.storage.from(PHOTO_STAGING_BUCKET);
    const abandoned = await admin.rpc("find_abandoned_business_photos");
    if (!abandoned.error && abandoned.data?.length) {
      const { error } = await staging.remove(abandoned.data.map((item: { object_path: string }) => item.object_path));
      if (error) console.warn("Could not remove abandoned business photos.");
    }
    const uploaded = await staging.info(path);
    if (uploaded.data) return { ok: true, path };
    const { data, error } = await staging.createSignedUploadUrl(path, { upsert: false });
    if (error) throw error;
    return { ok: true, path, token: data.token };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Foto gagal diunggah." };
  }
}

export async function finishBusinessPhotoUpload(input: PhotoUpload): Promise<ActionResponse> {
  const parsed = photoUploadSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: invalidPhoto };
  const { businessId, uploadId, kind, contentType, size } = parsed.data;
  if (!isBusinessPhoto(size, contentType)) return { ok: false, error: invalidPhoto };

  try {
    const { admin, user } = await requireBusinessOwner(businessId);
    const path = `${businessId}/${kind}-${uploadId}.${photoExtensions[contentType]}`;
    const staging = admin.storage.from(PHOTO_STAGING_BUCKET);
    const existing = await admin.from("business_photos").select("id").eq("id", uploadId).eq("business_id", businessId).eq("object_path", path).maybeSingle();
    if (existing.error) throw existing.error;
    if (!existing.data) {
      const { data: info } = await staging.info(path);
      if (!info) return { ok: false, error: "Foto belum tersedia. Coba unggah lagi." };
      if ((info.size !== undefined && info.size !== size) ||
        (info.contentType && info.contentType !== contentType)) {
        await staging.remove([path]);
        return { ok: false, error: invalidPhoto };
      }
      const { data: file, error: downloadError } = await staging.download(path);
      if (downloadError) throw downloadError;
      if (file.size !== size || !(await hasPhotoSignature(file, contentType))) {
        await staging.remove([path]);
        return { ok: false, error: invalidPhoto };
      }
    }

    const { error } = await admin.rpc("attach_private_business_photo", {
      p_business_id: businessId, p_owner_id: user.id, p_photo_id: uploadId, p_kind: kind, p_path: path,
    });
    if (error?.message === "Gallery is full") {
      return { ok: false, error: fullGallery };
    }
    if (error?.message === "Photo upload expired") return { ok: false, error: "Unggahan kedaluwarsa. Pilih foto lagi." };
    if (error) throw error;
    revalidatePath("/seller/dashboard");
    revalidateTag("catalog", "max");
    return { ok: true };
  } catch (error) { return { ok: false, error: error instanceof Error ? error.message : "Foto gagal diunggah." }; }
}

export async function submitBusinessForReview(businessId: string): Promise<ActionResponse> {
  try {
    const { admin } = await requireBusinessOwner(businessId);
    const [{ data: business }, { count: services }, { count: hours }] = await Promise.all([
      admin.from("businesses").select("cover_url").eq("id", businessId).single(),
      admin.from("services").select("id", { count: "exact", head: true }).eq("business_id", businessId).eq("active", true),
      admin.from("weekly_hours").select("business_id", { count: "exact", head: true }).eq("business_id", businessId).not("opens_at", "is", null),
    ]);
    if (!business?.cover_url || !services || !hours) return { ok: false, error: "Lengkapi foto, layanan, dan jam buka sebelum mengirim." };
    const { error } = await admin.from("businesses").update({ status: "pending_review", rejection_reason: null, updated_at: new Date().toISOString() }).eq("id", businessId);
    if (error) throw error;
    revalidatePath("/seller/dashboard"); revalidatePath("/admin");
    return { ok: true };
  } catch (error) { return { ok: false, error: error instanceof Error ? error.message : "Pengajuan gagal dikirim." }; }
}

export async function moderateBusiness(businessId: string, decision: "approve" | "reject", reason?: string, isDemo = false): Promise<ActionResponse> {
  try {
    const { admin } = await requireAdmin();
    if (decision === "reject" && !reason?.trim()) return { ok: false, error: "Isi alasan penolakan." };
    const { data, error } = await admin.from("businesses").update({ status: decision === "approve" ? "published" : "rejected", is_demo: decision === "approve" && isDemo, rejection_reason: decision === "reject" ? reason?.trim() : null, updated_at: new Date().toISOString() }).eq("id", businessId).eq("status", "pending_review").select("id").single();
    if (error || !data) return { ok: false, error: "Pengajuan sudah berubah atau tidak ditemukan." };
    revalidatePath("/admin"); revalidatePath("/explore"); revalidatePath("/"); revalidateTag("catalog", "max");
    return { ok: true };
  } catch (error) { return { ok: false, error: error instanceof Error ? error.message : "Gagal meninjau toko." }; }
}

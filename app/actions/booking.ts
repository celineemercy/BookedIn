"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireIdentity } from "@/lib/permissions";
import { isBookingLaunchReady } from "@/lib/launch";

export type ActionResponse = { ok: true; id?: string } | { ok: false; error: string };

export async function requestBooking(input: { businessId: string; serviceId: string; startsAt: string; customerName: string; customerPhone?: string }): Promise<ActionResponse> {
  try {
    if (!isBookingLaunchReady()) return { ok: false, error: "Booking belum dibuka. Silakan coba lagi nanti." };
    await requireIdentity();
    const client = await createSupabaseServerClient();
    if (!client) return { ok: false, error: "Booking belum tersedia." };
    const { data, error } = await client.rpc("create_booking", {
      p_business_id: input.businessId, p_service_id: input.serviceId, p_starts_at: input.startsAt,
      p_customer_name: input.customerName, p_customer_phone: input.customerPhone || null,
    });
    if (error?.message === "Pending booking limit reached") {
      return { ok: false, error: "Kamu sudah memiliki tiga permintaan yang menunggu. Selesaikan atau batalkan salah satunya sebelum membuat permintaan baru." };
    }
    if (error?.message === "Daily booking request limit reached") {
      return { ok: false, error: "Batas sepuluh permintaan dalam 24 jam tercapai. Silakan coba lagi nanti." };
    }
    if (error) return { ok: false, error: error.code === "23P01" ? "Jadwal baru saja terisi. Pilih waktu lain." : error.message.includes("Booking is not open") ? "Booking belum dibuka. Silakan coba lagi nanti." : error.message.includes("Demo booking is limited") ? "Booking demo hanya untuk akun pembeli yang ditunjuk." : error.message };
    revalidatePath("/account");
    revalidatePath("/seller/dashboard");
    return { ok: true, id: String(data) };
  } catch (error) { return { ok: false, error: error instanceof Error ? error.message : "Gagal membuat permintaan." }; }
}

const transitionInput = z.object({
  bookingId: z.uuid(),
  action: z.enum(["accept", "decline", "cancel_customer", "cancel_seller", "complete"]),
  reason: z.string().trim().max(500).optional(),
});

export async function changeBookingStatus(input: z.infer<typeof transitionInput>): Promise<ActionResponse> {
  const parsed = transitionInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Tindakan booking tidak valid." };
  const { bookingId, action, reason } = parsed.data;
  if (action === "cancel_seller" && !reason) return { ok: false, error: "Isi alasan pembatalan." };

  try {
    const client = await createSupabaseServerClient();
    if (!client) return { ok: false, error: "Booking belum tersedia." };
    const { error } = await client.rpc("transition_booking", {
      p_booking_id: bookingId, p_action: action, p_reason: reason || null,
    });
    if (error?.code === "42501") return { ok: false, error: "Booking tidak ditemukan." };
    if (error?.code === "55000" && action === "cancel_customer") return { ok: false, error: "Booking tidak dapat dibatalkan lewat aplikasi. Hubungi tempat usaha jika jadwal sudah dekat." };
    if (error) return { ok: false, error: "Status booking tidak dapat diubah. Muat ulang lalu coba lagi." };
    revalidatePath("/account"); revalidatePath("/seller/dashboard"); revalidateTag("catalog", "max");
    return { ok: true };
  } catch { return { ok: false, error: "Gagal mengubah booking." }; }
}

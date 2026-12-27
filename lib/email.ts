import "server-only";
import { Resend } from "resend";
import { createSupabaseAdminClient } from "./supabase/admin";
import { formatJakartaDateTime } from "./scheduling";
import { runEmailOutbox, type OutboxRow } from "./email-outbox";
import { emailDeliveryMode } from "./email-delivery";

export async function processEmailOutbox() {
  const mode = emailDeliveryMode(process.env);
  const admin = createSupabaseAdminClient();
  const key = process.env.RESEND_API_KEY;
  const sender = process.env.EMAIL_FROM;
  const unavailable = { sent: 0, claimed: 0, failed: 0, persistenceFailures: 0 };
  if (!mode || !admin || !key || !sender) return { ...unavailable, error: "Pengiriman email belum diaktifkan." };
  if (mode.kind === "production") {
    const { data, error } = await admin.from("platform_settings").select("enabled").eq("key", "bookings_open").maybeSingle();
    if (error || data?.enabled !== true) return { ...unavailable, error: "Pengiriman email menunggu pembukaan booking." };
  }
  const resend = new Resend(key);
  return runEmailOutbox({
    async claim() {
      const { data, error } = await admin.rpc("claim_email_batch", { p_limit: 1 });
      if (error) throw error;
      return (data as OutboxRow[] | null)?.[0] ?? null;
    },
    async send(item) {
      const { data: booking, error: bookingError } = await admin.from("bookings").select("service_name, starts_at, status, businesses(name, address)").eq("id", item.booking_id).single();
      if (bookingError || !booking) throw bookingError || new Error("Booking tidak ditemukan");
      const business = booking.businesses as unknown as { name: string; address: string };
      const audience = item.event.startsWith("seller_") ? "Pemilik usaha" : "Pelanggan";
      const state = item.event.replace(/^(seller|customer)_/, "");
      const labels: Record<string, string> = {
        pending: "Menunggu konfirmasi", accepted: "Dikonfirmasi", declined: "Ditolak",
        expired: "Kedaluwarsa", cancelled_by_customer: "Dibatalkan pelanggan",
        cancelled_by_seller: "Dibatalkan tempat usaha", completed: "Selesai",
      };
      const subject = `BookedIn: ${labels[state] || state} — ${business.name}`;
      const message = `${audience}, status permintaan untuk ${booking.service_name} di ${business.name} pada ${formatJakartaDateTime(booking.starts_at)} adalah ${labels[state] || state}. Lokasi: ${business.address}. Lihat status terbaru di ${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}/account.`;
      const to = mode.kind === "preview" ? mode.inbox : item.recipient_email;
      const result = await resend.emails.send({ from: sender, to, subject, text: message }, { idempotencyKey: item.id });
      if (result.error) throw new Error(result.error.message);
    },
    async persist(item, update) {
      const { data, error } = await admin.from("email_outbox")
        .update({ ...update, claimed_until: null, claim_id: null })
        .eq("id", item.id).eq("claim_id", item.claim_id).is("sent_at", null)
        .gt("claimed_until", new Date().toISOString()).select("id").maybeSingle();
      if (error || !data) throw error ?? new Error("Email claim expired");
    },
  });
}

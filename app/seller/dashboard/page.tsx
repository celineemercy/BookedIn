import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser, getCurrentUserRole } from "@/lib/live-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { LiveBooking, LiveBusiness, LiveService } from "@/lib/live-types";
import type { DateBlock, WeeklyHour } from "@/lib/scheduling";
import { canAccessSeller } from "@/lib/roles";
import DashboardView from "./view";
import { serverNowMs } from "@/lib/server-time";

export const dynamic = "force-dynamic";

export default async function SellerDashboard() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/seller/dashboard");
  const role = await getCurrentUserRole(user.id);
  if (!canAccessSeller(role)) {
    return (
      <main className="container-page min-h-[65vh] py-16">
        <p className="eyebrow">Akses dibatasi</p>
        <h1 className="mt-2 text-3xl font-extrabold">Akses pemilik usaha diperlukan</h1>
        <p className="mt-3 max-w-lg text-muted">
          Akun pembeli tidak dapat membuka dashboard atau mengelola toko. Masuk dengan akun pemilik usaha untuk melanjutkan.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/account" className="btn-primary">Kembali ke akun saya</Link>
          <Link href="/explore" className="btn-outline">Jelajahi tempat</Link>
        </div>
      </main>
    );
  }
  const client = await createSupabaseServerClient();
  const { data: shop } = await client!.from("businesses").select("*").eq("owner_id", user.id).maybeSingle();
  const selected = shop as LiveBusiness | null;
  if (!selected) return <main className="container-page min-h-[65vh] py-16"><p className="eyebrow">Dashboard usaha</p><h1 className="mt-2 text-3xl font-extrabold">Belum ada toko</h1><p className="mt-3 text-muted">Daftarkan satu tempat usaha untuk mulai menerima permintaan booking.</p><Link href="/seller/start" className="btn-primary mt-6">Daftarkan usaha</Link></main>;
  const [services, hours, blocks, bookings] = await Promise.all([
    client!.from("services").select("*").eq("business_id", selected.id).order("created_at"),
    client!.from("weekly_hours").select("*").eq("business_id", selected.id),
    client!.from("date_blocks").select("*").eq("business_id", selected.id).gte("blocked_date", new Date().toISOString().slice(0, 10)),
    client!.from("bookings").select("*").eq("business_id", selected.id).order("starts_at", { ascending: true }),
  ]);
  return <DashboardView business={selected} services={(services.data || []) as LiveService[]} hours={(hours.data || []) as WeeklyHour[]} blocks={(blocks.data || []) as DateBlock[]} bookings={(bookings.data || []) as LiveBooking[]} nowMs={await serverNowMs()} />;
}

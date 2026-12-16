import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser, getCurrentUserRole } from "@/lib/live-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { canAccessSeller } from "@/lib/roles";
import SellerStartView from "./view";

export const dynamic = "force-dynamic";

export default async function SellerStartPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/seller/start");
  const role = await getCurrentUserRole(user.id);
  if (!canAccessSeller(role)) {
    return (
      <main className="container-page min-h-[65vh] py-16">
        <p className="eyebrow">Akses dibatasi</p>
        <h1 className="mt-2 text-3xl font-extrabold">Akses pemilik usaha diperlukan</h1>
        <p className="mt-3 max-w-lg text-muted">
          Akun pembeli tidak dapat mendaftarkan usaha. Hubungi tim BookedIn atau masuk dengan akun pemilik usaha yang sudah aktif.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/account" className="btn-primary">Kembali ke akun saya</Link>
          <Link href="/explore" className="btn-outline">Jelajahi tempat</Link>
        </div>
      </main>
    );
  }
  const client = await createSupabaseServerClient();
  const { data: business } = await client!.from("businesses").select("id").eq("owner_id", user.id).maybeSingle();
  if (business) redirect("/seller/dashboard");
  return <SellerStartView />;
}

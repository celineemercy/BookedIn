import { redirect } from "next/navigation";
import { getCurrentUser, getMyBookings, getPublicBusinessesByIds } from "@/lib/live-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { normalizeRole } from "@/lib/roles";
import AccountView from "./view";
import { serverNowMs } from "@/lib/server-time";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account");
  const client = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  const [bookings, profileResult, favoritesResult, reviewsResult] = await Promise.all([
    getMyBookings(),
    client?.from("profiles").select("display_name, phone, role, is_admin").eq("id", user.id).single(),
    client?.from("favorites").select("business_id").eq("customer_id", user.id),
    admin?.from("reviews").select("booking_id").eq("customer_id", user.id),
  ]);
  const favoriteIds = (favoritesResult?.data || []).map(item => item.business_id);
  const favorites = await getPublicBusinessesByIds(favoriteIds);
  const rawProfile = profileResult?.data;
  const role = normalizeRole(rawProfile?.role, rawProfile?.is_admin);
  return (
    <AccountView
      email={user.email || ""}
      profile={{
        display_name: rawProfile?.display_name || "",
        phone: rawProfile?.phone || null,
        role,
      }}
      bookings={bookings}
      favorites={favorites}
      reviewedIds={(reviewsResult?.data || []).map(item => item.booking_id)}
      nowMs={await serverNowMs()}
    />
  );
}

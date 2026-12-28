import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser, getCurrentUserRole } from "@/lib/live-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasAdminAccess, requireAdmin } from "@/lib/permissions";
import type { LiveBooking, LiveBusiness, LiveService } from "@/lib/live-types";
import { canAccessAdmin } from "@/lib/roles";
import AdminView, { type ReportedReview } from "./view";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/admin");
  const role = await getCurrentUserRole(user.id);
  if (!canAccessAdmin(role)) {
    return (
      <main className="container-page min-h-[65vh] py-20">
        <h1 className="text-3xl font-extrabold">Akses admin diperlukan</h1>
        <p className="mt-3 text-muted">Halaman ini hanya untuk tim BookedIn.</p>
        <Link href="/account" className="btn-primary mt-6">Kembali ke akun saya</Link>
      </main>
    );
  }
  if (!(await hasAdminAccess())) redirect("/auth/mfa");
  const client = await createSupabaseServerClient();
  const { admin } = await requireAdmin();
  const [allBusinesses, reviews, bookings] = await Promise.all([
    client!.from("businesses").select("*, services(*)").order("created_at", { ascending: false }),
    admin.from("review_reports").select("id, reason, reviews(id, rating, body, businesses(name))").is("resolved_at", null).order("reported_at"),
    client!.from("bookings").select("*, businesses(name, slug, address, contact_phone)").order("starts_at", { ascending: false }).limit(200),
  ]);
  const groupedReviews = new Map<string, ReportedReview>();
  for (const item of (reviews.data || []) as unknown as {
    id: string; reason: string; reviews: Omit<ReportedReview, "reports"> | null;
  }[]) {
    if (!item.reviews) continue;
    const review = groupedReviews.get(item.reviews.id) ?? { ...item.reviews, reports: [] };
    review.reports.push({ id: item.id, reason: item.reason });
    groupedReviews.set(review.id, review);
  }
  return (
    <AdminView
      businesses={((allBusinesses.data || []) as (LiveBusiness & { services: LiveService[] })[])}
      reviews={[...groupedReviews.values()]}
      bookings={(bookings.data || []) as LiveBooking[]}
    />
  );
}

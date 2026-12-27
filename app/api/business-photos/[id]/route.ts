import { NextResponse } from "next/server";
import { z } from "zod";
import { BUSINESS_PHOTO_PATH, PHOTO_STAGING_BUCKET } from "@/lib/business-photo";
import { getCurrentUser, getCurrentUserRole } from "@/lib/live-data";
import { hasAdminAccess } from "@/lib/permissions";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type Photo = {
  object_path: string;
  businesses: { owner_id: string; status: string; cover_url: string | null; gallery_urls: string[] };
};

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const parsed = z.uuid().safeParse((await params).id);
  const admin = createSupabaseAdminClient();
  const headers = { "Cache-Control": "private, no-store" };
  const missing = () => new NextResponse(null, { status: 404, headers });
  if (!parsed.success || !admin) return missing();

  const id = parsed.data.toLowerCase();
  const { data } = await admin.from("business_photos")
    .select("object_path, businesses!inner(owner_id, status, cover_url, gallery_urls)")
    .eq("id", id).maybeSingle();
  if (!data) return missing();
  const photo = data as unknown as Photo;
  const business = photo.businesses;
  const path = BUSINESS_PHOTO_PATH + id;
  if (business.cover_url !== path && !business.gallery_urls.includes(path)) return missing();

  if (business.status !== "published") {
    const user = await getCurrentUser();
    if (!user) return missing();
    const role = await getCurrentUserRole(user.id);
    if (role === "admin" ? !(await hasAdminAccess()) : role !== "seller" || business.owner_id !== user.id) return missing();
  }

  const { data: signed } = await admin.storage.from(PHOTO_STAGING_BUCKET).createSignedUrl(photo.object_path, 60);
  return signed ? NextResponse.redirect(signed.signedUrl, { status: 302, headers }) : missing();
}

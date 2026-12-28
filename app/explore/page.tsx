import { Suspense } from "react";
import { getCurrentUser } from "@/lib/live-data";
import { readCatalogFilters } from "@/lib/catalog-query";
import { loadExploreCatalog } from "@/lib/explore-catalog";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import ExploreView from "./view";
import { TrackPageEvent } from "@/components/TrackPageEvent";

export const dynamic = "force-dynamic";

export default async function ExplorePage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filters = readCatalogFilters(await searchParams);
  const [catalog, user] = await Promise.all([loadExploreCatalog(filters), getCurrentUser()]);
  const client = await createSupabaseServerClient();
  const favoriteResult = user && client ? await client.from("favorites").select("business_id").eq("customer_id", user.id) : null;
  const favorites = (favoriteResult?.data || []).map(item => item.business_id);
  return <><TrackPageEvent event="catalog_viewed" /><Suspense fallback={<main className="container-page min-h-[65vh] py-20">Memuat katalog...</main>}><ExploreView catalog={catalog} filters={filters} favorites={favorites} signedIn={!!user} /></Suspense></>;
}

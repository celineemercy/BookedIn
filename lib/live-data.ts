import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "./supabase/server";
import type { CatalogBusiness, PublicBusiness, LiveBooking } from "./live-types";
import { normalizeRole, type UserRole } from "./roles";
import { addJakartaDays, findSlots, jakartaDate, nextAvailable, type BusySlot, type DateBlock, type WeeklyHour } from "./scheduling";

function createPublicSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

const cardColumns = "id, slug, name, category, area, lat, lng, cover_url, is_demo, services(id, business_id, name, duration_minutes, price_idr, active)";
const detailColumns = `${cardColumns}, address, contact_phone, description, gallery_urls` as const;
const BATCH_SIZE = 40;

function groupByBusiness<T extends { business_id: string }>(rows: T[]) {
  const byBusiness = new Map<string, T[]>();
  for (const row of rows) {
    const group = byBusiness.get(row.business_id) || [];
    group.push(row);
    byBusiness.set(row.business_id, group);
  }
  return byBusiness;
}

async function loadAvailability(client: NonNullable<ReturnType<typeof createPublicSupabaseClient>>, ids: string[], from: Date) {
  const to = new Date(from.getTime() + 31 * 24 * 60 * 60_000);
  const [hours, blocks, busy] = await Promise.all([
    client.from("weekly_hours").select("business_id, day_of_week, opens_at, closes_at", { count: "exact" }).in("business_id", ids),
    client.from("date_blocks").select("business_id, blocked_date", { count: "exact" }).in("business_id", ids)
      .gte("blocked_date", jakartaDate(from)).lte("blocked_date", jakartaDate(to)),
    client.rpc("get_busy_slots", { p_business_ids: ids, p_from: from.toISOString(), p_to: to.toISOString() }, { count: "exact" }),
  ]);
  if ([hours, blocks, busy].some(result => result.error || !Array.isArray(result.data)
    || (result.count !== null && result.count > result.data.length))) return null;
  return { hours: hours.data as WeeklyHour[], blocks: blocks.data as DateBlock[], busy: busy.data as BusySlot[] };
}

async function hydrateBusinesses<T extends CatalogBusiness>(
  client: NonNullable<ReturnType<typeof createPublicSupabaseClient>>, businesses: T[],
): Promise<T[]> {
  const from = new Date();
  const today = jakartaDate(from);
  const days = [today, addJakartaDays(today, 1)];
  const result: T[] = [];
  for (let offset = 0; offset < businesses.length; offset += BATCH_SIZE) {
    const batch = businesses.slice(offset, offset + BATCH_SIZE);
    const ids = batch.map(business => business.id);
    const [availability, summary] = await Promise.all([
      loadAvailability(client, ids, from),
      client.rpc("get_public_business_ratings", { p_business_ids: ids }),
    ]);
    const hours = groupByBusiness(availability?.hours ?? []);
    const blocks = groupByBusiness(availability?.blocks ?? []);
    const busy = groupByBusiness(availability?.busy ?? []);
    const ratings = new Map((summary.data as { business_id: string; rating: number; review_count: number }[] | null)
      ?.map(item => [item.business_id, item]) ?? []);
    for (const business of batch) {
      // With one shared schedule, the shortest active service fits every
      // opening that could accommodate a longer service.
      const shortest = business.services?.reduce<NonNullable<T["services"]>[number] | undefined>(
        (best, service) => service.active && (!best || service.duration_minutes < best.duration_minutes) ? service : best,
        undefined,
      );
      const inputs = shortest && availability ? {
        businessId: business.id, service: shortest, hours: hours.get(business.id) ?? [],
        blocks: blocks.get(business.id) ?? [], busy: busy.get(business.id) ?? [], now: from,
      } : null;
      const rating = ratings.get(business.id);
      result.push({
        ...business,
        next_available: inputs ? nextAvailable(inputs) : null,
        available_days: inputs ? days.filter(date => findSlots({ ...inputs, date }).some(slot => slot.available)) : [],
        availability_unavailable: !availability,
        rating: rating?.rating ?? null,
        review_count: rating?.review_count ?? 0,
        ratings_unavailable: !!summary.error,
      });
    }
  }
  return result;
}

const getCachedPublicBusinesses = unstable_cache(
  async (): Promise<CatalogBusiness[]> => {
    const client = createPublicSupabaseClient();
    if (!client) return [];
    const businesses: CatalogBusiness[] = [];
    const pageSize = 100;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await client.from("businesses").select(cardColumns)
        .eq("status", "published").eq("services.active", true).order("id").range(offset, offset + pageSize - 1);
      if (error || !data) throw new Error("Catalog unavailable");
      businesses.push(...data);
      if (data.length < pageSize) break;
    }
    return hydrateBusinesses(client, businesses);
  },
  ["public-businesses-catalog"],
  { revalidate: 30, tags: ["catalog"] }
);

export async function getPublicBusinesses(): Promise<CatalogBusiness[]> {
  return getCachedPublicBusinesses();
}

export async function getPublicBusinessesByIds(ids: string[]): Promise<CatalogBusiness[]> {
  if (!ids.length) return [];
  const client = createPublicSupabaseClient();
  if (!client) return [];
  const businesses: CatalogBusiness[] = [];
  for (let offset = 0; offset < ids.length; offset += BATCH_SIZE) {
    const { data, error } = await client.from("businesses").select(cardColumns)
      .eq("status", "published").eq("services.active", true).in("id", ids.slice(offset, offset + BATCH_SIZE));
    if (error || !data) throw new Error("Catalog unavailable");
    businesses.push(...data);
  }
  return hydrateBusinesses(client, businesses);
}

export async function getPublicBusinessBySlug(slug: string, includeOverview = true): Promise<PublicBusiness | null> {
  const client = createPublicSupabaseClient();
  if (!client) return null;
  const { data, error } = await client
    .from("businesses")
    .select(detailColumns)
    .eq("status", "published")
    .eq("services.active", true)
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error("Catalog unavailable");
  if (!data || !includeOverview) return data;
  const hydrated = await hydrateBusinesses(client, [data]);
  return hydrated[0] || null;
}

export async function getBusinessAvailability(businessId: string) {
  const client = createPublicSupabaseClient();
  return client ? loadAvailability(client, [businessId], new Date()) : null;
}

export const getCurrentUser = cache(async () => {
  const client = await createSupabaseServerClient();
  if (!client) return null;
  const { data: { user } } = await client.auth.getUser();
  return user;
});

export const getCurrentUserRole = cache(async (userId: string): Promise<UserRole> => {
  const client = await createSupabaseServerClient();
  if (!client) return "buyer";
  const { data } = await client.from("profiles").select("role, is_admin").eq("id", userId).maybeSingle();
  return normalizeRole(data?.role, data?.is_admin);
});

export async function getMyBookings(): Promise<LiveBooking[]> {
  const client = await createSupabaseServerClient();
  const user = await getCurrentUser();
  if (!client || !user) return [];
  const { data } = await client.from("bookings").select("*, businesses(name, slug, address, contact_phone)").eq("customer_id", user.id).order("starts_at", { ascending: false });
  return (data || []) as LiveBooking[];
}

import { NextResponse, type NextRequest } from "next/server";
import { LOCATION_PAGE_SIZE, readCatalogFilters } from "@/lib/catalog-query";
import { loadExploreCatalog } from "@/lib/explore-catalog";

// A device-location sort may read larger pages of public cards. Device
// coordinates stay in the browser and are never part of this request.
export async function GET(request: NextRequest) {
  const filters = readCatalogFilters(Object.fromEntries(request.nextUrl.searchParams));
  const result = await loadExploreCatalog(filters, LOCATION_PAGE_SIZE);
  return NextResponse.json(result, { status: result.unavailable ? 503 : 200 });
}

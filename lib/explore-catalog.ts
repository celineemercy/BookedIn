import "server-only";
import { distanceKm } from "./data";
import { CATALOG_PAGE_SIZE, matchesCatalog, paginateCatalog, type CatalogFilters } from "./catalog-query";
import { JAKARTA_AREAS, type CatalogBusiness } from "./live-types";
import { getPublicBusinesses } from "./live-data";
import { addJakartaDays, jakartaDate } from "./scheduling";

export async function loadExploreCatalog(filters: CatalogFilters, pageSize = CATALOG_PAGE_SIZE) {
  let businesses: CatalogBusiness[];
  try {
    businesses = await getPublicBusinesses();
  } catch {
    return { ...paginateCatalog<CatalogBusiness>([], 1), unavailable: true, incompleteAvailability: false, emptyCatalog: false };
  }
  const today = jakartaDate();
  const date = filters.day === "today" ? today : filters.day === "tomorrow" ? addJakartaDays(today, 1) : "";
  const origin = JAKARTA_AREAS.find(item => item.name === filters.area);
  const matching = businesses.filter(business => matchesCatalog(business, filters, date));
  matching.sort((a, b) => (origin
    ? distanceKm(origin.lat, origin.lng, a.lat, a.lng) - distanceKm(origin.lat, origin.lng, b.lat, b.lng)
    : (a.next_available || "z").localeCompare(b.next_available || "z")) || a.id.localeCompare(b.id));
  return {
    ...paginateCatalog(matching, filters.page, pageSize),
    unavailable: false,
    incompleteAvailability: Boolean(date && businesses.some(business => business.availability_unavailable)),
    emptyCatalog: businesses.length === 0,
  };
}

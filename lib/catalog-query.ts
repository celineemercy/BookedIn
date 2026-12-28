import type { CatalogBusiness } from "./live-types";

export const CATALOG_PAGE_SIZE = 24;
export const LOCATION_PAGE_SIZE = 100;

export type CatalogFilters = { q: string; category: string; area: string; price: number; day: string; page: number };

export function readCatalogFilters(params: Record<string, string | string[] | undefined>): CatalogFilters {
  const read = (key: string) => typeof params[key] === "string" ? params[key].trim() : "";
  const price = Number(read("price"));
  const page = Number(read("page"));
  const day = read("day");
  return {
    q: read("q").slice(0, 100),
    category: read("category").slice(0, 30),
    area: read("area").slice(0, 40),
    price: Number.isSafeInteger(price) && price > 0 ? price : 0,
    day: day === "today" || day === "tomorrow" ? day : "",
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
  };
}

export function catalogSearchParams(filters: CatalogFilters) {
  const query = new URLSearchParams();
  if (filters.q) query.set("q", filters.q);
  if (filters.category) query.set("category", filters.category);
  if (filters.area) query.set("area", filters.area);
  if (filters.price) query.set("price", String(filters.price));
  if (filters.day) query.set("day", filters.day);
  if (filters.page > 1) query.set("page", String(filters.page));
  return query;
}

export function matchesCatalog(business: CatalogBusiness, filters: CatalogFilters, availableDate: string) {
  if (filters.category && business.category !== filters.category) return false;
  if (availableDate && !business.available_days?.includes(availableDate)) return false;
  const services = business.services?.filter(service => service.active) ?? [];
  if (filters.price && !services.some(service => service.price_idr <= filters.price)) return false;
  const searchable = [business.name, business.category, business.area, ...services.map(service => service.name)].join(" ");
  return searchable.toLowerCase().includes(filters.q.toLowerCase());
}

export function paginateCatalog<T>(businesses: T[], requestedPage: number, size = CATALOG_PAGE_SIZE) {
  const total = businesses.length;
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Math.min(Math.max(1, requestedPage), pages);
  return { items: businesses.slice((page - 1) * size, page * size), total, page, pages };
}

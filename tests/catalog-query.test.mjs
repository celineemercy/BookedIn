import assert from "node:assert/strict";
import test from "node:test";
import { catalogSearchParams, matchesCatalog, paginateCatalog, readCatalogFilters } from "../lib/catalog-query.ts";

test("catalog filters include services and availability before pagination", () => {
  const business = {
    id: "fixture", name: "Example", area: "Jakarta Pusat", category: "Salon",
    available_days: ["2026-12-27"],
    services: [{ active: true, name: "Haircut", price_idr: 100000 }],
  };
  const filters = readCatalogFilters({ q: "HAIRCUT", category: "Salon", price: "150000", day: "today", page: "2" });
  const matches = Array.from({ length: 60 }, (_, i) => ({ ...business, id: String(i), category: i < 50 ? "Salon" : "Spa" }))
    .filter(row => matchesCatalog(row, filters, "2026-12-27"));
  assert.equal(matchesCatalog(business, filters, "2026-12-28"), false);
  assert.equal(matchesCatalog(business, { ...filters, price: 90000 }, "2026-12-27"), false);
  assert.equal(paginateCatalog(matches, filters.page).total, 50);
  assert.deepEqual(paginateCatalog(matches, 99).items.map(row => row.id), ["48", "49"]);
  assert.equal(catalogSearchParams(filters).get("q"), "HAIRCUT");
  assert.equal(catalogSearchParams(filters).get("page"), "2");
});

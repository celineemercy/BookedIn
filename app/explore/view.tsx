"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { LocateFixed, MapPin, RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";
import { LiveBusinessCard } from "@/components/LiveBusinessCard";
import { CATEGORIES, JAKARTA_AREAS, type CatalogBusiness } from "@/lib/live-types";
import { distanceKm } from "@/lib/data";
import { trackProductEvent } from "@/lib/analytics";
import { CATALOG_PAGE_SIZE, catalogSearchParams, type CatalogFilters } from "@/lib/catalog-query";

const MapPinPicker = dynamic(() => import("@/components/MapPinPicker").then(module => module.MapPinPicker), { ssr: false });

type CatalogPage = {
  items: CatalogBusiness[]; total: number; page: number; pages: number;
  unavailable: boolean; incompleteAvailability: boolean; emptyCatalog: boolean;
};

export default function ExploreView({ catalog, filters, favorites, signedIn }: {
  catalog: CatalogPage; filters: CatalogFilters; favorites: string[]; signedIn: boolean;
}) {
  const router = useRouter();
  const [search, setSearch] = useState(filters.q);
  const [category, setCategory] = useState(filters.category);
  const [area, setArea] = useState(filters.area);
  const [maxPrice, setMaxPrice] = useState(filters.price);
  const [day, setDay] = useState(filters.day);
  const [gps, setGps] = useState<{ lat: number; lng: number } | null>(null);
  const [locationSource, setLocationSource] = useState<"gps" | "pin" | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [mapPoint, setMapPoint] = useState({ lat: -6.2088, lng: 106.8456 });
  const [locationError, setLocationError] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [locationCatalog, setLocationCatalog] = useState<{ key: string; items: CatalogBusiness[] | null }>();
  const currentKey = catalogSearchParams({ ...filters, page: 1 }).toString();
  const requestedKey = catalogSearchParams({ q: search.trim(), category, area, price: maxPrice, day, page: 1 }).toString();
  const deviceLocation = !!gps;

  useEffect(() => {
    if (currentKey === requestedKey) return;
    const timer = window.setTimeout(() => router.replace(`/explore${requestedKey ? `?${requestedKey}` : ""}`), 250);
    return () => window.clearTimeout(timer);
  }, [currentKey, requestedKey, router]);

  useEffect(() => {
    if (!deviceLocation || catalog.unavailable) return;
    const controller = new AbortController();
    async function loadLocationCards() {
      const items: CatalogBusiness[] = [];
      let pages = 1;
      for (let page = 1; page <= pages; page++) {
        const query = new URLSearchParams(currentKey);
        query.set("page", String(page));
        const response = await fetch(`/api/catalog?${query}`, { signal: controller.signal });
        if (!response.ok) throw new Error("Catalog unavailable");
        const data = await response.json() as CatalogPage;
        pages = data.pages;
        items.push(...data.items);
      }
      if (!controller.signal.aborted) setLocationCatalog({
        key: currentKey, items: [...new Map(items.map(item => [item.id, item])).values()],
      });
    }
    void loadLocationCards().catch(() => {
      if (!controller.signal.aborted) setLocationCatalog({ key: currentKey, items: null });
    });
    return () => controller.abort();
  }, [deviceLocation, currentKey, catalog.unavailable]);

  const areaPoint = JAKARTA_AREAS.find(item => item.name === area);
  const origin = gps || areaPoint;

  const locationItems = locationCatalog?.key === currentKey ? locationCatalog.items : undefined;
  const near = useMemo(() => gps && locationItems ? [...locationItems].sort((a, b) =>
    distanceKm(gps.lat, gps.lng, a.lat, a.lng) - distanceKm(gps.lat, gps.lng, b.lat, b.lng) || a.id.localeCompare(b.id),
  ) : null, [gps, locationItems]);
  const awaitingLocation = deviceLocation && !near && locationItems !== null && !catalog.unavailable;
  const results = near ? near.slice((catalog.page - 1) * CATALOG_PAGE_SIZE, catalog.page * CATALOG_PAGE_SIZE) : catalog.items;
  const hasActiveFilters = Boolean(requestedKey || gps);
  const catalogLink = (page: number) => `/explore?${catalogSearchParams({ ...filters, page })}`;

  const resetAll = () => {
    setSearch("");
    setCategory("");
    setArea("");
    setMaxPrice(0);
    setDay("");
    setGps(null);
    setLocationSource(null);
    setLocationError("");
  };

  const locate = () => {
    if (!navigator.geolocation) { setLocationError("Lokasi perangkat tidak tersedia. Pilih area secara manual."); return; }
    navigator.geolocation.getCurrentPosition(position => {
      setGps({ lat: position.coords.latitude, lng: position.coords.longitude });
      setLocationSource("gps");
      setLocationError("");
      setArea("");
    }, () => setLocationError("Akses lokasi ditolak. Kamu tetap bisa memilih area secara manual."), { enableHighAccuracy: false, timeout: 8000 });
  };

  return (
    <main className="container-page min-h-[70vh] py-8 md:py-12">
      <div className="mb-6">
        <p className="eyebrow">Temukan yang pas</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight md:text-4xl">Jelajahi tempat di Jakarta</h1>
        <p className="mt-2 text-sm text-muted">Bandingkan layanan, harga, dan jadwal sebelum mengajukan booking.</p>
      </div>

      {/* Row 1: Unified search + area + location/map */}
      <div className="grid gap-2.5 lg:grid-cols-[1.4fr_1fr_auto_auto]">
        <label className="flex items-center gap-2 rounded-2xl border border-[#EBDCD3] bg-white px-3.5 shadow-sm focus-within:border-accentText">
          <Search size={18} className="shrink-0 text-accentText" />
          <span className="sr-only">Cari tempat atau layanan</span>
          <input
            value={search}
            onChange={event => { setSearch(event.target.value); if (event.target.value.length === 1) trackProductEvent("catalog_searched"); }}
            placeholder="Cari tempat atau layanan..."
            className="w-full py-3 text-sm outline-none"
            maxLength={100}
          />
          {search && (
            <button type="button" onClick={() => setSearch("")} aria-label="Hapus pencarian" className="rounded-lg p-1 text-muted hover:text-ink">
              <X size={16} />
            </button>
          )}
        </label>

        <label className="flex min-w-0 items-center gap-2 rounded-2xl border border-[#E8D8CF] bg-white px-3.5 shadow-sm">
          <MapPin size={18} className="shrink-0 text-accentText" />
          <span className="sr-only">Pilih area Jakarta</span>
          <select
            value={area}
            onChange={event => { setGps(null); setLocationSource(null); setArea(event.target.value); trackProductEvent("catalog_filtered"); }}
            className="min-w-0 w-full bg-transparent py-3 text-sm font-bold outline-none"
          >
            <option value="">Semua Jakarta</option>
            {JAKARTA_AREAS.map(item => <option key={item.name}>{item.name}</option>)}
          </select>
        </label>

        <div className="grid grid-cols-2 gap-2 lg:contents">
          <button
            type="button"
            onClick={locate}
            className={`btn-outline !min-h-11 !px-3.5 text-sm ${locationSource === "gps" ? "!border-accentText !bg-[#FFF0E8] !text-accentText" : ""}`}
          >
            <LocateFixed size={16} />
            <span>{locationSource === "gps" ? "Lokasi aktif" : "Lokasiku"}</span>
          </button>
          <button
            type="button"
            onClick={() => setMapOpen(!mapOpen)}
            className={`btn-outline !min-h-11 !px-3.5 text-sm ${mapOpen || locationSource === "pin" ? "!border-accentText !bg-[#FFF0E8] !text-accentText" : ""}`}
          >
            <MapPin size={16} />
            <span>{mapOpen ? "Tutup peta" : "Pilih peta"}</span>
          </button>
        </div>
      </div>

      {mapOpen && (
        <div className="mt-4 max-w-2xl rounded-2xl border border-[#E8D8CF] bg-white p-4 shadow-sm">
          <MapPinPicker
            value={mapPoint}
            onChange={point => { setMapPoint(point); setGps(point); setLocationSource("pin"); if (area) setArea(""); }}
            compact
          />
          <p className="mt-2 text-xs font-bold text-accentText">Titik pilihan dipakai hanya selama halaman ini terbuka.</p>
        </div>
      )}
      {locationError && <p role="status" className="mt-2 text-sm font-semibold text-accentText">{locationError}</p>}

      {/* Mobile filter toggle */}
      <button
        type="button"
        aria-expanded={filtersOpen}
        onClick={() => setFiltersOpen(!filtersOpen)}
        className="btn-outline mt-3 !min-h-10 w-full text-sm sm:hidden"
      >
        <SlidersHorizontal size={16} />
        {filtersOpen ? "Tutup filter" : "Filter kategori, harga, dan hari"}
      </button>

      {/* Row 2: Category pills + compact price/day/reset */}
      <div className={`${filtersOpen ? "mt-4 flex" : "hidden sm:mt-4 sm:flex"} flex-wrap items-center justify-between gap-3`}>
        <div className="flex flex-wrap gap-2" aria-label="Kategori">
          {["", ...CATEGORIES].map(item => (
            <button
              key={item || "all"}
              type="button"
              onClick={() => { setCategory(item); trackProductEvent("catalog_filtered"); }}
              aria-pressed={category === item}
              className={`rounded-full border px-4 py-1.5 text-sm font-bold transition ${
                category === item ? "border-accentText bg-accentText text-white" : "border-[#E8D8CF] bg-white hover:border-accentText"
              }`}
            >
              {item || "Semua"}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter harga maksimal"
            value={maxPrice || ""}
            onChange={event => { setMaxPrice(Number(event.target.value || 0)); trackProductEvent("catalog_filtered"); }}
            className="rounded-xl border border-[#E8D8CF] bg-white px-3 py-2 text-sm font-semibold outline-none"
          >
            <option value="">Semua harga</option>
            <option value="150000">≤ Rp150.000</option>
            <option value="300000">≤ Rp300.000</option>
            <option value="500000">≤ Rp500.000</option>
          </select>
          <select
            aria-label="Filter hari tersedia"
            value={day}
            onChange={event => { setDay(event.target.value); trackProductEvent("catalog_filtered"); }}
            className="rounded-xl border border-[#E8D8CF] bg-white px-3 py-2 text-sm font-semibold outline-none"
          >
            <option value="">Kapan saja</option>
            <option value="today">Hari ini</option>
            <option value="tomorrow">Besok</option>
          </select>
          {hasActiveFilters && (
            <button type="button" onClick={resetAll} className="inline-flex items-center gap-1 rounded-xl bg-[#FFF0E8] px-3 py-2 text-xs font-bold text-accentText hover:bg-[#FFE3D4]">
              <RotateCcw size={13} /> Reset
            </button>
          )}
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-end justify-between gap-2">
        <p className="font-extrabold">{catalog.unavailable ? "Katalog belum tersedia" : `${catalog.total} tempat ditemukan`}</p>
        <p className="text-xs text-muted">
          {awaitingLocation ? "Memuat urutan jarak..." : deviceLocation && !near ? "Urutan jarak belum tersedia" : origin
            ? `Diurutkan menurut jarak garis lurus ${locationSource === "gps" ? "dari lokasimu" : locationSource === "pin" ? "dari titik pilihan" : `dari pusat ${area}`}`
            : "Diurutkan menurut jadwal terdekat"}
        </p>
      </div>

      {catalog.incompleteAvailability && <p role="status" className="mt-3 text-sm">Jadwal beberapa tempat belum dapat diperiksa.</p>}
      {catalog.unavailable ? (
        <p role="alert" className="mt-5">Katalog belum dapat dimuat. Coba lagi dalam beberapa saat.</p>
      ) : awaitingLocation ? (
        <p role="status" className="mt-5">Memuat tempat di sekitar lokasi pilihan.</p>
      ) : results.length ? (
        <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {results.map(business => (
            <LiveBusinessCard
              key={business.id}
              business={business}
              distance={origin ? distanceKm(origin.lat, origin.lng, business.lat, business.lng) : undefined}
              saved={favorites.includes(business.id)}
              signedIn={signedIn}
            />
          ))}
        </div>
      ) : (
        <div className="mt-5 rounded-[24px] border border-dashed border-[#E7B8A2] bg-white p-8">
          <h2 className="text-xl font-extrabold">{!catalog.emptyCatalog ? "Belum ada tempat yang cocok" : "Tempat terverifikasi segera hadir"}</h2>
          <p className="mt-2 max-w-lg text-muted">
            {!catalog.emptyCatalog
              ? "Coba area, harga, atau hari lain. Toko baru hanya muncul setelah diverifikasi oleh BookedIn."
              : "Kami sedang meninjau usaha pertama. Punya usaha kecantikan? Daftarkan usahamu agar dapat ditemukan pelanggan."}
          </p>
          {!catalog.emptyCatalog ? (
            <button type="button" onClick={resetAll} className="btn-outline mt-5">Reset semua filter</button>
          ) : (
            <Link href="/seller/start" className="btn-outline mt-5">Daftarkan usaha</Link>
          )}
        </div>
      )}
      {!catalog.unavailable && catalog.pages > 1 && <nav aria-label="Halaman katalog" className="mt-6 flex items-center justify-between gap-3">
        {catalog.page > 1 ? <Link className="btn-outline" href={catalogLink(catalog.page - 1)}>Sebelumnya</Link> : <span />}
        <span className="text-sm">Halaman {catalog.page} dari {catalog.pages}</span>
        {catalog.page < catalog.pages ? <Link className="btn-outline" href={catalogLink(catalog.page + 1)}>Berikutnya</Link> : <span />}
      </nav>}
    </main>
  );
}

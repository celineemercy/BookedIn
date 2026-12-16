"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { LocateFixed, MapPin, RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";
import { LiveBusinessCard } from "@/components/LiveBusinessCard";
import { CATEGORIES, JAKARTA_AREAS, type LiveBusiness } from "@/lib/live-types";
import { distanceKm } from "@/lib/data";
import { addJakartaDays, jakartaDate } from "@/lib/scheduling";
import { trackProductEvent } from "@/lib/analytics";

const MapPinPicker = dynamic(() => import("@/components/MapPinPicker").then(module => module.MapPinPicker), { ssr: false });

export default function ExploreView({ businesses, favorites, signedIn }: { businesses: LiveBusiness[]; favorites: string[]; signedIn: boolean }) {
  const params = useSearchParams();
  const [search, setSearch] = useState(params.get("q") || "");
  const [category, setCategory] = useState(params.get("category") || "");
  const [area, setArea] = useState(params.get("area") || "");
  const [maxPrice, setMaxPrice] = useState(Number(params.get("price") || 0));
  const [day, setDay] = useState(params.get("day") || "");
  const [gps, setGps] = useState<{ lat: number; lng: number } | null>(null);
  const [locationSource, setLocationSource] = useState<"gps" | "pin" | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [mapPoint, setMapPoint] = useState({ lat: -6.2088, lng: 106.8456 });
  const [locationError, setLocationError] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Sync URL cleanly without triggering full Next.js server navigation
  useEffect(() => {
    const next = new URLSearchParams();
    if (search.trim()) next.set("q", search.trim());
    if (category) next.set("category", category);
    if (area) next.set("area", area);
    if (maxPrice) next.set("price", String(maxPrice));
    if (day) next.set("day", day);
    const qs = next.toString();
    const target = `/explore${qs ? `?${qs}` : ""}`;
    if (typeof window !== "undefined" && window.location.pathname + window.location.search !== target) {
      window.history.replaceState(null, "", target);
    }
  }, [search, category, area, maxPrice, day]);

  const query = search.trim().toLowerCase();
  const today = jakartaDate();
  const date = day === "today" ? today : day === "tomorrow" ? addJakartaDays(today, 1) : "";
  const areaPoint = JAKARTA_AREAS.find(item => item.name === area);
  const origin = gps || areaPoint;

  const results = useMemo(() => businesses.filter(business => {
    const services = business.services?.filter(item => item.active) || [];
    const searchable = `${business.name} ${business.category} ${business.area} ${services.map(item => item.name).join(" ")}`.toLowerCase();
    const minPrice = services.length ? Math.min(...services.map(item => item.price_idr)) : Infinity;
    return (!category || business.category === category) && (!query || searchable.includes(query)) && (!maxPrice || minPrice <= maxPrice) && (!date || business.available_days?.includes(date));
  }).sort((a, b) => origin
    ? distanceKm(origin.lat, origin.lng, a.lat, a.lng) - distanceKm(origin.lat, origin.lng, b.lat, b.lng)
    : (a.next_available || "z").localeCompare(b.next_available || "z")), [businesses, category, query, maxPrice, date, origin]);

  const hasActiveFilters = Boolean(query || category || area || maxPrice || day || gps);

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
        <p className="font-extrabold">{results.length} tempat ditemukan</p>
        <p className="text-xs text-muted">
          {origin
            ? `Diurutkan menurut jarak garis lurus ${locationSource === "gps" ? "dari lokasimu" : locationSource === "pin" ? "dari titik pilihan" : `dari pusat ${area}`}`
            : "Diurutkan menurut jadwal terdekat"}
        </p>
      </div>

      {results.length ? (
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
          <h2 className="text-xl font-extrabold">{businesses.length ? "Belum ada tempat yang cocok" : "Tempat terverifikasi segera hadir"}</h2>
          <p className="mt-2 max-w-lg text-muted">
            {businesses.length
              ? "Coba area, harga, atau hari lain. Toko baru hanya muncul setelah diverifikasi oleh BookedIn."
              : "Kami sedang meninjau usaha pertama. Punya usaha kecantikan? Daftarkan usahamu agar dapat ditemukan pelanggan."}
          </p>
          {businesses.length ? (
            <button type="button" onClick={resetAll} className="btn-outline mt-5">Reset semua filter</button>
          ) : (
            <Link href="/seller/start" className="btn-outline mt-5">Daftarkan usaha</Link>
          )}
        </div>
      )}
    </main>
  );
}

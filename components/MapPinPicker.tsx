"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import { Search } from "lucide-react";

type Point = { lat: number; lng: number };

export function MapPinPicker({ value, onChange, compact = false }: { value: Point; onChange: (point: Point) => void; compact?: boolean }) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const marker = useRef<Leaflet.Marker | null>(null);
  const [address, setAddress] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!container.current || map.current) return;
    let active = true;
    import("leaflet")
      .then((module) => {
        if (!active || !container.current) return;
        const L = module.default;
        const instance = L.map(container.current, { zoomControl: true }).setView([value.lat, value.lng], 13);
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap contributors",
          maxZoom: 19,
        }).addTo(instance);

        const pinIcon = L.divIcon({
          className: "",
          html: `<div style="width:24px;height:24px;border-radius:9999px;background:#F36B45;border:3px solid #ffffff;box-shadow:0 3px 10px rgba(0,0,0,0.28);"></div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        });

        const pin = L.marker([value.lat, value.lng], { icon: pinIcon, draggable: true }).addTo(instance);
        instance.on("click", (event: Leaflet.LeafletMouseEvent) => {
          pin.setLatLng(event.latlng);
          onChange({ lat: Number(event.latlng.lat.toFixed(6)), lng: Number(event.latlng.lng.toFixed(6)) });
        });
        pin.on("dragend", () => {
          const point = pin.getLatLng();
          onChange({ lat: Number(point.lat.toFixed(6)), lng: Number(point.lng.toFixed(6)) });
        });

        map.current = instance;
        marker.current = pin;
      })
      .catch(() => setError("Peta gagal dimuat. Masukkan koordinat secara manual."));

    return () => {
      active = false;
      map.current?.remove();
      map.current = null;
      marker.current = null;
    };
    // The map is created once; coordinate updates are synced by the next effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!Number.isFinite(value.lat) || !Number.isFinite(value.lng)) return;
    marker.current?.setLatLng([value.lat, value.lng]);
    map.current?.panTo([value.lat, value.lng]);
  }, [value.lat, value.lng]);

  const search = async () => {
    if (!address.trim()) return;
    setLoading(true);
    setError("");
    try {
      const url = new URL("https://nominatim.openstreetmap.org/search");
      url.searchParams.set("q", address.trim());
      url.searchParams.set("countrycodes", "id");
      url.searchParams.set("format", "jsonv2");
      url.searchParams.set("limit", "1");
      const response = await fetch(url, { headers: { Accept: "application/json" } });
      const results = await response.json();
      const first = Array.isArray(results) ? results[0] : null;
      if (!response.ok || !first?.lat || !first?.lon) {
        throw new Error("Alamat tidak ditemukan. Geser pin pada peta atau isi koordinat.");
      }
      const next = { lat: Number(Number(first.lat).toFixed(6)), lng: Number(Number(first.lon).toFixed(6)) };
      onChange(next);
      map.current?.setView([next.lat, next.lng], 15);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Pencarian lokasi gagal.");
    }
    setLoading(false);
  };

  return (
    <div className="space-y-3">
      <div role="search" className="flex gap-2">
        <label className="flex flex-1 items-center gap-2 rounded-xl border border-[#E8D8CF] bg-white px-3">
          <Search size={17} className="text-accentText" />
          <span className="sr-only">Cari alamat di peta</span>
          <input
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                search();
              }
            }}
            placeholder="Cari jalan atau area (OpenStreetMap)"
            className="w-full py-3 outline-none"
          />
        </label>
        <button type="button" onClick={search} disabled={loading} className="btn-outline !min-h-10 !px-4 text-sm">
          {loading ? "Mencari..." : "Cari"}
        </button>
      </div>
      <div
        ref={container}
        role="application"
        aria-label="Peta OpenStreetMap untuk memilih titik lokasi"
        className={`${compact ? "h-64" : "h-80"} z-0 overflow-hidden rounded-2xl border border-[#E8D8CF] bg-[#FFF0E8]`}
      />
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="pin-lat" className="label">Lintang</label>
          <input
            id="pin-lat"
            type="number"
            step="any"
            value={value.lat}
            onChange={(event) => onChange({ ...value, lat: Number(event.target.value) })}
            className="field"
          />
        </div>
        <div>
          <label htmlFor="pin-lng" className="label">Bujur</label>
          <input
            id="pin-lng"
            type="number"
            step="any"
            value={value.lng}
            onChange={(event) => onChange({ ...value, lng: Number(event.target.value) })}
            className="field"
          />
        </div>
      </div>
      {error && <p role="alert" className="text-sm font-semibold text-accentText">{error}</p>}
      <p className="text-xs text-muted">Klik titik di peta OpenStreetMap atau geser pin agar jarak yang ditampilkan akurat.</p>
    </div>
  );
}

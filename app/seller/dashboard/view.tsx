"use client";

import Link from "next/link";
import Image from "next/image";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { ArrowRight, CalendarDays, Check, ImagePlus, MapPin } from "lucide-react";
import { changeBookingStatus } from "@/app/actions/booking";
import { saveBusinessBasics, saveService, saveWeeklyHours, setDateClosure, submitBusinessForReview } from "@/app/actions/business";
import { uploadBusinessPhoto } from "@/lib/upload-business-photo";
import { CATEGORIES, JAKARTA_AREAS, type Category, type LiveBooking, type LiveBusiness, type LiveService } from "@/lib/live-types";
import { formatJakartaDateTime, type DateBlock, type WeeklyHour } from "@/lib/scheduling";
import { rupiah } from "@/lib/data";
import { trackProductEvent } from "@/lib/analytics";
import { Toast, type ToastState } from "@/components/Toast";
import { isManagedBusinessPhoto } from "@/lib/business-photo";

const MapPinPicker = dynamic(() => import("@/components/MapPinPicker").then(module => module.MapPinPicker), { ssr: false });
const days = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const labels: Record<string, string> = { pending: "Menunggu", accepted: "Dikonfirmasi", declined: "Ditolak", expired: "Kedaluwarsa", cancelled_by_customer: "Dibatalkan pelanggan", cancelled_by_seller: "Dibatalkan tempat", completed: "Selesai" };

export default function DashboardView({ business, services, hours, blocks, bookings, nowMs }: { business: LiveBusiness; services: LiveService[]; hours: WeeklyHour[]; blocks: DateBlock[]; bookings: LiveBooking[]; nowMs: number }) {
  const router = useRouter();
  const [tab, setTab] = useState<"bookings" | "profile" | "services" | "hours">("bookings");
  const [toast, setToast] = useState<ToastState>(null);
  const [submitting, startSubmission] = useTransition();
  const pendingCount = bookings.filter(item => item.status === "pending").length;
  const upcoming = bookings.filter(item => item.status === "accepted" && new Date(item.starts_at).getTime() >= nowMs).length;

  const notify = (text: string, tone: "success" | "error" = "success") => setToast({ text, tone });

  return (
    <main className="container-page min-h-[70vh] py-9 md:py-14">
      <Toast toast={toast} onClose={() => setToast(null)} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Dashboard pemilik</p>
          <h1 className="mt-2 text-3xl font-extrabold md:text-4xl">{business.name}</h1>
          <p className="mt-2 text-sm text-muted">Tanggapi permintaan dan jaga informasi tokomu tetap akurat. Satu akun mengelola satu toko.</p>
        </div>
        {business.status === "published" && (
          <Link href={`/business/${business.slug}`} className="btn-primary text-sm">
            Lihat toko <ArrowRight size={16} />
          </Link>
        )}
      </div>

      <div className="mt-7">
        <div className={`inline-flex items-center rounded-2xl px-5 py-3 text-sm font-extrabold ${business.status === "published" ? "bg-[#E6F6ED] text-[#17643A]" : "bg-[#FFF0E8] text-[#A54D2C]"}`}>
          Status: {business.status === "published" ? "Tayang" : business.status === "pending_review" ? "Menunggu peninjauan" : business.status === "rejected" ? "Perlu diperbaiki" : "Draft"}
        </div>
      </div>

      {business.rejection_reason && <p className="mt-4 rounded-xl bg-[#FFE5DC] p-4 text-sm font-semibold text-[#963C25]">Catatan peninjau: {business.rejection_reason}</p>}

      {(business.status === "draft" || business.status === "rejected") && (
        <div className="card mt-4 flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <h2 className="font-extrabold">Siap diajukan?</h2>
            <p className="mt-1 text-sm text-muted">Lengkapi foto, layanan aktif, dan jam buka. Setelah dikirim, admin akan meninjau profil tokomu.</p>
          </div>
          <button
            disabled={submitting}
            onClick={() => startSubmission(async () => {
              const result = await submitBusinessForReview(business.id);
              notify(result.ok ? "Toko dikirim untuk ditinjau." : result.error, result.ok ? "success" : "error");
              if (result.ok) router.refresh();
            })}
            className="btn-primary text-sm"
          >
            {submitting ? "Mengirim..." : "Kirim untuk ditinjau"} <ArrowRight size={16} />
          </button>
        </div>
      )}

      <div className="mt-5 grid grid-cols-2 gap-3 sm:max-w-lg">
        <div className="card p-4"><small className="text-muted">Perlu ditanggapi</small><strong className="mt-1 block text-3xl text-accentText">{pendingCount}</strong></div>
        <div className="card p-4"><small className="text-muted">Jadwal mendatang</small><strong className="mt-1 block text-3xl text-accentText">{upcoming}</strong></div>
      </div>

      <nav aria-label="Bagian dashboard" className="mt-7 flex gap-2 overflow-x-auto border-b border-[#E8D8CF] pb-3">
        {([
          { id: "bookings", label: `Booking (${pendingCount})` },
          { id: "profile", label: "Profil toko" },
          { id: "services", label: "Layanan" },
          { id: "hours", label: "Jam buka" },
        ] as const).map(item => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-bold ${tab === item.id ? "bg-accentText text-white" : "hover:bg-[#FFF0E8]"}`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {tab === "bookings" && (
        <section className="mt-7">
          <h2 className="text-xl font-extrabold">Permintaan dan jadwal</h2>
          <p className="mt-2 text-sm text-muted">Konfirmasi atau tolak permintaan sebelum batas waktunya. Satu layanan memakai satu kalender toko.</p>
          {bookings.length ? (
            <div className="mt-4 space-y-3">
              {[...bookings]
                .sort((a, b) => Number(a.status !== "pending") - Number(b.status !== "pending") || a.starts_at.localeCompare(b.starts_at))
                .map(item => <SellerBookingRow key={item.id} booking={item} onNotify={notify} nowMs={nowMs} />)}
            </div>
          ) : (
            <div className="card mt-4 p-10 text-center">
              <CalendarDays size={34} className="mx-auto text-accentText" />
              <h3 className="mt-4 font-extrabold">Belum ada booking</h3>
              <p className="mt-2 text-sm text-muted">Permintaan pelanggan akan tampil di sini.</p>
            </div>
          )}
        </section>
      )}
      {tab === "profile" && (
        <>
          <ProfileEditor business={business} onNotify={notify} />
          <GalleryEditor business={business} onNotify={notify} />
        </>
      )}
      {tab === "services" && (
        <section className="mt-7">
          <h2 className="text-xl font-extrabold">Layanan dan harga</h2>
          <p className="mt-2 text-sm text-muted">Perubahan layanan tidak mengubah rincian booking yang sudah dibuat.</p>
          <div className="mt-4 space-y-3">
            {services.map(item => <ServiceEditor key={item.id} item={item} businessId={business.id} onNotify={notify} />)}
            <ServiceEditor businessId={business.id} onNotify={notify} />
          </div>
        </section>
      )}
      {tab === "hours" && <HoursEditor businessId={business.id} hours={hours} blocks={blocks} onNotify={notify} />}
    </main>
  );
}

function SellerBookingRow({ booking, onNotify, nowMs }: { booking: LiveBooking; onNotify: (text: string, tone?: "success" | "error") => void; nowMs: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [cancelling, setCancelling] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

  const act = (action: "accept" | "decline" | "cancel_seller" | "complete", reason = "") => {
    startTransition(async () => {
      const result = await changeBookingStatus({ bookingId: booking.id, action, reason });
      onNotify(result.ok ? "Status booking diperbarui." : result.error, result.ok ? "success" : "error");
      if (result.ok) {
        setCancelling(false);
        setCancelReason("");
        trackProductEvent("seller_responded");
        router.refresh();
      }
    });
  };

  const badgeClass =
    booking.status === "accepted"
      ? "bg-[#E6F6ED] text-[#17643A]"
      : booking.status === "pending"
      ? "bg-[#FFF0E8] text-[#A54D2C]"
      : booking.status === "completed"
      ? "bg-[#EBF4FF] text-[#1D4ED8]"
      : "bg-[#F3EEE9] text-muted";

  return (
    <article className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${badgeClass}`}>{labels[booking.status] || booking.status}</span>
          <h3 className="mt-3 font-extrabold">{booking.customer_name} · {booking.service_name}</h3>
          <p className="mt-1 text-sm text-muted">{formatJakartaDateTime(booking.starts_at)} · {rupiah(booking.price_idr)}</p>
          <p className="mt-1 text-sm text-muted">{booking.customer_email}{booking.customer_phone ? ` · ${booking.customer_phone}` : ""}</p>
          {booking.status === "pending" && <p className="mt-2 text-xs font-semibold text-accentText">Batas respons: {formatJakartaDateTime(booking.expires_at)}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {booking.status === "pending" && (
            <>
              <button disabled={pending} onClick={() => act("accept")} className="btn-primary !min-h-10 !px-4 text-sm">
                <Check size={16} /> {pending ? "Memproses..." : "Terima"}
              </button>
              <button disabled={pending} onClick={() => act("decline")} className="btn-outline !min-h-10 !px-4 text-sm">
                {pending ? "Memproses..." : "Tolak"}
              </button>
            </>
          )}
          {booking.status === "accepted" && !cancelling && (
            <>
              <button
                disabled={pending || new Date(booking.ends_at).getTime() > nowMs}
                title={new Date(booking.ends_at).getTime() > nowMs ? "Tersedia setelah jadwal kunjungan selesai" : undefined}
                onClick={() => act("complete")}
                className="btn-primary !min-h-10 !px-4 text-sm"
              >
                {pending ? "Memproses..." : "Selesai"}
              </button>
              <button disabled={pending} onClick={() => setCancelling(true)} className="btn-outline !min-h-10 !px-4 text-sm">
                Batalkan
              </button>
            </>
          )}
        </div>
      </div>

      {cancelling && (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-[#F0B6A4] bg-[#FFF5F2] p-3.5">
          <input
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Tulis alasan pembatalan untuk pelanggan..."
            className="field !min-h-10 flex-1 bg-white text-sm"
          />
          <button
            type="button"
            disabled={pending || cancelReason.trim().length < 3}
            onClick={() => act("cancel_seller", cancelReason.trim())}
            className="btn-primary !min-h-10 !px-4 text-sm"
          >
            {pending ? "Membatalkan..." : "Konfirmasi batalkan"}
          </button>
          <button type="button" onClick={() => { setCancelling(false); setCancelReason(""); }} className="btn-outline !min-h-10 !px-3.5 text-sm">
            Batal
          </button>
        </div>
      )}
    </article>
  );
}

function ProfileEditor({ business, onNotify }: { business: LiveBusiness; onNotify: (text: string, tone?: "success" | "error") => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState(business.name);
  const [category, setCategory] = useState<Category>(business.category);
  const [area, setArea] = useState(business.area);
  const [address, setAddress] = useState(business.address);
  const [phone, setPhone] = useState(business.contact_phone);
  const [description, setDescription] = useState(business.description);
  const [point, setPoint] = useState({ lat: business.lat, lng: business.lng });
  const [photo, setPhoto] = useState<File | null>(null);
  const previewUrl = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  return (
    <section className="card mt-7 max-w-3xl p-6">
      <h2 className="text-xl font-extrabold">Profil toko</h2>
      <p className="mt-2 text-sm text-muted">Perubahan nama, lokasi, kategori, atau foto akan ditinjau ulang sebelum tampil publik.</p>
      <form
        onSubmit={event => {
          event.preventDefault();
          startTransition(async () => {
            const result = await saveBusinessBasics({ businessId: business.id, name, category, area, address, contactPhone: phone, description, lat: point.lat, lng: point.lng });
            onNotify(result.ok ? "Profil tersimpan. Perubahan sensitif menunggu peninjauan." : result.error, result.ok ? "success" : "error");
            if (result.ok) router.refresh();
          });
        }}
        className="mt-6 space-y-4"
      >
        <div><label className="label" htmlFor="edit-name">Nama usaha</label><input id="edit-name" className="field" value={name} onChange={event => setName(event.target.value)} required /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="label" htmlFor="edit-category">Kategori</label><select id="edit-category" className="field" value={category} onChange={event => setCategory(event.target.value as Category)}>{CATEGORIES.map(item => <option key={item}>{item}</option>)}</select></div>
          <div><label className="label" htmlFor="edit-area">Area</label><select id="edit-area" className="field" value={area} onChange={event => setArea(event.target.value)}>{JAKARTA_AREAS.map(item => <option key={item.name}>{item.name}</option>)}</select></div>
        </div>
        <div><label className="label" htmlFor="edit-address">Alamat</label><input id="edit-address" className="field" value={address} onChange={event => setAddress(event.target.value)} required /></div>
        <div><label className="label" htmlFor="edit-phone">Kontak toko</label><input id="edit-phone" className="field" value={phone} onChange={event => setPhone(event.target.value)} required /></div>
        <div><label className="label" htmlFor="edit-description">Deskripsi</label><textarea id="edit-description" className="field min-h-28" value={description} onChange={event => setDescription(event.target.value)} required /></div>
        <div><p className="label flex items-center gap-2"><MapPin size={16} /> Titik lokasi</p><MapPinPicker value={point} onChange={setPoint} compact /></div>
        <button disabled={pending} className="btn-primary" type="submit">{pending ? "Menyimpan..." : "Simpan profil"}</button>
      </form>

      <div className="mt-7 border-t border-[#EBDCD3] pt-6">
        <label className="label flex items-center gap-2" htmlFor="edit-photo"><ImagePlus size={16} /> Foto utama toko</label>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <div className="relative h-28 w-44 overflow-hidden rounded-2xl border border-[#EBDCD3] bg-[#FFF0E8]">
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={previewUrl} alt="Preview foto baru" className="h-full w-full object-cover" />
            ) : business.cover_url ? (
              <Image src={business.cover_url} unoptimized={isManagedBusinessPhoto(business.cover_url)} alt={`Foto ${business.name}`} fill sizes="176px" className="object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-muted">Belum ada foto</div>
            )}
          </div>
          <div className="space-y-3">
            <input id="edit-photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={event => setPhoto(event.target.files?.[0] || null)} className="block text-sm" />
            <button
              type="button"
              disabled={!photo || pending}
              onClick={() => {
                if (!photo) return;
                startTransition(async () => {
                  const result = await uploadBusinessPhoto(business.id, photo);
                  onNotify(result.ok ? "Foto utama dikirim untuk ditinjau." : result.error, result.ok ? "success" : "error");
                  if (result.ok) { setPhoto(null); router.refresh(); }
                });
              }}
              className="btn-outline !min-h-10 text-sm"
            >
              {pending ? "Mengunggah..." : "Unggah foto utama"}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function GalleryEditor({ business, onNotify }: { business: LiveBusiness; onNotify: (text: string, tone?: "success" | "error") => void }) {
  const router = useRouter();
  const [photo, setPhoto] = useState<File | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <section className="card mt-4 max-w-3xl p-6">
      <h2 className="text-xl font-extrabold">Galeri tempat</h2>
      <p className="mt-2 text-sm text-muted">Tambahkan hingga lima foto asli tempat atau hasil layanan. Foto baru akan ditinjau sebelum toko kembali tayang.</p>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {business.gallery_urls.map((url, index) => (
          <div key={url} className="relative aspect-[4/3] overflow-hidden rounded-xl bg-[#FFF0E8]">
            <Image src={url} unoptimized={isManagedBusinessPhoto(url)} alt={`Foto galeri ${index + 1} ${business.name}`} fill sizes="(max-width: 640px) 45vw, 220px" className="object-cover" />
          </div>
        ))}
      </div>
      <label className="label mt-5" htmlFor="gallery-photo">Foto tambahan</label>
      <input id="gallery-photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={event => setPhoto(event.target.files?.[0] || null)} className="block text-sm" />
      <button
        type="button"
        disabled={!photo || pending || business.gallery_urls.length >= 5}
        onClick={() => {
          if (!photo) return;
          startTransition(async () => {
            const result = await uploadBusinessPhoto(business.id, photo, "gallery");
            onNotify(result.ok ? "Foto galeri dikirim untuk ditinjau." : result.error, result.ok ? "success" : "error");
            if (result.ok) { setPhoto(null); router.refresh(); }
          });
        }}
        className="btn-outline mt-4 !min-h-10 text-sm"
      >
        {pending ? "Mengunggah..." : "Unggah ke galeri"}
      </button>
    </section>
  );
}

function ServiceEditor({ item, businessId, onNotify }: { item?: LiveService; businessId: string; onNotify: (text: string, tone?: "success" | "error") => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState(item?.name || "");
  const [price, setPrice] = useState(String(item?.price_idr || ""));
  const [duration, setDuration] = useState(String(item?.duration_minutes || 60));
  const [active, setActive] = useState(item?.active ?? true);

  return (
    <form
      onSubmit={event => {
        event.preventDefault();
        startTransition(async () => {
          const result = await saveService({ businessId, serviceId: item?.id, name, priceIdr: Number(price), durationMinutes: Number(duration), active });
          onNotify(result.ok ? (item ? "Layanan diperbarui." : "Layanan baru ditambahkan.") : result.error, result.ok ? "success" : "error");
          if (result.ok) {
            if (!item) { setName(""); setPrice(""); setDuration("60"); }
            router.refresh();
          }
        });
      }}
      className="card grid gap-3 p-5 sm:grid-cols-[1fr_130px_110px_auto]"
    >
      <div><label className="label" htmlFor={`service-${item?.id || "new"}`}>{item ? "Nama layanan" : "Tambah layanan baru"}</label><input id={`service-${item?.id || "new"}`} className="field" value={name} onChange={event => setName(event.target.value)} placeholder="Contoh: Creambath Herbal" required /></div>
      <div><label className="label" htmlFor={`price-${item?.id || "new"}`}>Harga (Rp)</label><input id={`price-${item?.id || "new"}`} className="field" type="number" min="1000" value={price} onChange={event => setPrice(event.target.value)} required /></div>
      <div><label className="label" htmlFor={`duration-${item?.id || "new"}`}>Menit</label><input id={`duration-${item?.id || "new"}`} className="field" type="number" min="15" max="480" step="15" value={duration} onChange={event => setDuration(event.target.value)} required /></div>
      <div className="flex items-end gap-2"><button disabled={pending} type="submit" className="btn-primary !px-4">{pending ? "Menyimpan..." : item ? "Simpan" : "Tambah"}</button></div>
      {item && <label className="flex items-center gap-2 text-xs font-semibold sm:col-span-4"><input type="checkbox" checked={active} onChange={event => setActive(event.target.checked)} /> Layanan aktif</label>}
    </form>
  );
}

function HoursEditor({ businessId, hours: initial, blocks, onNotify }: { businessId: string; hours: WeeklyHour[]; blocks: DateBlock[]; onNotify: (text: string, tone?: "success" | "error") => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [hours, setHours] = useState(days.map((_, day) => { const item = initial.find(row => row.day_of_week === day); return { day, open: item?.opens_at?.slice(0, 5) || null, close: item?.closes_at?.slice(0, 5) || null }; }));
  const [blockDate, setBlockDate] = useState("");
  return (
    <section className="card mt-7 max-w-3xl p-6">
      <h2 className="text-xl font-extrabold">Jam buka dan hari tutup</h2>
      <p className="mt-2 text-sm text-muted">Perubahan yang bertabrakan dengan booking aktif akan ditolak.</p>
      <div className="mt-6 space-y-3">
        {hours.map(item => (
          <div key={item.day} className="grid grid-cols-[75px_40px_1fr_1fr] items-center gap-2 sm:grid-cols-[100px_90px_1fr_1fr]">
            <strong className="text-sm">{days[item.day]}</strong>
            <label className="flex items-center gap-1 text-xs">
              <input type="checkbox" checked={!!item.open} onChange={event => setHours(hours.map(row => row.day === item.day ? { ...row, open: event.target.checked ? "09:00" : null, close: event.target.checked ? "18:00" : null } : row))} />
              <span className="hidden sm:inline">Buka</span>
            </label>
            <input aria-label={`Buka ${days[item.day]}`} type="time" step="900" disabled={!item.open} value={item.open || ""} onChange={event => setHours(hours.map(row => row.day === item.day ? { ...row, open: event.target.value } : row))} className="field !min-h-10 !px-2" />
            <input aria-label={`Tutup ${days[item.day]}`} type="time" step="900" disabled={!item.open} value={item.close || ""} onChange={event => setHours(hours.map(row => row.day === item.day ? { ...row, close: event.target.value } : row))} className="field !min-h-10 !px-2" />
          </div>
        ))}
      </div>
      <button
        disabled={pending}
        onClick={() => startTransition(async () => {
          const result = await saveWeeklyHours(businessId, hours);
          onNotify(result.ok ? "Jam buka tersimpan." : result.error, result.ok ? "success" : "error");
          if (result.ok) router.refresh();
        })}
        className="btn-primary mt-6"
      >
        {pending ? "Menyimpan..." : "Simpan jam buka"}
      </button>
      <div className="mt-8 border-t border-[#EBDCD3] pt-6">
        <h3 className="font-extrabold">Tanggal tutup khusus</h3>
        <div className="mt-4 flex flex-wrap gap-2">
          <input aria-label="Tanggal tutup" type="date" min={new Date().toISOString().slice(0, 10)} value={blockDate} onChange={event => setBlockDate(event.target.value)} className="field max-w-xs" />
          <button
            disabled={!blockDate || pending}
            onClick={() => startTransition(async () => {
              const result = await setDateClosure(businessId, blockDate, true);
              onNotify(result.ok ? "Tanggal ditutup." : result.error, result.ok ? "success" : "error");
              if (result.ok) { setBlockDate(""); router.refresh(); }
            })}
            className="btn-outline"
          >
            {pending ? "Menyimpan..." : "Tutup tanggal"}
          </button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {blocks.map(item => (
            <button
              key={item.blocked_date}
              disabled={pending}
              onClick={() => startTransition(async () => {
                const result = await setDateClosure(businessId, item.blocked_date, false);
                onNotify(result.ok ? "Tanggal dibuka kembali." : result.error, result.ok ? "success" : "error");
                if (result.ok) router.refresh();
              })}
              className="rounded-full bg-[#FFF0E8] px-3 py-2 text-xs font-bold text-accentText"
            >
              {item.blocked_date} ×
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

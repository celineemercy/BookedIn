"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Check, Clock3, ExternalLink, Eye, MapPin, Phone, ShieldCheck, Store, TrendingUp, X } from "lucide-react";
import { moderateBusiness } from "@/app/actions/business";
import { moderateReview } from "@/app/actions/account";
import type { LiveBooking, LiveBusiness, LiveService } from "@/lib/live-types";
import { rupiah } from "@/lib/data";
import { formatJakartaDateTime } from "@/lib/scheduling";
import { Toast, type ToastState } from "@/components/Toast";
import { isManagedBusinessPhoto } from "@/lib/business-photo";

type AdminBusiness = LiveBusiness & { services: LiveService[] };
export type ReportedReview = {
  id: string;
  rating: number;
  body: string;
  businesses: { name: string } | null;
  reports: { id: string; reason: string }[];
};

const businessStatusLabel: Record<string, { label: string; cls: string }> = {
  published: { label: "Tayang", cls: "bg-[#E6F6ED] text-[#17643A]" },
  pending_review: { label: "Menunggu", cls: "bg-[#FFF0E8] text-[#A54D2C]" },
  rejected: { label: "Ditolak", cls: "bg-[#FFE5DC] text-[#963C25]" },
  draft: { label: "Draft", cls: "bg-[#F3EEE9] text-muted" },
};

const bookingStatusLabel: Record<string, { label: string; cls: string }> = {
  pending: { label: "Menunggu", cls: "bg-[#FFF0E8] text-[#A54D2C]" },
  accepted: { label: "Dikonfirmasi", cls: "bg-[#E6F6ED] text-[#17643A]" },
  completed: { label: "Selesai", cls: "bg-[#EBF4FF] text-[#1D4ED8]" },
  declined: { label: "Ditolak", cls: "bg-[#F3EEE9] text-muted" },
  expired: { label: "Kedaluwarsa", cls: "bg-[#F3EEE9] text-muted" },
  cancelled_by_customer: { label: "Batal (Pembeli)", cls: "bg-[#F3EEE9] text-muted" },
  cancelled_by_seller: { label: "Batal (Toko)", cls: "bg-[#FFE5DC] text-[#963C25]" },
};

function monthKey(iso: string) {
  const d = new Date(iso);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit" }).format(d).slice(0, 7);
}

function monthLabel(key: string) {
  const [y, m] = key.split("-");
  return new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(new Date(Number(y), Number(m) - 1, 1));
}

export default function AdminView({
  businesses,
  reviews,
  bookings,
}: {
  businesses: AdminBusiness[];
  reviews: ReportedReview[];
  bookings: LiveBooking[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"pending" | "sellers" | "revenue" | "reviews">("pending");
  const [pending, startTransition] = useTransition();
  const [toast, setToast] = useState<ToastState>(null);
  const [previewItem, setPreviewItem] = useState<AdminBusiness | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const pendingBusinesses = useMemo(() => businesses.filter((b) => b.status === "pending_review"), [businesses]);
  const publishedCount = useMemo(() => businesses.filter((b) => b.status === "published").length, [businesses]);

  const currentMonth = useMemo(() => monthKey(new Date().toISOString()), []);

  const monthlyStats = useMemo(() => {
    const map = new Map<string, { month: string; totalCount: number; activeRevenue: number; completedRevenue: number }>();
    for (const b of bookings) {
      const key = monthKey(b.starts_at);
      const entry = map.get(key) || { month: key, totalCount: 0, activeRevenue: 0, completedRevenue: 0 };
      entry.totalCount += 1;
      if (b.status === "completed") {
        entry.completedRevenue += b.price_idr;
        entry.activeRevenue += b.price_idr;
      } else if (b.status === "accepted" || b.status === "pending") {
        entry.activeRevenue += b.price_idr;
      }
      map.set(key, entry);
    }
    return [...map.values()].sort((a, b) => b.month.localeCompare(a.month));
  }, [bookings]);

  const thisMonthStat = monthlyStats.find((m) => m.month === currentMonth);
  const maxMonthRevenue = Math.max(1, ...monthlyStats.map((m) => m.activeRevenue));

  const notify = (text: string, tone: "success" | "error" = "success") => setToast({ text, tone });

  const decide = (id: string, decision: "approve" | "reject", reason = "") => {
    startTransition(async () => {
      const result = await moderateBusiness(id, decision, reason, false);
      notify(
        result.ok
          ? decision === "approve"
            ? "Toko disetujui dan langsung tayang di katalog."
            : "Pengajuan ditolak dengan komentar."
          : result.error,
        result.ok ? "success" : "error"
      );
      if (result.ok) {
        setRejectingId(null);
        setRejectReason("");
        if (previewItem?.id === id) setPreviewItem(null);
        router.refresh();
      }
    });
  };

  return (
    <main className="container-page min-h-[70vh] py-9 md:py-14">
      <Toast toast={toast} onClose={() => setToast(null)} />

      <div className="flex items-center gap-3">
        <ShieldCheck size={30} className="text-accentText" />
        <div>
          <p className="eyebrow">Ruang operator</p>
          <h1 className="text-3xl font-extrabold">Dashboard Admin BookedIn</h1>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card p-4">
          <small className="text-muted">Penghasilan bulan ini</small>
          <strong className="mt-1 block text-2xl font-extrabold text-accentText">{rupiah(thisMonthStat?.activeRevenue || 0)}</strong>
          <small className="text-xs text-muted">Selesai: {rupiah(thisMonthStat?.completedRevenue || 0)}</small>
        </div>
        <div className="card p-4">
          <small className="text-muted">Total transaksi</small>
          <strong className="mt-1 block text-2xl font-extrabold text-ink">{bookings.length}</strong>
          <small className="text-xs text-muted">Bulan ini: {thisMonthStat?.totalCount || 0}</small>
        </div>
        <div className="card p-4">
          <small className="text-muted">Seller terdaftar</small>
          <strong className="mt-1 block text-2xl font-extrabold text-[#17643A]">{businesses.length}</strong>
          <small className="text-xs text-muted">Tayang publik: {publishedCount}</small>
        </div>
        <div className="card p-4">
          <small className="text-muted">Pengajuan menunggu</small>
          <strong className="mt-1 block text-2xl font-extrabold text-accentText">{pendingBusinesses.length}</strong>
          <small className="text-xs text-muted">Perlu peninjauan</small>
        </div>
      </div>

      {/* Navigation Tabs */}
      <nav aria-label="Bagian admin" className="mt-7 flex gap-2 overflow-x-auto border-b border-[#E8D8CF] pb-3">
        {([
          { id: "pending", label: `Pengajuan toko (${pendingBusinesses.length})` },
          { id: "sellers", label: `Semua seller (${businesses.length})` },
          { id: "revenue", label: `Transaksi & Penghasilan` },
          { id: "reviews", label: `Ulasan dilaporkan (${reviews.length})` },
        ] as const).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-bold ${tab === item.id ? "bg-accentText text-white" : "hover:bg-[#FFF0E8]"}`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {/* TAB 1: Pending Businesses */}
      {tab === "pending" && (
        <section className="mt-7">
          <h2 className="text-xl font-extrabold">Pengajuan toko ({pendingBusinesses.length})</h2>
          {pendingBusinesses.length ? (
            <div className="mt-4 grid gap-5 lg:grid-cols-2">
              {pendingBusinesses.map((item) => {
                const isRejecting = rejectingId === item.id;
                return (
                  <article key={item.id} className="card overflow-hidden">
                    <button
                      type="button"
                      onClick={() => { setPreviewItem(item); setRejectingId(null); setRejectReason(""); }}
                      className="group relative block h-48 w-full overflow-hidden bg-[#FFF0E8] text-left"
                    >
                      {item.cover_url ? (
                        <Image src={item.cover_url} unoptimized={isManagedBusinessPhoto(item.cover_url)} alt={`Foto ${item.name}`} fill sizes="(max-width: 1024px) 100vw, 50vw" className="object-cover transition duration-300 group-hover:scale-105" />
                      ) : (
                        <div className="flex h-full items-center justify-center text-sm text-muted">Belum ada foto utama</div>
                      )}
                      <span className="absolute left-4 top-4 rounded-full bg-paper/95 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-accentText">
                        {item.category} · {item.area}
                      </span>
                      <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-ink/80 px-3 py-1.5 text-xs font-bold text-white backdrop-blur">
                        <Eye size={14} /> Lihat preview
                      </span>
                    </button>

                    <div className="p-6">
                      <button
                        type="button"
                        onClick={() => { setPreviewItem(item); setRejectingId(null); setRejectReason(""); }}
                        className="text-left text-xl font-extrabold hover:text-accentText"
                      >
                        {item.name}
                      </button>
                      <p className="mt-2 text-sm text-muted">{item.address} · {item.contact_phone}</p>
                      <p className="mt-3 line-clamp-2 text-sm leading-6">{item.description}</p>

                      <div className="mt-4 rounded-xl bg-[#FFF3EB] p-3.5 text-sm">
                        {item.services?.map((service) => (
                          <p key={service.id} className="flex justify-between gap-2 py-0.5">
                            <span className="font-semibold">{service.name}</span>
                            <span className="whitespace-nowrap text-muted">{service.duration_minutes} mnt · {rupiah(service.price_idr)}</span>
                          </p>
                        ))}
                      </div>

                      <div className="mt-5 flex flex-wrap gap-2">
                        <button type="button" onClick={() => { setPreviewItem(item); setRejectingId(null); setRejectReason(""); }} className="btn-outline !min-h-10 text-sm">
                          <Eye size={16} /> Preview
                        </button>
                        <button type="button" disabled={pending} onClick={() => decide(item.id, "approve")} className="btn-primary !min-h-10 text-sm">
                          <Check size={16} /> {pending ? "Memproses..." : "Setujui"}
                        </button>
                        <button type="button" disabled={pending} onClick={() => { setRejectingId(isRejecting ? null : item.id); setRejectReason(""); }} className="btn-outline !min-h-10 text-sm text-[#963C25]">
                          <X size={16} /> Tolak
                        </button>
                      </div>

                      {isRejecting && (
                        <div className="mt-4 space-y-3 rounded-2xl border border-[#F0B6A4] bg-[#FFF5F2] p-4">
                          <label htmlFor={`reject-${item.id}`} className="block text-xs font-extrabold uppercase tracking-wider text-[#963C25]">
                            Komentar / alasan penolakan untuk pemilik usaha
                          </label>
                          <textarea
                            id={`reject-${item.id}`}
                            rows={3}
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            placeholder="Contoh: Foto utama kurang jelas, mohon unggah foto tampak depan toko dan lengkapi deskripsi."
                            className="field bg-white text-sm"
                          />
                          <div className="flex flex-wrap gap-2">
                            <button type="button" disabled={pending || rejectReason.trim().length < 5} onClick={() => decide(item.id, "reject", rejectReason.trim())} className="btn-primary !min-h-10 !bg-[#B53D20] text-sm">
                              {pending ? "Mengirim..." : "Kirim penolakan"}
                            </button>
                            <button type="button" onClick={() => { setRejectingId(null); setRejectReason(""); }} className="btn-outline !min-h-10 text-sm">
                              Batal
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="card mt-4 p-6 text-muted">Tidak ada toko yang menunggu peninjauan.</p>
          )}
        </section>
      )}

      {/* TAB 2: All Registered Sellers */}
      {tab === "sellers" && (
        <section className="mt-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-xl font-extrabold"><Store size={20} className="text-accentText" /> Semua seller terdaftar ({businesses.length})</h2>
          </div>
          {businesses.length ? (
            <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {businesses.map((item) => {
                const st = businessStatusLabel[item.status] || { label: item.status, cls: "bg-[#F3EEE9] text-muted" };
                return (
                  <article key={item.id} className="card overflow-hidden">
                    <div className="relative h-36 bg-[#FFF0E8]">
                      {item.cover_url ? (
                        <Image src={item.cover_url} unoptimized={isManagedBusinessPhoto(item.cover_url)} alt={item.name} fill sizes="(max-width: 768px) 100vw, 33vw" className="object-cover" />
                      ) : (
                        <div className="flex h-full items-center justify-center text-xs text-muted">Tanpa foto</div>
                      )}
                      <span className={`absolute right-3 top-3 rounded-full px-2.5 py-1 text-xs font-extrabold ${st.cls}`}>{st.label}</span>
                    </div>
                    <div className="p-4">
                      <p className="text-xs font-bold uppercase tracking-wider text-accentText">{item.category} · {item.area}</p>
                      <h3 className="mt-1 font-extrabold">{item.name}</h3>
                      <p className="mt-1 line-clamp-1 text-xs text-muted">{item.address}</p>
                      <p className="mt-2 text-xs text-muted">{item.services?.length || 0} layanan · {item.contact_phone}</p>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <button type="button" onClick={() => setPreviewItem(item)} className="btn-outline !min-h-9 !px-3 text-xs">
                          <Eye size={14} /> Preview
                        </button>
                        {item.status === "published" && (
                          <Link href={`/business/${item.slug}`} className="btn-outline !min-h-9 !px-3 text-xs">
                            <ExternalLink size={14} /> Halaman toko
                          </Link>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="card mt-4 p-6 text-muted">Belum ada seller yang terdaftar.</p>
          )}
        </section>
      )}

      {/* TAB 3: Transactions & Monthly Revenue */}
      {tab === "revenue" && (
        <section className="mt-7 space-y-8">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-extrabold"><TrendingUp size={20} className="text-accentText" /> Penghasilan per bulan</h2>
            <p className="mt-1 text-sm text-muted">Total nilai transaksi booking aktif (menunggu, dikonfirmasi, dan selesai) per bulan.</p>
            {monthlyStats.length ? (
              <div className="card mt-4 divide-y divide-[#EBDCD3] p-5">
                {monthlyStats.map((m) => {
                  const pct = Math.max(6, Math.round((m.activeRevenue / maxMonthRevenue) * 100));
                  return (
                    <div key={m.month} className="py-3.5 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <strong className="font-extrabold">{monthLabel(m.month)}</strong>
                        <div className="text-right">
                          <strong className="text-accentText">{rupiah(m.activeRevenue)}</strong>
                          <span className="ml-2 text-xs text-muted">({m.totalCount} transaksi · selesai {rupiah(m.completedRevenue)})</span>
                        </div>
                      </div>
                      <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#FFF0E8]">
                        <div className="h-full rounded-full bg-accentText" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="card mt-4 p-6 text-muted">Belum ada transaksi yang tercatat.</p>
            )}
          </div>

          <div>
            <h2 className="text-xl font-extrabold">Daftar transaksi ({bookings.length})</h2>
            {bookings.length ? (
              <div className="mt-4 space-y-3">
                {bookings.map((b) => {
                  const st = bookingStatusLabel[b.status] || { label: b.status, cls: "bg-[#F3EEE9] text-muted" };
                  return (
                    <article key={b.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${st.cls}`}>{st.label}</span>
                          <strong className="text-sm">{b.businesses?.name || "Toko"}</strong>
                        </div>
                        <p className="mt-1 text-sm font-semibold">{b.service_name} · {b.customer_name}</p>
                        <p className="mt-0.5 text-xs text-muted">{formatJakartaDateTime(b.starts_at)} · {b.customer_email}</p>
                      </div>
                      <strong className="text-base text-accentText">{rupiah(b.price_idr)}</strong>
                    </article>
                  );
                })}
              </div>
            ) : (
              <p className="card mt-4 p-6 text-muted">Belum ada transaksi booking.</p>
            )}
          </div>
        </section>
      )}

      {/* TAB 4: Reported Reviews */}
      {tab === "reviews" && (
        <section className="mt-7">
          <h2 className="text-xl font-extrabold">Ulasan dilaporkan ({reviews.length})</h2>
          {reviews.length ? (
            <div className="mt-4 space-y-3">
              {reviews.map((item) => (
                <article key={item.id} className="card flex flex-wrap items-start justify-between gap-4 p-5">
                  <div>
                    <strong>{item.businesses?.name} · {item.rating}/5</strong>
                    <p className="mt-2 text-sm">{item.body || "Tanpa komentar"}</p>
                    <ul className="mt-2 space-y-1 text-xs text-accentText">
                      {item.reports.map(report => <li key={report.id}>{report.reason}</li>)}
                    </ul>
                  </div>
                  <div className="flex gap-2">
                    <button
                      disabled={pending}
                      onClick={() => startTransition(async () => {
                        const result = await moderateReview(item.id, true);
                        notify(result.ok ? "Ulasan disembunyikan." : result.error, result.ok ? "success" : "error");
                        if (result.ok) router.refresh();
                      })}
                      className="btn-primary !min-h-10 text-sm"
                    >
                      Sembunyikan
                    </button>
                    <button
                      disabled={pending}
                      onClick={() => startTransition(async () => {
                        const result = await moderateReview(item.id, false);
                        notify(result.ok ? "Laporan ditutup." : result.error, result.ok ? "success" : "error");
                        if (result.ok) router.refresh();
                      })}
                      className="btn-outline !min-h-10 text-sm"
                    >
                      Tutup laporan
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="card mt-4 p-6 text-muted">Tidak ada ulasan yang dilaporkan.</p>
          )}
        </section>
      )}

      {/* Preview Modal */}
      {previewItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewItem.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
          onClick={() => setPreviewItem(null)}
        >
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-[28px] bg-paper p-6 shadow-2xl md:p-8" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="rounded-full bg-[#FFF0E8] px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-accentText">
                  Preview · {previewItem.category} · {previewItem.area}
                </span>
                <h2 className="mt-3 text-2xl font-extrabold md:text-3xl">{previewItem.name}</h2>
              </div>
              <button type="button" onClick={() => setPreviewItem(null)} aria-label="Tutup preview" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E8D8CF] bg-white hover:bg-[#FFF0E8]">
                <X size={20} />
              </button>
            </div>

            {previewItem.cover_url && (
              <div className="relative mt-5 h-60 overflow-hidden rounded-2xl bg-[#FFF0E8] md:h-72">
                <Image src={previewItem.cover_url} unoptimized={isManagedBusinessPhoto(previewItem.cover_url)} alt={`Foto utama ${previewItem.name}`} fill sizes="(max-width: 768px) 100vw, 720px" className="object-cover" />
              </div>
            )}

            {previewItem.gallery_urls.length > 0 && (
              <div className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-5">
                {previewItem.gallery_urls.map((url, idx) => (
                  <a key={url} href={url} target="_blank" rel="noreferrer" className="relative aspect-[4/3] overflow-hidden rounded-xl border border-[#E8D8CF] bg-[#FFF0E8]">
                    <Image src={url} unoptimized={isManagedBusinessPhoto(url)} alt={`Galeri ${idx + 1}`} fill sizes="140px" className="object-cover" />
                  </a>
                ))}
              </div>
            )}

            <div className="mt-5 space-y-2 text-sm text-muted">
              <p className="flex items-start gap-2"><MapPin size={16} className="mt-0.5 shrink-0 text-accentText" /><span>{previewItem.address}</span></p>
              <p className="flex items-center gap-2"><Phone size={16} className="shrink-0 text-accentText" /><span>{previewItem.contact_phone}</span></p>
              <a
                href={`https://www.openstreetmap.org/?mlat=${previewItem.lat}&mlon=${previewItem.lng}#map=16/${previewItem.lat}/${previewItem.lng}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-accentText underline"
              >
                Lihat pin di OpenStreetMap ({previewItem.lat.toFixed(5)}, {previewItem.lng.toFixed(5)}) <ExternalLink size={13} />
              </a>
            </div>

            <p className="mt-4 text-sm leading-7">{previewItem.description}</p>

            <div className="mt-5">
              <h3 className="text-base font-extrabold">Daftar layanan ({previewItem.services?.length || 0})</h3>
              <div className="mt-2.5 space-y-2">
                {previewItem.services?.map((service) => (
                  <div key={service.id} className="flex items-center justify-between rounded-xl border border-[#EBDCD3] bg-white px-4 py-3 text-sm">
                    <div>
                      <strong className="block">{service.name}</strong>
                      <span className="flex items-center gap-1 text-xs text-muted"><Clock3 size={13} /> {service.duration_minutes} menit</span>
                    </div>
                    <strong className="text-accentText">{rupiah(service.price_idr)}</strong>
                  </div>
                ))}
              </div>
            </div>

            {previewItem.status === "pending_review" && (
              <div className="mt-6 border-t border-[#E8D8CF] pt-5">
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={pending} onClick={() => decide(previewItem.id, "approve")} className="btn-primary !min-h-10 text-sm">
                    <Check size={16} /> {pending ? "Memproses..." : "Setujui"}
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => { setRejectingId(rejectingId === previewItem.id ? null : previewItem.id); setRejectReason(""); }}
                    className="btn-outline !min-h-10 text-sm text-[#963C25]"
                  >
                    <X size={16} /> Tolak dengan komentar
                  </button>
                </div>

                {rejectingId === previewItem.id && (
                  <div className="mt-4 space-y-3 rounded-2xl border border-[#F0B6A4] bg-[#FFF5F2] p-4">
                    <label htmlFor="modal-reject-reason" className="block text-xs font-extrabold uppercase tracking-wider text-[#963C25]">
                      Komentar / alasan penolakan
                    </label>
                    <textarea
                      id="modal-reject-reason"
                      rows={3}
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Jelaskan apa yang perlu diperbaiki oleh pemilik usaha..."
                      className="field bg-white text-sm"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={pending || rejectReason.trim().length < 5} onClick={() => decide(previewItem.id, "reject", rejectReason.trim())} className="btn-primary !min-h-10 !bg-[#B53D20] text-sm">
                        {pending ? "Mengirim..." : "Kirim penolakan"}
                      </button>
                      <button type="button" onClick={() => { setRejectingId(null); setRejectReason(""); }} className="btn-outline !min-h-10 text-sm">
                        Batal
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

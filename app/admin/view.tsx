"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Check, Clock3, ExternalLink, Eye, MapPin, Phone, ShieldCheck, X } from "lucide-react";
import { moderateBusiness } from "@/app/actions/business";
import { moderateReview } from "@/app/actions/account";
import type { LiveBusiness, LiveService } from "@/lib/live-types";
import { rupiah } from "@/lib/data";
import { Toast, type ToastState } from "@/components/Toast";

type PendingBusiness = LiveBusiness & { services: LiveService[] };

export default function AdminView({
  businesses,
  reviews,
}: {
  businesses: PendingBusiness[];
  reviews: { id: string; rating: number; body: string; report_reason: string | null; businesses: { name: string } | null }[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [toast, setToast] = useState<ToastState>(null);
  const [previewItem, setPreviewItem] = useState<PendingBusiness | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const notify = (text: string, tone: "success" | "error" = "success") => setToast({ text, tone });

  const decide = (id: string, decision: "approve" | "reject", isDemo = false, reason = "") => {
    startTransition(async () => {
      const result = await moderateBusiness(id, decision, reason, isDemo);
      notify(
        result.ok
          ? decision === "approve"
            ? isDemo
              ? "Toko disetujui sebagai demo dan tayang di katalog."
              : "Toko disetujui dan langsung tayang di katalog."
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
          <h1 className="text-3xl font-extrabold">Peninjauan BookedIn</h1>
        </div>
      </div>
      <p className="mt-4 text-muted">
        Tinjau identitas, foto, dan layanan usaha sebelum menerbitkan toko. Klik kartu atau tombol preview untuk melihat tampilan lengkap.
      </p>

      <section className="mt-9">
        <h2 className="text-xl font-extrabold">Pengajuan toko ({businesses.length})</h2>
        {businesses.length ? (
          <div className="mt-4 grid gap-5 lg:grid-cols-2">
            {businesses.map((item) => {
              const isRejecting = rejectingId === item.id;
              return (
                <article key={item.id} className="card overflow-hidden">
                  <button
                    type="button"
                    onClick={() => { setPreviewItem(item); setRejectingId(null); setRejectReason(""); }}
                    className="group relative block h-48 w-full overflow-hidden bg-[#FFF0E8] text-left"
                  >
                    {item.cover_url ? (
                      <Image
                        src={item.cover_url}
                        alt={`Foto ${item.name}`}
                        fill
                        sizes="(max-width: 1024px) 100vw, 50vw"
                        className="object-cover transition duration-300 group-hover:scale-105"
                      />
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
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => { setPreviewItem(item); setRejectingId(null); setRejectReason(""); }}
                        className="text-left text-xl font-extrabold hover:text-accentText"
                      >
                        {item.name}
                      </button>
                    </div>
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
                      <button
                        type="button"
                        onClick={() => { setPreviewItem(item); setRejectingId(null); setRejectReason(""); }}
                        className="btn-outline !min-h-10 text-sm"
                      >
                        <Eye size={16} /> Preview
                      </button>
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => decide(item.id, "approve")}
                        className="btn-primary !min-h-10 text-sm"
                      >
                        <Check size={16} /> {pending ? "Memproses..." : "Setujui"}
                      </button>
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => decide(item.id, "approve", true)}
                        className="btn-outline !min-h-10 text-sm"
                      >
                        <Check size={16} /> Setujui demo
                      </button>
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => { setRejectingId(isRejecting ? null : item.id); setRejectReason(""); }}
                        className="btn-outline !min-h-10 text-sm text-[#963C25]"
                      >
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
                          <button
                            type="button"
                            disabled={pending || rejectReason.trim().length < 5}
                            onClick={() => decide(item.id, "reject", false, rejectReason.trim())}
                            className="btn-primary !min-h-10 !bg-[#B53D20] text-sm"
                          >
                            {pending ? "Mengirim..." : "Kirim penolakan"}
                          </button>
                          <button
                            type="button"
                            onClick={() => { setRejectingId(null); setRejectReason(""); }}
                            className="btn-outline !min-h-10 text-sm"
                          >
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

      <section className="mt-12">
        <h2 className="text-xl font-extrabold">Ulasan dilaporkan ({reviews.length})</h2>
        {reviews.length ? (
          <div className="mt-4 space-y-3">
            {reviews.map((item) => (
              <article key={item.id} className="card flex flex-wrap items-start justify-between gap-4 p-5">
                <div>
                  <strong>{item.businesses?.name} · {item.rating}/5</strong>
                  <p className="mt-2 text-sm">{item.body || "Tanpa komentar"}</p>
                  <p className="mt-2 text-xs text-accentText">Laporan: {item.report_reason}</p>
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

      {/* Preview Modal */}
      {previewItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewItem.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-[28px] bg-paper p-6 shadow-2xl md:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="rounded-full bg-[#FFF0E8] px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-accentText">
                  Preview Pengajuan · {previewItem.category} · {previewItem.area}
                </span>
                <h2 className="mt-3 text-2xl font-extrabold md:text-3xl">{previewItem.name}</h2>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                aria-label="Tutup preview"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E8D8CF] bg-white hover:bg-[#FFF0E8]"
              >
                <X size={20} />
              </button>
            </div>

            {previewItem.cover_url && (
              <div className="relative mt-5 h-60 overflow-hidden rounded-2xl bg-[#FFF0E8] md:h-72">
                <Image src={previewItem.cover_url} alt={`Foto utama ${previewItem.name}`} fill sizes="(max-width: 768px) 100vw, 720px" className="object-cover" />
              </div>
            )}

            {previewItem.gallery_urls.length > 0 && (
              <div className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-5">
                {previewItem.gallery_urls.map((url, idx) => (
                  <a key={url} href={url} target="_blank" rel="noreferrer" className="relative aspect-[4/3] overflow-hidden rounded-xl border border-[#E8D8CF] bg-[#FFF0E8]">
                    <Image src={url} alt={`Galeri ${idx + 1}`} fill sizes="140px" className="object-cover" />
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

            <div className="mt-6 border-t border-[#E8D8CF] pt-5">
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={pending} onClick={() => decide(previewItem.id, "approve")} className="btn-primary !min-h-10 text-sm">
                  <Check size={16} /> {pending ? "Memproses..." : "Setujui"}
                </button>
                <button type="button" disabled={pending} onClick={() => decide(previewItem.id, "approve", true)} className="btn-outline !min-h-10 text-sm">
                  <Check size={16} /> Setujui sebagai demo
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
                    <button
                      type="button"
                      disabled={pending || rejectReason.trim().length < 5}
                      onClick={() => decide(previewItem.id, "reject", false, rejectReason.trim())}
                      className="btn-primary !min-h-10 !bg-[#B53D20] text-sm"
                    >
                      {pending ? "Mengirim..." : "Kirim penolakan"}
                    </button>
                    <button type="button" onClick={() => { setRejectingId(null); setRejectReason(""); }} className="btn-outline !min-h-10 text-sm">
                      Batal
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

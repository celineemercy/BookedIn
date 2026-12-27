"use client";

import { useState, useTransition } from "react";
import { reportReview } from "@/app/actions/account";

export function ReportReviewButton({ reviewId, signedIn }: { reviewId: string; signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();

  if (!signedIn) return null;
  if (done) return <span className="text-xs font-bold text-[#17643A]">Dilaporkan</span>;

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-xs font-semibold text-muted underline underline-offset-2 hover:text-accentText"
      >
        Laporkan
      </button>
    );
  }

  return (
    <div className="mt-2 flex w-full flex-col gap-2 rounded-xl border border-[#F0B6A4] bg-[#FFF5F2] p-3">
      <input
        value={reason}
        onChange={(e) => { setReason(e.target.value); setError(""); }}
        placeholder="Alasan laporan (min. 5 karakter)..."
        maxLength={500}
        className="field !min-h-9 bg-white text-xs"
      />
      {error && <p role="alert" className="text-xs font-semibold text-[#963C25]">{error}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            if (reason.trim().length < 5) { setError("Jelaskan alasan laporan minimal 5 karakter."); return; }
            startTransition(async () => {
              const result = await reportReview(reviewId, reason.trim());
              if (result.ok) { setDone(true); setOpen(false); }
              else setError(result.error);
            });
          }}
          className="btn-primary !min-h-8 !px-3 text-xs"
        >
          {pending ? "Mengirim..." : "Kirim laporan"}
        </button>
        <button type="button" onClick={() => { setOpen(false); setError(""); }} className="btn-outline !min-h-8 !px-3 text-xs">
          Batal
        </button>
      </div>
    </div>
  );
}

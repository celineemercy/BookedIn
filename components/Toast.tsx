"use client";

import { useEffect } from "react";
import { CheckCircle2, AlertCircle, X } from "lucide-react";

export type ToastState = { text: string; tone?: "success" | "error" } | null;

export function Toast({ toast, onClose }: { toast: ToastState; onClose: () => void }) {
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(onClose, 4500);
    return () => clearTimeout(timer);
  }, [toast, onClose]);

  if (!toast) return null;
  const isError = toast.tone === "error";
  return (
    <div
      role={isError ? "alert" : "status"}
      className={`fixed bottom-5 right-5 z-50 flex max-w-sm items-start gap-3 rounded-2xl border px-4 py-3.5 text-sm font-semibold shadow-lg ${
        isError
          ? "border-[#F0B6A4] bg-[#FFE5DC] text-[#963C25]"
          : "border-[#B8E2C8] bg-[#E6F6ED] text-[#17643A]"
      }`}
    >
      {isError ? <AlertCircle size={18} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={18} className="mt-0.5 shrink-0" />}
      <span className="flex-1 leading-5">{toast.text}</span>
      <button
        type="button"
        onClick={onClose}
        aria-label="Tutup notifikasi"
        className="rounded-lg p-0.5 opacity-70 hover:opacity-100"
      >
        <X size={16} />
      </button>
    </div>
  );
}

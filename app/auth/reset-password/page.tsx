import { redirect } from "next/navigation";
import { KeyRound } from "lucide-react";
import { getCurrentUser } from "@/lib/live-data";
import { updatePassword } from "@/app/actions/auth";

export const dynamic = "force-dynamic";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?mode=login&error=callback");

  const params = await searchParams;
  const messages: Record<string, string> = {
    password_short: "Kata sandi baru minimal 8 karakter.",
    password_mismatch: "Konfirmasi kata sandi tidak cocok.",
    password_leaked: "Kata sandi ini pernah muncul dalam kebocoran data. Gunakan kata sandi lain.",
    password_check_unavailable: "Pemeriksaan kata sandi sedang tidak tersedia. Coba lagi sebentar.",
    setup: "Layanan akun belum tersedia.",
    update_failed: "Kata sandi gagal diperbarui. Coba lagi.",
  };

  return (
    <main className="container-page flex min-h-[70vh] items-center justify-center py-12">
      <form action={updatePassword} className="card w-full max-w-md p-6 md:p-10">
        <KeyRound size={30} className="text-accentText" />
        <h1 className="mt-4 text-2xl font-extrabold">Buat kata sandi baru</h1>
        <p className="mt-2 text-sm text-muted">Masukkan kata sandi baru untuk akun {user.email}.</p>

        {params.error && (
          <p role="alert" className="mt-4 rounded-xl bg-[#FFE5DC] p-3 text-sm font-semibold text-[#963C25]">
            {messages[params.error] || "Terjadi kesalahan."}
          </p>
        )}

        <label htmlFor="new-password" className="label mt-6">Kata sandi baru</label>
        <input id="new-password" name="password" type="password" required minLength={8} autoComplete="new-password" className="field" placeholder="Minimal 8 karakter" />

        <label htmlFor="confirm-new-password" className="label mt-4">Ulangi kata sandi baru</label>
        <input id="confirm-new-password" name="confirmPassword" type="password" required minLength={8} autoComplete="new-password" className="field" placeholder="Ketik ulang kata sandi" />

        <button className="btn-primary mt-6 w-full" type="submit">Simpan kata sandi</button>
      </form>
    </main>
  );
}

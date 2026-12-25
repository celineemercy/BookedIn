import Link from "next/link";
import { CalendarClock, CheckCircle2, KeyRound, Lock, MapPin, ShieldCheck, Store, UserPlus } from "lucide-react";
import { requestPasswordReset, signInWithPassword, signUpWithPassword } from "@/app/actions/auth";

type Mode = "login" | "register" | "forgot";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; next?: string; error?: string; registered?: string; reset_sent?: string }>;
}) {
  const params = await searchParams;
  const mode: Mode = params.mode === "register" ? "register" : params.mode === "forgot" ? "forgot" : "login";
  const next = params.next && params.next.startsWith("/") && !params.next.startsWith("//") ? params.next : "";
  const nextQuery = next ? `&next=${encodeURIComponent(next)}` : "";

  const messages: Record<string, string> = {
    email: "Masukkan alamat email yang valid.",
    name: "Masukkan nama lengkap minimal 2 karakter.",
    password_short: "Kata sandi minimal 8 karakter.",
    password_mismatch: "Konfirmasi kata sandi tidak cocok.",
    password_leaked: "Kata sandi ini pernah muncul dalam kebocoran data. Gunakan kata sandi lain.",
    password_check_unavailable: "Pemeriksaan kata sandi sedang tidak tersedia. Coba lagi sebentar.",
    credentials: "Email atau kata sandi salah. Periksa kembali datamu.",
    unconfirmed: "Email belum dikonfirmasi. Cek kotak masukmu lalu coba masuk lagi.",
    exists: "Email ini sudah terdaftar. Silakan masuk atau atur ulang kata sandi.",
    register_failed: "Pendaftaran gagal. Coba lagi sebentar.",
    reset_failed: "Permintaan atur ulang gagal dikirim. Pastikan pengirim email sudah aktif atau coba lagi nanti.",
    setup: "Layanan akun belum tersedia. Hubungi tim BookedIn.",
    callback: "Tautan autentikasi tidak berlaku atau kedaluwarsa. Silakan coba lagi.",
  };

  return (
    <main className="container-page grid min-h-[72vh] gap-10 py-12 lg:grid-cols-2 lg:items-center">
      <div>
        <p className="eyebrow">Satu akun, akses sesuai peran</p>
        <h1 className="mt-3 max-w-xl text-4xl font-extrabold leading-tight tracking-tight md:text-5xl">
          {mode === "register" ? "Buat akun BookedIn." : mode === "forgot" ? "Pulihkan akses akunmu." : "Masuk ke BookedIn."}
        </h1>
        <p className="mt-5 max-w-lg leading-8 text-muted">
          Gunakan email dan kata sandi untuk memantau booking, menyimpan tempat favorit, atau mengelola usahamu sesuai hak akses akun.
        </p>
        <div className="mt-8 flex items-start gap-3 rounded-2xl bg-[#FFF0E8] p-5 text-sm">
          <ShieldCheck className="shrink-0 text-accentText" />
          <span>
            Pendaftaran baru otomatis dimulai sebagai akun pembeli. Akses pemilik usaha dan admin hanya diberikan melalui alur terverifikasi.
          </span>
        </div>

        <div className="mt-5 rounded-2xl border border-[#EBDCD3] bg-white p-5">
          <div className="flex items-center gap-2 text-sm font-extrabold text-accentText">
            <Store size={17} />
            <span>Preview alur daftar sebagai pemilik usaha (Seller)</span>
          </div>
          <p className="mt-1.5 text-xs leading-5 text-muted">
            Setelah akun pemilik usaha aktif, kamu dapat mendaftarkan satu tempat usaha dalam 3 langkah:
          </p>
          <ol className="mt-4 space-y-2.5 text-xs">
            <li className="flex items-start gap-2.5">
              <MapPin size={15} className="mt-0.5 shrink-0 text-accentText" />
              <span><strong>1. Info &amp; pin lokasi:</strong> Isi nama usaha, kategori, alamat, kontak, dan titik peta OpenStreetMap.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CalendarClock size={15} className="mt-0.5 shrink-0 text-accentText" />
              <span><strong>2. Layanan, jam buka &amp; foto:</strong> Atur daftar layanan, harga, durasi, jam operasional, dan foto tempat.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[#17643A]" />
              <span><strong>3. Peninjauan admin:</strong> Tim BookedIn meninjau profil tokomu sebelum tayang publik di katalog.</span>
            </li>
          </ol>
        </div>
      </div>

      <section className="card p-6 md:p-10">
        <div role="tablist" aria-label="Pilihan autentikasi" className="grid grid-cols-3 gap-2 rounded-2xl bg-[#FFF5EC] p-1.5 text-center text-sm font-bold">
          <Link
            role="tab"
            aria-selected={mode === "login"}
            href={`/login?mode=login${nextQuery}`}
            className={`rounded-xl px-3 py-2.5 transition ${mode === "login" ? "bg-accentText text-white" : "text-ink hover:bg-[#FFE8D9]"}`}
          >
            Masuk
          </Link>
          <Link
            role="tab"
            aria-selected={mode === "register"}
            href={`/login?mode=register${nextQuery}`}
            className={`rounded-xl px-3 py-2.5 transition ${mode === "register" ? "bg-accentText text-white" : "text-ink hover:bg-[#FFE8D9]"}`}
          >
            Daftar
          </Link>
          <Link
            role="tab"
            aria-selected={mode === "forgot"}
            href={`/login?mode=forgot${nextQuery}`}
            className={`rounded-xl px-3 py-2.5 transition ${mode === "forgot" ? "bg-accentText text-white" : "text-ink hover:bg-[#FFE8D9]"}`}
          >
            Lupa sandi
          </Link>
        </div>

        {params.error && (
          <p role="alert" className="mt-5 rounded-xl bg-[#FFE5DC] p-3.5 text-sm font-semibold text-[#963C25]">
            {messages[params.error] || "Terjadi kesalahan. Silakan coba lagi."}
          </p>
        )}

        {params.registered && (
          <p role="status" className="mt-5 rounded-xl bg-[#FFF0E8] p-3.5 text-sm font-semibold text-accentText">
            Akun berhasil dibuat. Cek kotak masukmu untuk konfirmasi email, lalu masuk dengan email dan kata sandi.
          </p>
        )}

        {params.reset_sent && (
          <p role="status" className="mt-5 rounded-xl bg-[#FFF0E8] p-3.5 text-sm font-semibold text-accentText">
            Jika email terdaftar dan pengirim email aktif, tautan atur ulang kata sandi telah dikirim ke kotak masukmu.
          </p>
        )}

        {mode === "login" && (
          <form action={signInWithPassword} className="mt-6">
            <Lock size={28} className="text-accentText" />
            <h2 className="mt-4 text-2xl font-extrabold">Masuk dengan email &amp; kata sandi</h2>
            <p className="mt-1.5 text-sm text-muted">Masukkan kredensial akun pembeli, pemilik usaha, atau admin.</p>
            {next && <input type="hidden" name="next" value={next} />}

            <label htmlFor="login-email" className="label mt-6">Alamat email</label>
            <input id="login-email" name="email" type="email" required autoComplete="email" className="field" placeholder="nama@email.com" />

            <label htmlFor="login-password" className="label mt-4">Kata sandi</label>
            <input id="login-password" name="password" type="password" required minLength={8} autoComplete="current-password" className="field" placeholder="Minimal 8 karakter" />

            <button className="btn-primary mt-6 w-full" type="submit">Masuk</button>
            <p className="mt-5 text-center text-xs text-muted">
              Belum punya akun? <Link href={`/login?mode=register${nextQuery}`} className="font-bold text-accentText underline">Daftar sekarang</Link> ·{" "}
              <Link href="/privacy" className="font-bold text-accentText underline">Privasi</Link>
            </p>
          </form>
        )}

        {mode === "register" && (
          <form action={signUpWithPassword} className="mt-6">
            <UserPlus size={28} className="text-accentText" />
            <h2 className="mt-4 text-2xl font-extrabold">Daftar akun pembeli</h2>
            <p className="mt-1.5 text-sm text-muted">Buat akun baru dengan email dan kata sandi.</p>
            {next && <input type="hidden" name="next" value={next} />}

            <label htmlFor="register-name" className="label mt-6">Nama lengkap</label>
            <input id="register-name" name="displayName" type="text" required minLength={2} maxLength={80} autoComplete="name" className="field" placeholder="Nama lengkapmu" />

            <label htmlFor="register-email" className="label mt-4">Alamat email</label>
            <input id="register-email" name="email" type="email" required autoComplete="email" className="field" placeholder="nama@email.com" />

            <label htmlFor="register-password" className="label mt-4">Kata sandi</label>
            <input id="register-password" name="password" type="password" required minLength={8} autoComplete="new-password" className="field" placeholder="Minimal 8 karakter" />

            <label htmlFor="register-confirm" className="label mt-4">Ulangi kata sandi</label>
            <input id="register-confirm" name="confirmPassword" type="password" required minLength={8} autoComplete="new-password" className="field" placeholder="Ketik ulang kata sandi" />

            <button className="btn-primary mt-6 w-full" type="submit">Buat akun</button>
            <p className="mt-5 text-center text-xs text-muted">
              Dengan mendaftar, kamu menyetujui penggunaan data untuk mengelola booking. <Link href="/privacy" className="font-bold text-accentText underline">Baca privasi</Link>.
            </p>
          </form>
        )}

        {mode === "forgot" && (
          <form action={requestPasswordReset} className="mt-6">
            <KeyRound size={28} className="text-accentText" />
            <h2 className="mt-4 text-2xl font-extrabold">Atur ulang kata sandi</h2>
            <p className="mt-1.5 text-sm text-muted">Masukkan email akunmu untuk menerima tautan pemulihan akses.</p>

            <label htmlFor="forgot-email" className="label mt-6">Alamat email</label>
            <input id="forgot-email" name="email" type="email" required autoComplete="email" className="field" placeholder="nama@email.com" />

            <button className="btn-primary mt-6 w-full" type="submit">Kirim tautan pemulihan</button>
            <p className="mt-5 text-center text-xs text-muted">
              Sudah ingat kata sandimu? <Link href={`/login?mode=login${nextQuery}`} className="font-bold text-accentText underline">Kembali masuk</Link>
            </p>
          </form>
        )}
      </section>
    </main>
  );
}

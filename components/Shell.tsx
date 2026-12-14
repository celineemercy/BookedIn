"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarCheck2, LogOut, Menu, X } from "lucide-react";
import { useState } from "react";
import { signOut } from "@/app/actions/auth";
import { canAccessAdmin, canAccessSeller, roleLabel, type UserRole } from "@/lib/roles";

export function Logo() {
  return (
    <Link href="/" aria-label="BookedIn, kembali ke beranda" className="inline-flex items-center gap-2.5 text-xl font-extrabold tracking-tight text-ink">
      <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-accentText text-white">
        <CalendarCheck2 size={22} strokeWidth={2.5} />
      </span>
      <span>Booked<span className="text-accentText">In</span></span>
    </Link>
  );
}

export function Header({ signedIn, role }: { signedIn: boolean; role?: UserRole | null }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const links = [
    { href: "/explore", label: "Jelajahi tempat" },
    ...(!signedIn || (role && canAccessSeller(role)) ? [{ href: "/seller/dashboard", label: "Untuk pemilik usaha" }] : []),
    ...(role && canAccessAdmin(role) ? [{ href: "/admin", label: "Admin" }] : []),
  ];
  const account = { href: signedIn ? "/account" : "/login", label: signedIn ? "Akun saya" : "Masuk" };

  return (
    <header className="sticky top-0 z-50 border-b border-[#E9E4DE] bg-paper/95 backdrop-blur">
      <div className="container-page flex h-[72px] items-center justify-between gap-4">
        <Logo />
        <nav aria-label="Navigasi utama" className="hidden items-center gap-7 md:flex">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={pathname.startsWith(link.href) ? "page" : undefined}
              className={`text-sm font-bold hover:text-accentText ${pathname.startsWith(link.href) ? "text-accentText" : "text-ink"}`}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="hidden items-center gap-2.5 md:flex">
          {signedIn && role && (
            <span className="rounded-full bg-[#FFF0E8] px-3 py-1 text-xs font-extrabold text-accentText">
              {roleLabel(role)}
            </span>
          )}
          <Link href={account.href} className="btn-primary !min-h-10 !px-5 !py-2 text-sm">
            {account.label}
          </Link>
          {signedIn && (
            <form action={signOut}>
              <button
                type="submit"
                aria-label="Keluar dari akun"
                title="Keluar"
                className="btn-outline !min-h-10 !px-3.5 !py-2 text-sm"
              >
                <LogOut size={16} />
                <span className="hidden lg:inline">Keluar</span>
              </button>
            </form>
          )}
        </div>
        <button
          type="button"
          aria-label={open ? "Tutup menu" : "Buka menu"}
          aria-expanded={open}
          aria-controls="mobile-navigation"
          onClick={() => setOpen(!open)}
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#E3D3CA] md:hidden"
        >
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>
      {open && (
        <nav id="mobile-navigation" aria-label="Navigasi seluler" className="container-page flex flex-col gap-1 border-t border-[#E9E4DE] py-3 md:hidden">
          {signedIn && role && (
            <p className="px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider text-accentText">
              Masuk sebagai {roleLabel(role)}
            </p>
          )}
          {[...links, account].map((link) => (
            <Link key={link.href} href={link.href} onClick={() => setOpen(false)} className="rounded-xl px-3 py-3 font-bold hover:bg-[#FFE8D9]">
              {link.label}
            </Link>
          ))}
          {signedIn && (
            <form action={signOut} className="mt-1">
              <button type="submit" className="flex w-full items-center gap-2 rounded-xl px-3 py-3 text-left font-bold text-[#963C25] hover:bg-[#FFE5DC]">
                <LogOut size={16} /> Keluar
              </button>
            </form>
          )}
        </nav>
      )}
    </header>
  );
}

export function Footer() {
  return (
    <footer className="mt-20 border-t border-[#EBDCD3] bg-[#FFF5EC]">
      <div className="container-page grid gap-9 py-12 md:grid-cols-[1.5fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-4 max-w-sm text-sm leading-7 text-muted">
            Cari layanan yang pas, pilih waktunya, dan tunggu konfirmasi dari tempat usaha.
          </p>
        </div>
        <div>
          <p className="mb-4 font-bold">Jelajahi</p>
          <div className="flex flex-col gap-3 text-sm text-muted">
            <Link href="/explore">Semua tempat</Link>
            <Link href="/explore?category=Salon">Salon</Link>
            <Link href="/explore?category=Barbershop">Barbershop</Link>
          </div>
        </div>
        <div>
          <p className="mb-4 font-bold">BookedIn</p>
          <div className="flex flex-col gap-3 text-sm text-muted">
            <Link href="/seller/start">Daftarkan usaha</Link>
            <Link href="/seller/dashboard">Dashboard pemilik</Link>
            <Link href="/privacy">Privasi</Link>
          </div>
        </div>
      </div>
      <div className="container-page border-t border-[#E8D8CF] py-5 text-xs text-muted">© {new Date().getFullYear()} BookedIn · Jakarta</div>
    </footer>
  );
}

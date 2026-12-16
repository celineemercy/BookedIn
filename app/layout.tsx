import type { Metadata } from "next";
import "@fontsource/plus-jakarta-sans/400.css";
import "@fontsource/plus-jakarta-sans/500.css";
import "@fontsource/plus-jakarta-sans/600.css";
import "@fontsource/plus-jakarta-sans/700.css";
import "@fontsource/plus-jakarta-sans/800.css";
import "./globals.css";
import { Header, Footer } from "@/components/Shell";
import { getCurrentUser, getCurrentUserRole } from "@/lib/live-data";

export const metadata: Metadata = {
  title: "BookedIn — Cari tempat, pilih waktu",
  description: "Temukan salon, barbershop, nail studio, dan spa di Jakarta. Pilih layanan dan ajukan jadwal langsung di BookedIn."
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await getCurrentUser();
  const role = user ? await getCurrentUserRole(user.id) : null;
  return <html lang="id"><body className="font-sans text-ink"><Header signedIn={!!user} role={role} />{children}<Footer /></body></html>;
}

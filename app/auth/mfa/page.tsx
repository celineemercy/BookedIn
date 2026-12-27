import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser, getCurrentUserRole } from "@/lib/live-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AuthenticatorForm } from "./view";

export const dynamic = "force-dynamic";

export default async function AuthenticatorPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/auth/mfa");
  const client = await createSupabaseServerClient();
  const [factors, assurance, role] = await Promise.all([
    client?.auth.mfa.listFactors(),
    client?.auth.mfa.getAuthenticatorAssuranceLevel(),
    getCurrentUserRole(user.id),
  ]);

  return <main className="container-page min-h-[65vh] py-14">
    <section className="card mx-auto max-w-md p-6">
      <h1 className="text-2xl font-extrabold">Autentikator akun</h1>
      {assurance?.data?.currentLevel === "aal2" ? (
        <Link href={role === "admin" ? "/admin" : "/account"} className="btn-primary mt-4">Lanjutkan</Link>
      ) : factors?.error || !factors?.data ? (
        <p role="alert" className="mt-4 text-sm">Autentikator tidak tersedia. Muat ulang halaman.</p>
      ) : <AuthenticatorForm initialFactorId={factors.data.totp[0]?.id ?? null} />}
    </section>
  </main>;
}

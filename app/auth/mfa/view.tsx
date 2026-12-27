"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { enrollAuthenticator, verifyAuthenticator } from "@/app/actions/mfa";

export function AuthenticatorForm({ initialFactorId }: { initialFactorId: string | null }) {
  const router = useRouter();
  const [factorId, setFactorId] = useState(initialFactorId);
  const [secret, setSecret] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  return <div className="mt-4 space-y-4">
    {error && <p role="alert" className="text-sm font-semibold">{error}</p>}
    {secret && <div className="text-sm">
      <p>Tambahkan kunci ini ke aplikasi autentikator yang kamu gunakan.</p>
      <code className="mt-2 block break-all">{secret}</code>
    </div>}
    {factorId ? (
      <form onSubmit={event => {
        event.preventDefault();
        const code = String(new FormData(event.currentTarget).get("code") ?? "");
        setError("");
        startTransition(async () => {
          const result = await verifyAuthenticator(factorId, code);
          if (!result.ok) return setError(result.error);
          router.replace(result.destination);
          router.refresh();
        });
      }}>
        <label className="label" htmlFor="mfa-code">Kode autentikator</label>
        <input className="field" id="mfa-code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required />
        <button className="btn-primary mt-4" type="submit" disabled={pending}>Verifikasi</button>
      </form>
    ) : (
      <button className="btn-primary" type="button" disabled={pending} onClick={() => {
        setError("");
        startTransition(async () => {
          const result = await enrollAuthenticator();
          if (!result.ok) return setError(result.error);
          setFactorId(result.factorId);
          setSecret(result.secret);
        });
      }}>Siapkan autentikator</button>
    )}
  </div>;
}

import { createHash } from "node:crypto";

type PasswordScreeningError = "password_leaked" | "password_check_unavailable";

export async function screenNewPassword(password: string, request: typeof fetch = fetch): Promise<PasswordScreeningError | null> {
  // Pwned Passwords range matching uses SHA-1. Only the five-character
  // prefix is sent, and the suffix comparison stays on this server.
  const hash = createHash("sha1").update(password, "utf8").digest("hex").toUpperCase();
  const prefix = hash.slice(0, 5);
  const suffix = hash.slice(5);

  try {
    const response = await request(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: { "Add-Padding": "true" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(3500),
    });
    if (response.status !== 200) return "password_check_unavailable";

    const body = (await response.text()).trim();
    if (!body) return "password_check_unavailable";

    for (const line of body.split(/\r?\n/)) {
      const entry = /^([0-9a-f]{35}):([0-9]+)$/i.exec(line);
      if (!entry) return "password_check_unavailable";
      if (entry[1].toUpperCase() === suffix && Number(entry[2]) > 0) return "password_leaked";
    }
    return null;
  } catch {
    return "password_check_unavailable";
  }
}

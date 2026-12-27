const validationOrigin = "https://bookedin.invalid";

export function safeRedirectPath(value: string | null | undefined, fallback = "/account"): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return fallback;
  if (Array.from(value).some(char => char === "\\" || char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) return fallback;
  try {
    return new URL(value, validationOrigin).origin === validationOrigin ? value : fallback;
  } catch {
    return fallback;
  }
}

export type UserRole = "buyer" | "seller" | "admin";

export function normalizeRole(role?: string | null, isAdmin?: boolean | null): UserRole {
  if (role === "admin" || isAdmin === true) return "admin";
  if (role === "seller") return "seller";
  return "buyer";
}

export function canAccessSeller(role: UserRole): boolean {
  return role === "seller" || role === "admin";
}

export function canAccessAdmin(role: UserRole): boolean {
  return role === "admin";
}

export function defaultHomeForRole(role: UserRole): string {
  if (role === "admin") return "/admin";
  if (role === "seller") return "/seller/dashboard";
  return "/account";
}

export function roleLabel(role: UserRole): string {
  if (role === "admin") return "Admin";
  if (role === "seller") return "Pemilik usaha";
  return "Pembeli";
}

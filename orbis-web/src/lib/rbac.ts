import type { UserRole } from "@prisma/client";

export function hasRole(userRole: UserRole, allowed: UserRole[]): boolean {
  if (allowed.includes(userRole)) return true;
  // ADMIN implies everything
  if (userRole === "ADMIN") return true;
  return false;
}

import { createAdminClient } from "@/lib/supabase/admin";
import { checkRole, type RoleCheck, type UserRole } from "@/lib/utils/rbac";

export const DIAG_WRITE_ROLES: UserRole[] = ["owner", "manager", "technician"];
export const DIAG_READ_ROLES: UserRole[] = [...DIAG_WRITE_ROLES, "sales"];

export async function checkDiagnosticsAccess(
  request: Request,
  roles: UserRole[]
): Promise<RoleCheck> {
  const auth = request.headers.get("authorization");
  if (!auth) return checkRole(roles);
  if (!auth.startsWith("Bearer ")) return { ok: false, status: 401, error: "Unauthorized" };

  const admin = createAdminClient();
  const { data: { user }, error } = await admin.auth.getUser(auth.slice(7).trim());
  if (error || !user) return { ok: false, status: 401, error: "Unauthorized" };

  const { data: profile } = await admin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  const role = profile?.role as UserRole | undefined;
  if (!role || !roles.includes(role)) {
    return { ok: false, status: 403, error: "Доступ до MobiMarket Diag заборонено." };
  }
  return { ok: true, user, role };
}

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  activateRoleUser,
  deactivateRoleUser,
  getRoleDebugInfo,
  isAdminUser,
  normalizeRole,
  saveRoleUser,
  updateRoleUser,
} from "@/lib/roles";
import { verifySessionToken } from "@/lib/session";
import { withAppBasePath } from "@/lib/app-paths";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) {
    redirect(withAppBasePath("/login"));
  }

  const user = await verifySessionToken(token);
  const isAdmin = await isAdminUser(user);

  if (!isAdmin) {
    console.log("[admin-role-users] forbidden", await getRoleDebugInfo(user));
    return new Response("Forbidden", { status: 403 });
  }

  const formData = await request.formData();
  const action = getString(formData, "action") || "save";

  let redirectTo = "/admin/users?saved=1";

  try {
    if (action === "deactivate") {
      await deactivateRoleUser(getString(formData, "roleId"), user.id);
      redirectTo = "/admin/users?updated=1";
    } else if (action === "activate") {
      await activateRoleUser(getString(formData, "roleId"), user.id);
      redirectTo = "/admin/users?updated=1";
    } else if (action === "edit") {
      await updateRoleUser({
        roleId: getString(formData, "roleId"),
        role: normalizeRole(getString(formData, "role")),
        actorId: user.id,
      });
      redirectTo = "/admin/users?edited=1";
    } else {
      await saveRoleUser({
        empNo: getString(formData, "empNo"),
        username: getString(formData, "username"),
        name: getString(formData, "name"),
        email: getString(formData, "email"),
        role: normalizeRole(getString(formData, "role")),
        actorId: user.id,
      });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Save failed";
    redirectTo = `/admin/users?error=${encodeURIComponent(message)}`;
  }

  redirect(withAppBasePath(redirectTo));
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

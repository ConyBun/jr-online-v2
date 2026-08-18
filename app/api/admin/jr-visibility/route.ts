import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { withAppBasePath } from "@/lib/app-paths";
import { JrVisibilityError, setJrVisibility } from "@/lib/jr-visibility";
import { verifySessionToken } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const token = (await cookies()).get("session")?.value;
  if (!token) redirect(withAppBasePath("/login"));

  const formData = await request.formData();
  const jrId = getString(formData, "jrId");
  const isActive = getString(formData, "isActive");

  if (!jrId || (isActive !== "true" && isActive !== "false")) {
    redirect(withAppBasePath("/admin/users?jrVisibilityError=invalid"));
  }

  try {
    await setJrVisibility({
      jrId,
      isActive: isActive === "true",
      user: await verifySessionToken(token),
    });
  } catch (error) {
    const reason = error instanceof JrVisibilityError ? error.code.toLowerCase() : "failed";
    redirect(withAppBasePath(`/admin/users?jrVisibilityError=${reason}`));
  }

  redirect(withAppBasePath(`/admin/users?jrVisibility=${isActive === "true" ? "shown" : "hidden"}`));
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

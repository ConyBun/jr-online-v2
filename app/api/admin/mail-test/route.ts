import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sendJrApprovalEmailFromRequest } from "@/lib/jr-email";
import { isAdminUser } from "@/lib/roles";
import { verifySessionToken } from "@/lib/session";
import { withAppBasePath } from "@/lib/app-paths";
import { getRequestBaseUrl } from "@/lib/request-base-url";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) {
    redirect(withAppBasePath("/login"));
  }

  const user = await verifySessionToken(token);

  if (!(await isAdminUser(user))) {
    return new Response("Forbidden", { status: 403 });
  }

  const formData = await request.formData();
  const jrId = getString(formData, "jrId");

  if (!jrId) {
    redirect(withAppBasePath("/admin/mail-test?error=missing"));
  }

  const result = await sendJrApprovalEmailFromRequest(
    jrId,
    getRequestBaseUrl(request),
  ).catch((error) => {
    console.error("[mail-test] failed", error);

    return {
      status: "skipped" as const,
      reason: "SMTP send failed",
    };
  });

  if (result.status === "sent") {
    redirect(withAppBasePath("/admin/mail-test?sent=1"));
  }

  redirect(withAppBasePath(`/admin/mail-test?error=${encodeURIComponent(result.reason)}`));
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

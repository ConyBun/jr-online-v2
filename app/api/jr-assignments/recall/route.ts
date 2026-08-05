import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { recallJrAssignment } from "@/lib/jr-assignment";
import { verifySessionToken } from "@/lib/session";
import { getRequestBaseUrl, withRequestBasePath } from "@/lib/request-base-url";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) {
    redirect(withRequestBasePath(request, "/login"));
  }

  const user = await verifySessionToken(token);
  const formData = await request.formData();
  const assignmentId = getString(formData, "assignmentId");
  const jrId = getString(formData, "jrId");
  const reason = getString(formData, "reason");

  try {
    await recallJrAssignment({
      assignmentId,
      reason,
      user,
      requestOrigin: getRequestBaseUrl(request),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Recall failed";
    redirect(
      withRequestBasePath(
        request,
        `/assigned-jr?jrId=${encodeURIComponent(jrId)}&error=${encodeURIComponent(message)}`,
      ),
    );
  }

  redirect(withRequestBasePath(request, `/assigned-jr?jrId=${encodeURIComponent(jrId)}&recalled=1`));
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  decideJrFromAssignment,
  JrAssignmentDecisionError,
  type AssignmentDecisionAction,
} from "@/lib/jr-assignment-decision";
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
  const jrId = getString(formData, "jrId");
  const action = normalizeAction(getString(formData, "action"));
  const remark = getString(formData, "remark");

  if (!jrId || !action) {
    redirect(withRequestBasePath(request, "/assigned-jr?error=invalid_request"));
  }

  try {
    await decideJrFromAssignment({
      jrId,
      action,
      remark,
      user,
      requestOrigin: getRequestBaseUrl(request),
    });
  } catch (error) {
    const message =
      error instanceof JrAssignmentDecisionError || error instanceof Error
        ? error.message
        : "Action failed";
    redirect(
      withRequestBasePath(
        request,
        `/assigned-jr?jrId=${encodeURIComponent(jrId)}&error=${encodeURIComponent(message)}`,
      ),
    );
  }

  const flag = action === "REVISE" ? "revised=1" : "rejected=1";
  redirect(withRequestBasePath(request, `/assigned-jr?jrId=${encodeURIComponent(jrId)}&${flag}`));
}

function normalizeAction(value: string): AssignmentDecisionAction | null {
  if (value === "REVISE" || value === "REJECTED") {
    return value;
  }

  return null;
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

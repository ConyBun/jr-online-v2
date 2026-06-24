import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  decideJrFromAssignment,
  JrAssignmentDecisionError,
  type AssignmentDecisionAction,
} from "@/lib/jr-assignment-decision";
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
  const formData = await request.formData();
  const jrId = getString(formData, "jrId");
  const action = normalizeAction(getString(formData, "action"));
  const remark = getString(formData, "remark");

  if (!jrId || !action) {
    redirect(withAppBasePath("/assigned-jr?error=invalid_request"));
  }

  try {
    await decideJrFromAssignment({
      jrId,
      action,
      remark,
      user,
      requestOrigin: new URL(request.url).origin,
    });
  } catch (error) {
    const message =
      error instanceof JrAssignmentDecisionError || error instanceof Error
        ? error.message
        : "Action failed";
    redirect(withAppBasePath(`/assigned-jr?jrId=${encodeURIComponent(jrId)}&error=${encodeURIComponent(message)}`));
  }

  const flag = action === "REVISE" ? "revised=1" : "rejected=1";
  redirect(withAppBasePath(`/assigned-jr?jrId=${encodeURIComponent(jrId)}&${flag}`));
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

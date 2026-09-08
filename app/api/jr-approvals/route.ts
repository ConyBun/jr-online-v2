import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  getApprovalAction,
  JrApprovalError,
  processJrApproval,
} from "@/lib/jr-approval";
import { isAdminUser } from "@/lib/roles";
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
  const isAdmin = await isAdminUser(user);
  const formData = await request.formData();
  const jrId = getString(formData, "jrId");
  const action = getApprovalAction(getString(formData, "action"));
  const remark = getString(formData, "remark");
  const returnTo = normalizeReturnTo(getString(formData, "returnTo"));

  if (!jrId || !action) {
    redirect(withRequestBasePath(request, "/my-jr"));
  }

  if (action !== "APPROVED" && !remark) {
    redirect(
      withRequestBasePath(request, `/preview-jr?jrId=${encodeURIComponent(jrId)}&intent=${encodeURIComponent(getApprovalIntentQuery(action))}&approvalError=remark`),
    );
  }

  try {
    await processJrApproval({
      jrId,
      action,
      actorId: user.id,
      actorUsername: user.username,
      remark,
      requestOrigin: getRequestBaseUrl(request),
      allowAdminOverride: isAdmin,
      awaitNotifications: true,
    });
  } catch (error) {
    if (error instanceof JrApprovalError) {
      return new Response(error.message, {
        status: error.code === "FORBIDDEN" ? 403 : 400,
      });
    }

    throw error;
  }

  if (returnTo) {
    redirect(
      withRequestBasePath(request, `/email-approval/result?status=${action.toLowerCase()}&returnTo=${encodeURIComponent(returnTo)}`),
    );
  }

  redirect(withRequestBasePath(request, `/preview-jr?jrId=${encodeURIComponent(jrId)}&approval=${action.toLowerCase()}`));
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function normalizeReturnTo(value: string) {
  if (value === "/approval-jr") {
    return value;
  }

  return "";
}

function getApprovalIntentQuery(action: "APPROVED" | "REJECTED" | "REVISE") {
  switch (action) {
    case "APPROVED":
      return "approve";
    case "REVISE":
      return "revise";
    case "REJECTED":
      return "reject";
  }
}

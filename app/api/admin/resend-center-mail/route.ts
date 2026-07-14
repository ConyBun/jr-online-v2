import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sendJrReadyForAssignmentEmailByJrNo } from "@/lib/jr-email";
import { getUserRoleAccess, hasDispatcherRoleCode } from "@/lib/roles";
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
  const { isAdmin, roleCodes } = await getUserRoleAccess(user);

  if (!isAdmin && !hasDispatcherRoleCode(roleCodes)) {
    return Response.json(
      {
        success: false,
        error: "Forbidden",
      },
      { status: 403 },
    );
  }

  const formData = await request.formData();
  const jrNo = getString(formData, "jrNo");

  if (!jrNo) {
    return Response.json(
      {
        success: false,
        error: "JR No. is required",
      },
      { status: 400 },
    );
  }

  const result = await sendJrReadyForAssignmentEmailByJrNo({
    jrNo,
    requestOrigin: getRequestBaseUrl(request),
  });

  return Response.json({
    success: result.status === "sent",
    data: result,
  });
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

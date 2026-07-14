import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { rejectJrAssignment } from "@/lib/jr-assignment";
import { sendJrAssignmentRejectedEmailFromAssignment } from "@/lib/jr-email";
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
  const assignmentId = getString(formData, "assignmentId");
  const remark = getString(formData, "remark");

  if (!assignmentId) {
    redirect(withAppBasePath("/technician-jr"));
  }

  try {
    await rejectJrAssignment({ assignmentId, remark, user });
    await sendJrAssignmentRejectedEmailFromAssignment({
      assignmentId,
      remark,
      rejectedBy: user,
      requestOrigin: new URL(request.url).origin,
    }).catch((error) => {
      console.error("[mail] assignment reject notification failed", error);
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Reject failed";
    redirect(withAppBasePath(`/technician-jr?error=${encodeURIComponent(message)}`));
  }

  redirect(withAppBasePath("/technician-jr?rejected=1"));
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

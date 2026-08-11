import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { syncAcceptedJrToCmmsHist } from "@/lib/cmms-jrb";
import { acceptJrAssignment, addJrAssignmentTeamMembers } from "@/lib/jr-assignment";
import { sendJrAssignmentAcceptedEmailFromAssignment } from "@/lib/jr-email";
import { verifySessionToken } from "@/lib/session";
import { syncJrWhoCanReadForAssignmentId } from "@/lib/jr-who-can-read";
import { getRequestBaseUrl, withRequestBasePath } from "@/lib/request-base-url";

export const runtime = "nodejs";

type TeamMemberInput = {
  id?: string;
  name?: string;
  department?: string | null;
  costCenter?: string | null;
  email?: string | null;
};

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) {
    redirect(withRequestBasePath(request, "/login"));
  }

  const user = await verifySessionToken(token);
  const formData = await request.formData();
  const assignmentId = getString(formData, "assignmentId");
  const teamMembersText = getString(formData, "teamMembers");

  if (!assignmentId) {
    redirect(withRequestBasePath(request, "/technician-jr"));
  }

  const members = parseTeamMembers(teamMembersText);

  try {
    await acceptJrAssignment(assignmentId, user);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Accept failed";
    redirect(withRequestBasePath(request, `/technician-jr?error=${encodeURIComponent(message)}`));
  }

  try {
    if (members.length > 0) {
      await addJrAssignmentTeamMembers({
        assignmentId,
        user,
        members: members.map((member) => ({
          empNo: member.id || "",
          empName: member.name || "",
          dept: member.department || "",
          costCenter: member.costCenter || "",
          email: member.email || "",
        })),
      });
    }
  } catch (teamError) {
    console.error("[assignment] team member sync after accept failed", teamError);
  }

  try {
    await syncJrWhoCanReadForAssignmentId(assignmentId, [
      user.id,
      user.username,
      user.name,
      user.email,
      ...members.flatMap((member) => [member.id, member.name, member.email]),
    ]);
  } catch (syncError) {
    console.error("[assignment] whoCanRead sync after accept failed", syncError);
  }

  let cmmsSyncFailed = false;

  try {
    await syncAcceptedJrToCmmsHist({
      assignmentId,
      user,
    });
  } catch (cmmsError) {
    cmmsSyncFailed = true;
    console.error("[cmms] hist sync failed", {
      assignmentId,
      userId: user.id,
      error: cmmsError,
    });
  }

  await sendJrAssignmentAcceptedEmailFromAssignment({
    assignmentId,
    acceptedBy: user,
    requestOrigin: getRequestBaseUrl(request),
  }).catch((mailError) => {
    console.error("[mail] assignment accepted notification failed", mailError);
  });

  const acceptedPath = cmmsSyncFailed
    ? "/technician-jr?accepted=1&cmmsSync=failed"
    : "/technician-jr?accepted=1";

  redirect(withRequestBasePath(request, acceptedPath));
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function parseTeamMembers(value: string) {
  if (!value) return [] as TeamMemberInput[];

  try {
    const members = JSON.parse(value) as TeamMemberInput[];
    return Array.isArray(members) ? members : [];
  } catch {
    return [];
  }
}

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { syncAcceptedJrToCmmsHist } from "@/lib/cmms-jrb";
import { acceptJrAssignment, addJrAssignmentTeamMembers } from "@/lib/jr-assignment";
import { sendJrAssignmentAcceptedEmailFromAssignment } from "@/lib/jr-email";
import { verifySessionToken } from "@/lib/session";
import { syncJrWhoCanReadForAssignmentId } from "@/lib/jr-who-can-read";
import { withAppBasePath } from "@/lib/app-paths";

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
    redirect(withAppBasePath("/login"));
  }

  const user = await verifySessionToken(token);
  const formData = await request.formData();
  const assignmentId = getString(formData, "assignmentId");
  const teamMembersText = getString(formData, "teamMembers");

  if (!assignmentId) {
    redirect(withAppBasePath("/technician-jr"));
  }

  try {
    await acceptJrAssignment(assignmentId, user);
    const members = parseTeamMembers(teamMembersText);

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

    await syncJrWhoCanReadForAssignmentId(assignmentId, [
      user.id,
      user.username,
      user.name,
      user.email,
      ...members.flatMap((member) => [member.id, member.name, member.email]),
    ]);

    await syncAcceptedJrToCmmsHist({
      assignmentId,
      user,
    }).catch((cmmsError) => {
      console.error("[cmms] hist sync failed", cmmsError);
    });

    await sendJrAssignmentAcceptedEmailFromAssignment({
      assignmentId,
      acceptedBy: user,
      requestOrigin: new URL(request.url).origin,
    }).catch((mailError) => {
      console.error("[mail] assignment accepted notification failed", mailError);
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Accept failed";
    redirect(withAppBasePath(`/technician-jr?error=${encodeURIComponent(message)}`));
  }

  redirect(withAppBasePath("/technician-jr?accepted=1"));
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

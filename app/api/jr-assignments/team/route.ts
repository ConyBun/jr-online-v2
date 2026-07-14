import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { addJrAssignmentTeamMembers } from "@/lib/jr-assignment";
import { verifySessionToken } from "@/lib/session";
import { syncJrWhoCanReadForAssignmentId } from "@/lib/jr-who-can-read";
import { withRequestBasePath } from "@/lib/request-base-url";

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

  let members: TeamMemberInput[] = [];

  try {
    members = JSON.parse(teamMembersText || "[]") as TeamMemberInput[];
  } catch {
    members = [];
  }

  try {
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
    await syncJrWhoCanReadForAssignmentId(assignmentId, [
      user.id,
      user.username,
      user.name,
      user.email,
      ...members.flatMap((member) => [member.id, member.name, member.email]),
    ]);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Add team failed";
    redirect(withRequestBasePath(request, `/technician-jr?error=${encodeURIComponent(message)}`));
  }

  redirect(withRequestBasePath(request, "/technician-jr?teamSaved=1"));
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

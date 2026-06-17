import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { assignJrToTechnicians, type AssignmentUnitCode } from "@/lib/jr-assignment";
import { verifySessionToken } from "@/lib/session";

export const runtime = "nodejs";

const unitCodes = ["M", "UT", "ENG"] as const;

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) {
    redirect("/login");
  }

  const user = await verifySessionToken(token);
  const formData = await request.formData();
  const jrId = getString(formData, "jrId");

  if (!jrId) {
    redirect("/assigned-jr");
  }

  const assignments = unitCodes
    .map((unit) => ({
      unit,
      teamCode: getString(formData, `${unit}_teamCode`),
      empNo: getString(formData, `${unit}_empNo`),
      empName: getString(formData, `${unit}_empName`),
      dept: getString(formData, `${unit}_dept`),
      costCenter: getString(formData, `${unit}_costCenter`),
      email: getString(formData, `${unit}_email`),
    }))
    .filter((assignment) => assignment.empNo && assignment.empName) as Array<{
      unit: AssignmentUnitCode;
      teamCode: string;
      empNo: string;
      empName: string;
      dept: string;
      costCenter: string;
      email: string;
    }>;

  try {
    await assignJrToTechnicians(
      {
        jrId,
        assignments,
      },
      user,
      new URL(request.url).origin,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Assign failed";
    redirect(`/assigned-jr?jrId=${encodeURIComponent(jrId)}&error=${encodeURIComponent(message)}`);
  }

  redirect(`/assigned-jr?jrId=${encodeURIComponent(jrId)}&assigned=1`);
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

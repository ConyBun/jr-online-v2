import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { assignJrToTechnicians, type AssignmentUnitCode } from "@/lib/jr-assignment";
import { verifySessionToken } from "@/lib/session";
import { getRequestBaseUrl, withRequestBasePath } from "@/lib/request-base-url";

export const runtime = "nodejs";

const unitCodes = ["M", "UT", "ENG"] as const;

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) {
    redirect(withRequestBasePath(request, "/login"));
  }

  const user = await verifySessionToken(token);
  const formData = await request.formData();
  const jrId = getString(formData, "jrId");

  if (!jrId) {
    redirect(withRequestBasePath(request, "/assigned-jr"));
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
      getRequestBaseUrl(request),
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Assign failed";
    redirect(
      withRequestBasePath(
        request,
        `/assigned-jr?jrId=${encodeURIComponent(jrId)}&error=${encodeURIComponent(message)}`,
      ),
    );
  }

  redirect(withRequestBasePath(request, `/assigned-jr?jrId=${encodeURIComponent(jrId)}&assigned=1`));
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

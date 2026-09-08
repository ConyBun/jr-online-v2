import { cookies } from "next/headers";
import { updateAssignedJrProblemCode } from "@/lib/jr-assignment";
import { verifySessionToken } from "@/lib/session";

export const runtime = "nodejs";

export async function PATCH(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const user = await verifySessionToken(token);
    const body = (await request.json()) as { jrId?: unknown; problemCode?: unknown; problemDetail?: unknown };
    const jrId = typeof body.jrId === "string" ? body.jrId : "";
    const problemCode = typeof body.problemCode === "string" ? body.problemCode : "";
    const problemDetail = typeof body.problemDetail === "string" ? body.problemDetail : "";

    await updateAssignedJrProblemCode({ jrId, problemCode, problemDetail, user });

    return Response.json({ success: true });
  } catch (error) {
    console.error("[assignment-problem-code] update failed", error);

    return Response.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Update problem code failed",
      },
      { status: 400 },
    );
  }
}

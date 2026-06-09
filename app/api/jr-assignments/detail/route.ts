import { cookies } from "next/headers";
import { updateAssignedJrDetail } from "@/lib/jr-assignment";
import { verifySessionToken } from "@/lib/session";

export const runtime = "nodejs";

export async function PATCH(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) {
    return Response.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );
  }

  try {
    const user = await verifySessionToken(token);
    const body = (await request.json()) as {
      jrId?: unknown;
      detail?: unknown;
    };
    const jrId = typeof body.jrId === "string" ? body.jrId : "";
    const detail = typeof body.detail === "string" ? body.detail : "";

    await updateAssignedJrDetail({ jrId, detail, user });

    return Response.json({ success: true });
  } catch (error) {
    console.error("[assignment-detail] update failed", error);

    return Response.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Update work detail failed",
      },
      { status: 400 },
    );
  }
}

import { cookies } from "next/headers";
import {
  getJrCcSuggestions,
  JrCcFavoriteError,
  saveJrCcPreference,
} from "@/lib/jr-cc-favorites";
import { verifySessionToken } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const data = await getJrCcSuggestions(user);
    return Response.json(
      { success: true, data },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("[employee-lookup-preferences] load failed", error);
    return Response.json(
      { success: false, error: "ไม่สามารถโหลดรายการพนักงานได้" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ success: false, error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return Response.json({ success: false, error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }

  const input = body as Record<string, unknown>;
  const action = typeof input.action === "string" ? input.action : "";
  const employeeId = typeof input.employeeId === "string" ? input.employeeId.trim() : "";
  const username = typeof input.username === "string" ? input.username.trim() : null;

  if (!employeeId || employeeId.length > 100 || (username?.length ?? 0) > 100) {
    return Response.json({ success: false, error: "ข้อมูลพนักงานไม่ถูกต้อง" }, { status: 400 });
  }

  if (action !== "touch" && action !== "favorite") {
    return Response.json({ success: false, error: "Action ไม่ถูกต้อง" }, { status: 400 });
  }

  if (action === "favorite" && typeof input.favorite !== "boolean") {
    return Response.json({ success: false, error: "สถานะรายการโปรดไม่ถูกต้อง" }, { status: 400 });
  }

  try {
    const data = await saveJrCcPreference({
      user,
      employeeId,
      username,
      favorite: action === "favorite" ? input.favorite === true : undefined,
    });
    return Response.json(
      { success: true, data },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof JrCcFavoriteError) {
      return Response.json({ success: false, error: error.message }, { status: 400 });
    }

    console.error("[employee-lookup-preferences] save failed", error);
    return Response.json(
      { success: false, error: "ไม่สามารถบันทึกรายการพนักงานได้" },
      { status: 500 },
    );
  }
}

async function getSessionUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;
  if (!token) return null;

  try {
    return await verifySessionToken(token);
  } catch {
    return null;
  }
}

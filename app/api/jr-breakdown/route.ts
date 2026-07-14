import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { sendBreakdownInspectionEmail } from "@/lib/jr-breakdown";
import { verifySessionToken } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("session")?.value;

    if (!token) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 },
      );
    }

    const user = await verifySessionToken(token);
    const formData = await request.formData();
    const result = await sendBreakdownInspectionEmail({ formData, user });

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error("[jr-breakdown] submit failed", error);

    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "JR Breakdown submit failed",
      },
      { status: 400 },
    );
  }
}

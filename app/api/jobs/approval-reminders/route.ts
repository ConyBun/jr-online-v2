import { NextResponse } from "next/server";
import { sendOverdueApprovalReminderNotifications } from "@/lib/jr-email";
import { getRequestBaseUrl } from "@/lib/request-base-url";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const configuredSecret = process.env.JOB_SECRET?.trim();
  const requestSecret = request.headers.get("x-job-secret")?.trim();

  if (!configuredSecret) {
    return NextResponse.json(
      {
        success: false,
        error: "JOB_SECRET is not configured",
      },
      {
        status: 500,
      },
    );
  }

  if (!requestSecret || requestSecret !== configuredSecret) {
    return NextResponse.json(
      {
        success: false,
        error: "Unauthorized job request",
      },
      {
        status: 401,
      },
    );
  }

  try {
    const result = await sendOverdueApprovalReminderNotifications({
      requestOrigin: getRequestBaseUrl(request),
    });

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error("[job] approval reminder failed", error);

    return NextResponse.json(
      {
        success: false,
        error: "Approval reminder job failed",
      },
      {
        status: 500,
      },
    );
  }
}

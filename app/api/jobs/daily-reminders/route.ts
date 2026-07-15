import { NextResponse } from "next/server";
import {
  sendOverdueApprovalReminderNotifications,
  sendOverdueCenterAdminNotifications,
  sendOverdueCenterPlantNotifications,
  sendOverdueTechnicianAcceptReminderNotifications,
} from "@/lib/jr-email";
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

  const requestOrigin = getRequestBaseUrl(request);
  const searchParams = new URL(request.url).searchParams;
  const dryRun = searchParams.get("dryRun") === "1";
  const detail = dryRun && searchParams.get("detail") === "1";

  try {
    const [approval, centerPlant, centerAdmin, technicianAccept] = await Promise.all([
      runReminderTask("approval", () =>
        sendOverdueApprovalReminderNotifications({
          requestOrigin,
          dryRun,
          detail,
        }),
      ),
      runReminderTask("centerPlant", () =>
        sendOverdueCenterPlantNotifications({
          requestOrigin,
          dryRun,
          detail,
        }),
      ),
      runReminderTask("centerAdmin", () =>
        sendOverdueCenterAdminNotifications({
          requestOrigin,
          dryRun,
          detail,
        }),
      ),
      runReminderTask("technicianAccept", () =>
        sendOverdueTechnicianAcceptReminderNotifications({
          requestOrigin,
          dryRun,
          detail,
        }),
      ),
    ]);

    return NextResponse.json({
      success: true,
      dryRun,
      detail,
      data: {
        approval,
        centerPlant,
        centerAdmin,
        technicianAccept,
      },
    });
  } catch (error) {
    console.error("[job] daily reminders failed", error);

    return NextResponse.json(
      {
        success: false,
        error: "Daily reminders job failed",
      },
      {
        status: 500,
      },
    );
  }
}

async function runReminderTask(
  name: string,
  task: () => Promise<unknown>,
) {
  try {
    return await task();
  } catch (error) {
    console.error(`[job] ${name} reminder failed`, error);

    return {
      status: "error" as const,
      notified: 0,
      skipped: 0,
      error: error instanceof Error ? error.message : "Unknown reminder error",
    };
  }
}

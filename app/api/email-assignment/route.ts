import { redirect } from "next/navigation";
import { syncAcceptedJrToCmmsHist } from "@/lib/cmms-jrb";
import {
  acceptJrAssignment,
  rejectJrAssignment,
} from "@/lib/jr-assignment";
import {
  getAssignmentToken,
  markAssignmentTokenUsed,
} from "@/lib/jr-assignment-token";
import {
  sendJrAssignmentAcceptedEmailFromAssignment,
  sendJrAssignmentRejectedEmailFromAssignment,
} from "@/lib/jr-email";
import type { SessionUser } from "@/lib/session";
import { syncJrWhoCanReadForAssignmentId } from "@/lib/jr-who-can-read";
import { withAppBasePath } from "@/lib/app-paths";
import { getRequestBaseUrl } from "@/lib/request-base-url";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const requestOrigin = getRequestBaseUrl(request);
  const formData = await request.formData();
  const token = getString(formData, "token");
  const action = normalizeAction(getString(formData, "action"));
  const remark = getString(formData, "remark");
  const tokenRow = token ? await getAssignmentToken(token) : null;

  if (!tokenRow) {
    redirect(withAppBasePath("/email-assignment/result?status=invalid"));
  }

  if (action === "REJECT" && !remark) {
    redirect(
      withAppBasePath(
        `/email-assignment?token=${encodeURIComponent(token)}&action=REJECT&error=remark`,
      ),
    );
  }

  const actor = buildAssignmentActor(tokenRow);

  let resultStatus: "accepted" | "rejected" = "accepted";
  let cmmsSyncFailed = false;

  try {
    if (action === "ACCEPT") {
      await acceptJrAssignment(tokenRow.jr_atok_asg_id, actor);
      await syncJrWhoCanReadForAssignmentId(tokenRow.jr_atok_asg_id, [
        tokenRow.jr_atok_emp_no,
        tokenRow.jr_asg_emp_no,
        tokenRow.jr_asg_emp_name,
        tokenRow.jr_asg_email,
        actor.username,
        actor.email,
      ]);
      try {
        await syncAcceptedJrToCmmsHist({
          assignmentId: tokenRow.jr_atok_asg_id,
          user: actor,
        });
      } catch (cmmsError) {
        cmmsSyncFailed = true;
        console.error("[cmms] hist sync failed", {
          assignmentId: tokenRow.jr_atok_asg_id,
          userId: actor.id,
          error: cmmsError,
        });
      }
      await sendJrAssignmentAcceptedEmailFromAssignment({
        assignmentId: tokenRow.jr_atok_asg_id,
        acceptedBy: actor,
        requestOrigin,
      }).catch((mailError) => {
        console.error("[mail] assignment accepted notification failed", mailError);
      });
      await markAssignmentTokenUsed(token, tokenRow.jr_atok_emp_no);
    } else {
      resultStatus = "rejected";
      await rejectJrAssignment({
        assignmentId: tokenRow.jr_atok_asg_id,
        remark,
        user: actor,
      });
      await syncJrWhoCanReadForAssignmentId(tokenRow.jr_atok_asg_id);
      await sendJrAssignmentRejectedEmailFromAssignment({
        assignmentId: tokenRow.jr_atok_asg_id,
        remark,
        rejectedBy: actor,
        requestOrigin,
      }).catch((mailError) => {
        console.error("[mail] assignment reject notification failed", mailError);
      });
      await markAssignmentTokenUsed(token, tokenRow.jr_atok_emp_no);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Assignment action failed";
    redirect(
      withAppBasePath(
        `/email-assignment/result?status=failed&message=${encodeURIComponent(message)}`,
      ),
    );
  }

  redirect(
    withAppBasePath(
      `/email-assignment/result?status=${resultStatus}&jrNo=${encodeURIComponent(tokenRow.jr_atok_req_no || "")}${cmmsSyncFailed ? "&cmmsSync=failed" : ""}`,
    ),
  );
}

function buildAssignmentActor(tokenRow: NonNullable<Awaited<ReturnType<typeof getAssignmentToken>>>): SessionUser {
  const username = tokenRow.jr_asg_emp_user_id || tokenRow.jr_atok_emp_no;

  return {
    id: tokenRow.jr_atok_emp_no,
    username,
    name: tokenRow.jr_asg_emp_name || tokenRow.jr_atok_emp_no,
    email: tokenRow.jr_asg_email,
    department: null,
    costCenter: null,
    companyCode: null,
    plantCode: null,
  };
}

function normalizeAction(value: string) {
  return value === "REJECT" ? "REJECT" : "ACCEPT";
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

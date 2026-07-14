import { redirect } from "next/navigation";
import {
  getApprovalToken,
  getApprovalTokenState,
  markApprovalTokenUsed,
} from "@/lib/jr-approval-token";
import { getApprovalAction, JrApprovalError, processJrApproval } from "@/lib/jr-approval";
import { withAppBasePath } from "@/lib/app-paths";
import { getRequestBaseUrl } from "@/lib/request-base-url";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const token = searchParams.get("token")?.trim() ?? "";
  const action = getApprovalAction(searchParams.get("action")?.trim() ?? "");
  const tokenRow = token ? await getApprovalToken(token) : null;
  const approvalAction = action || tokenRow?.jr_tok_action;

  if (!tokenRow || !approvalAction) {
    const tokenState = token ? await getApprovalTokenState(token) : null;

    if (tokenState && isAlreadyProcessedToken(tokenState)) {
      redirect(
        withAppBasePath(
          `/email-approval/result?status=processed&jrNo=${encodeURIComponent(tokenState.jr_tok_req_no || "")}`,
        ),
      );
    }

    redirect(withAppBasePath("/email-approval/result?status=invalid"));
  }

  redirect(
    withAppBasePath(
      `/email-approval?token=${encodeURIComponent(token)}&action=${encodeURIComponent(approvalAction)}`,
    ),
  );
}

export async function POST(request: Request) {
  const requestOrigin = getRequestBaseUrl(request);
  const formData = await request.formData();
  const token = getString(formData, "token");
  const action = getApprovalAction(getString(formData, "action"));
  const remark = getString(formData, "remark");
  const returnTo = normalizeReturnTo(getString(formData, "returnTo"));
  const tokenRow = token ? await getApprovalToken(token) : null;
  const approvalAction = action || tokenRow?.jr_tok_action;

  if (!tokenRow || !approvalAction) {
    redirect(withAppBasePath("/email-approval/result?status=invalid"));
  }

  if (approvalAction !== "APPROVED" && !remark) {
    redirect(
      withAppBasePath(
        `/email-approval?token=${encodeURIComponent(token)}&action=${encodeURIComponent(approvalAction)}&error=remark${returnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : ""}`,
      ),
    );
  }

  try {
    await processJrApproval({
      jrId: tokenRow.jr_tok_req_id,
      action: approvalAction,
      actorId: tokenRow.jr_tok_emp_no,
      remark,
      requestOrigin,
      bypassActorCheck: true,
      awaitNotifications: true,
    });
    await markApprovalTokenUsed(token, tokenRow.jr_tok_emp_no);
  } catch (error) {
    if (error instanceof JrApprovalError) {
      redirect(withAppBasePath(`/email-approval/result?status=failed&message=${encodeURIComponent(error.message)}`));
    }

    throw error;
  }

  redirect(
    withAppBasePath(
      `/email-approval/result?status=${approvalAction.toLowerCase()}&jrNo=${encodeURIComponent(tokenRow.jr_req_no)}${returnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : ""}`,
    ),
  );
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function normalizeReturnTo(value: string) {
  if (value === "/approval-jr") {
    return value;
  }

  return "";
}

function isAlreadyProcessedToken(tokenState: Awaited<ReturnType<typeof getApprovalTokenState>>) {
  if (!tokenState) return false;

  return Boolean(
    tokenState.jr_tok_used_dt ||
      tokenState.jr_tok_status === "USED" ||
      tokenState.jr_req_status !== "WAIT_APPROVE" ||
      tokenState.jr_appr_status !== "WAIT",
  );
}

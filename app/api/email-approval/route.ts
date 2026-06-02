import { redirect } from "next/navigation";
import { getApprovalToken, markApprovalTokenUsed } from "@/lib/jr-approval-token";
import { JrApprovalError, processJrApproval } from "@/lib/jr-approval";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const token = searchParams.get("token")?.trim() ?? "";
  const tokenRow = token ? await getApprovalToken(token) : null;

  if (!tokenRow || tokenRow.jr_tok_action !== "APPROVED") {
    redirect("/email-approval/result?status=invalid");
  }

  try {
    await processJrApproval({
      jrId: tokenRow.jr_tok_req_id,
      action: tokenRow.jr_tok_action,
      actorId: tokenRow.jr_tok_emp_no,
      remark: "",
      requestOrigin: origin,
      bypassActorCheck: true,
    });
    await markApprovalTokenUsed(token, tokenRow.jr_tok_emp_no);
  } catch (error) {
    if (error instanceof JrApprovalError) {
      redirect(`/email-approval/result?status=failed&message=${encodeURIComponent(error.message)}`);
    }

    throw error;
  }

  redirect(`/email-approval/result?status=approved&jrNo=${encodeURIComponent(tokenRow.jr_req_no)}`);
}

export async function POST(request: Request) {
  const { origin } = new URL(request.url);
  const formData = await request.formData();
  const token = getString(formData, "token");
  const remark = getString(formData, "remark");
  const returnTo = normalizeReturnTo(getString(formData, "returnTo"));
  const tokenRow = token ? await getApprovalToken(token) : null;

  if (!tokenRow) {
    redirect("/email-approval/result?status=invalid");
  }

  if (tokenRow.jr_tok_action !== "APPROVED" && !remark) {
    redirect(
      `/email-approval?token=${encodeURIComponent(token)}&error=remark${returnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : ""}`,
    );
  }

  try {
    await processJrApproval({
      jrId: tokenRow.jr_tok_req_id,
      action: tokenRow.jr_tok_action,
      actorId: tokenRow.jr_tok_emp_no,
      remark,
      requestOrigin: origin,
      bypassActorCheck: true,
    });
    await markApprovalTokenUsed(token, tokenRow.jr_tok_emp_no);
  } catch (error) {
    if (error instanceof JrApprovalError) {
      redirect(`/email-approval/result?status=failed&message=${encodeURIComponent(error.message)}`);
    }

    throw error;
  }

  redirect(
    `/email-approval/result?status=${tokenRow.jr_tok_action.toLowerCase()}&jrNo=${encodeURIComponent(tokenRow.jr_req_no)}${returnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : ""}`,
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

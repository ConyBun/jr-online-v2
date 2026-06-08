import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import {
  getApprovalAction,
  getPendingApprovalsForViewer,
  type ApprovalAction,
} from "@/lib/jr-approval";
import { createApprovalTokens } from "@/lib/jr-approval-token";
import { verifySessionToken } from "@/lib/session";

export const runtime = "nodejs";

type CurrentApprovalRow = {
  jr_appr_id: string;
  jr_appr_emp_no: string | null;
};

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) {
    redirect("/login");
  }

  const user = await verifySessionToken(token);
  const formData = await request.formData();
  const jrId = getString(formData, "jrId");
  const action = getApprovalAction(getString(formData, "action"));

  if (!jrId || !action) {
    redirect("/approval-jr");
  }

  const pendingApprovals = await getPendingApprovalsForViewer(user);
  const canUseApprovalLink = pendingApprovals.some((approval) => approval.jr_req_id === jrId);

  if (!canUseApprovalLink) {
    redirect("/approval-jr");
  }

  const currentApproval = await getCurrentApprovalForToken(jrId);

  if (!currentApproval?.jr_appr_emp_no) {
    redirect("/approval-jr");
  }

  const tokens = await createApprovalTokens({
    jrReqId: jrId,
    jrApprId: currentApproval.jr_appr_id,
    empNo: currentApproval.jr_appr_emp_no,
    createdBy: user.id,
  });
  const actionToken = tokens[action as ApprovalAction];

  redirect(
    `/email-approval?token=${encodeURIComponent(actionToken)}&action=${encodeURIComponent(action)}&returnTo=${encodeURIComponent("/approval-jr")}`,
  );
}

async function getCurrentApprovalForToken(jrId: string) {
  const rows = await prisma.$queryRaw<CurrentApprovalRow[]>`
    SELECT TOP (1)
      CONVERT(varchar(30), ap.jr_appr_id) AS jr_appr_id,
      ap.jr_appr_emp_no
    FROM dbo.jr_req r
    JOIN dbo.jr_appr ap
      ON ap.jr_appr_req_id = r.jr_req_id
    WHERE r.jr_req_id = ${jrId}
      AND r.jr_req_status = ${"WAIT_APPROVE"}
      AND ap.jr_appr_status = ${"WAIT"}
    ORDER BY ap.jr_appr_seq ASC
  `;

  return rows[0] ?? null;
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

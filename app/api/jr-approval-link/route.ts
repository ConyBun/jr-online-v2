import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import { withFreshDb } from "@/lib/db-fresh";
import {
  getApprovalAction,
  type ApprovalAction,
} from "@/lib/jr-approval";
import { createApprovalTokens } from "@/lib/jr-approval-token";
import { verifySessionToken } from "@/lib/session";
import { withAppBasePath } from "@/lib/app-paths";

export const runtime = "nodejs";

type CurrentApprovalRow = {
  jr_appr_id: string;
  jr_appr_emp_no: string | null;
};

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) {
    redirect(withAppBasePath("/login"));
  }

  const user = await verifySessionToken(token);
  const formData = await request.formData();
  const jrId = getString(formData, "jrId");
  const action = getApprovalAction(getString(formData, "action"));

  if (!jrId || !action) {
    redirect(withAppBasePath("/approval-jr"));
  }

  const currentApproval = await getCurrentApprovalForToken(jrId);

  if (!currentApproval?.jr_appr_emp_no) {
    redirect(withAppBasePath("/approval-jr"));
  }

  const viewerIds = await getApprovalViewerIds(user);

  if (!viewerIds.includes(currentApproval.jr_appr_emp_no.trim().toUpperCase())) {
    redirect(withAppBasePath("/approval-jr"));
  }

  const tokens = await createApprovalTokens({
    jrReqId: jrId,
    jrApprId: currentApproval.jr_appr_id,
    empNo: currentApproval.jr_appr_emp_no,
    createdBy: user.id,
  });
  const actionToken = tokens[action as ApprovalAction];

  redirect(
    withAppBasePath(
      `/email-approval?token=${encodeURIComponent(actionToken)}&action=${encodeURIComponent(action)}&returnTo=${encodeURIComponent("/approval-jr")}`,
    ),
  );
}

async function getCurrentApprovalForToken(jrId: string) {
  const rows = await withFreshDb((db) =>
    db.$queryRaw<CurrentApprovalRow[]>`
      SELECT TOP (1)
        CONVERT(varchar(30), ap.jr_appr_id) AS jr_appr_id,
        ap.jr_appr_emp_no
      FROM dbo.jr_req r
      JOIN dbo.jr_appr ap
        ON ap.jr_appr_req_id = r.jr_req_id
      WHERE r.jr_req_id = ${jrId}
        AND r.jr_req_status = ${"WAIT_APPROVE"}
        AND ISNULL(r.jr_req_is_active, 1) = 1
        AND ap.jr_appr_status = ${"WAIT"}
      ORDER BY ap.jr_appr_seq ASC
    `,
  );

  return rows[0] ?? null;
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

async function getApprovalViewerIds(user: {
  id?: string | null;
  username?: string | null;
  email?: string | null;
}) {
  const lookupValues = Array.from(
    new Set(
      [user.id, user.username, user.email]
        .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
        .flatMap((value) => {
          const trimmed = value.trim();
          return [trimmed, trimmed.toUpperCase(), trimmed.toLowerCase()];
        }),
    ),
  );

  if (lookupValues.length === 0) {
    return [];
  }

  const rows = await withFreshDb((db) =>
    db.$queryRaw<
      Array<{
        emp_person_num: string | null;
        emp_scg_emp_id: string | null;
        emp_user_id: string | null;
        emp_email_bus: string | null;
      }>
    >`
      SELECT TOP (1)
        emp_person_num,
        emp_scg_emp_id,
        emp_user_id,
        emp_email_bus
      FROM dbo.emp_mstr
      WHERE emp_user_id IN (${Prisma.join(lookupValues)})
         OR emp_email_bus IN (${Prisma.join(lookupValues)})
         OR emp_person_num IN (${Prisma.join(lookupValues)})
         OR emp_scg_emp_id IN (${Prisma.join(lookupValues)})
    `,
  );

  return Array.from(
    new Set(
      [
        user.id,
        user.username,
        user.email,
        rows[0]?.emp_person_num,
        rows[0]?.emp_scg_emp_id,
        rows[0]?.emp_user_id,
        rows[0]?.emp_email_bus,
      ]
        .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
        .map((value) => value.trim().toUpperCase()),
    ),
  );
}

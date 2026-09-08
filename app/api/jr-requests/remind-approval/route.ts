import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { sendJrApprovalEmailFromRequest } from "@/lib/jr-email";
import { ensureJrReferenceColumns } from "@/lib/jr-reference-columns";
import { isAdminUser } from "@/lib/roles";
import { verifySessionToken } from "@/lib/session";
import { withAppBasePath } from "@/lib/app-paths";
import { getRequestBaseUrl } from "@/lib/request-base-url";

export const runtime = "nodejs";

type RemindableJrRow = {
  jr_req_id: string;
  jr_req_no: string;
};

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) {
    redirect(withAppBasePath("/login"));
  }

  const user = await verifySessionToken(token);
  const isAdmin = await isAdminUser(user);
  await ensureJrReferenceColumns();
  const formData = await request.formData();
  const jrId = getString(formData, "jrId");

  if (!jrId) {
    redirect(withAppBasePath("/my-jr"));
  }

  const rows = await prisma.$queryRaw<RemindableJrRow[]>`
    SELECT TOP (1)
      CONVERT(varchar(30), jr_req_id) AS jr_req_id,
      jr_req_no
    FROM dbo.jr_req
    WHERE jr_req_id = ${jrId}
      AND jr_req_status = ${"WAIT_APPROVE"}
      AND ISNULL(jr_req_is_active, 1) = 1
      AND (
        jr_req_emp_no = ${user.id}
        OR ${isAdmin ? 1 : 0} = 1
      )
  `;

  if (!rows[0]) {
    return new Response("JR is not waiting approval or you are not allowed.", {
      status: 403,
    });
  }

  await sendJrApprovalEmailFromRequest(
    jrId,
    getRequestBaseUrl(request),
  ).catch((error) => {
    console.error("[mail] approval reminder failed", error);
  });

  await prisma.$executeRaw`
    INSERT INTO dbo.jr_log (
      jr_log_req_id,
      jr_log_req_no,
      jr_log_action,
      jr_log_from,
      jr_log_to,
      jr_log_by,
      jr_log_dt,
      jr_log_remark
    )
    VALUES (
      ${jrId},
      ${rows[0].jr_req_no},
      ${"REMIND_APPROVAL"},
      ${"WAIT_APPROVE"},
      ${"WAIT_APPROVE"},
      ${user.id},
      SYSDATETIME(),
      ${"Resend approval email and refresh email approval token"}
    )
  `;

  redirect(withAppBasePath(`/preview-jr?jrId=${encodeURIComponent(jrId)}&reminded=1`));
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

import { prisma } from "@/lib/db";
import { revokeApprovalTokensForRequest } from "@/lib/jr-approval-token";
import { sendJrRecallNotificationEmailFromRequest } from "@/lib/jr-email";
import { ensureJrReferenceColumns } from "@/lib/jr-reference-columns";
import { isAdminUser } from "@/lib/roles";
import { getDefaultStatusSeq, getDefaultStatusSeqSup, JR_STATUS } from "@/lib/jr-status";
import { getAuditUserId } from "@/lib/audit-user";
import type { SessionUser } from "@/lib/session";

type RecallableJrRow = {
  jr_req_id: string;
  jr_req_no: string;
  jr_req_status: string | null;
  jr_req_emp_no: string | null;
  jr_req_cr_by: string | null;
  jr_req_upd_by: string | null;
};

export class JrRecallError extends Error {
  constructor(
    message: string,
    public readonly code: "NOT_FOUND" | "FORBIDDEN" | "INVALID_STATUS",
  ) {
    super(message);
    this.name = "JrRecallError";
  }
}

export async function recallJrForRevision({
  jrId,
  user,
  requestOrigin,
}: {
  jrId: string;
  user: SessionUser;
  requestOrigin?: string;
}) {
  const isAdmin = await isAdminUser(user);
  const auditUserId = await getAuditUserId(user);
  await ensureJrReferenceColumns();

  const recalled = await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<RecallableJrRow[]>`
      SELECT TOP (1)
        CONVERT(varchar(30), jr_req_id) AS jr_req_id,
        jr_req_no,
        jr_req_status,
        jr_req_emp_no,
        jr_req_cr_by,
        jr_req_upd_by
      FROM dbo.jr_req WITH (UPDLOCK, HOLDLOCK)
      WHERE jr_req_id = ${jrId}
    `;
    const jr = rows[0];

    if (!jr) {
      throw new JrRecallError("JR was not found", "NOT_FOUND");
    }

    const canRecall = canUserRecall(jr, user);

    if (!canRecall && !isAdmin) {
      throw new JrRecallError("Only requester, creator, or admin can recall this JR", "FORBIDDEN");
    }

    if (jr.jr_req_status !== "WAIT_APPROVE") {
      throw new JrRecallError("Only waiting approval JR can be recalled", "INVALID_STATUS");
    }

    await tx.$executeRaw`
      UPDATE dbo.jr_req
      SET jr_req_status = ${JR_STATUS.REVISE},
          jr_req_status_seq = ${getDefaultStatusSeq(JR_STATUS.REVISE)},
          jr_req_status_seq_sup = ${getDefaultStatusSeqSup(JR_STATUS.REVISE)},
          jr_req_upd_by = ${auditUserId},
          jr_req_upd_dt = SYSDATETIME()
      WHERE jr_req_id = ${jrId}
        AND jr_req_status = ${"WAIT_APPROVE"}
    `;

    await tx.$executeRaw`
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
        ${jr.jr_req_no},
        ${"RECALL"},
        ${"WAIT_APPROVE"},
        ${"REVISE"},
        ${user.id},
        SYSDATETIME(),
        ${`JR ${jr.jr_req_no} recalled by requester for revision`}
      )
    `;

    return jr;
  });

  await revokeApprovalTokensForRequest(jrId, user.id);

  await sendJrRecallNotificationEmailFromRequest({
    jrReqId: jrId,
    actorName: `${user.id} / ${user.name || user.username}`,
    requestOrigin,
  }).catch((error) => {
    console.error("[mail] recall notification failed", error);
  });

  return recalled;
}

function canUserRecall(jr: RecallableJrRow, user: SessionUser) {
  const userValues = [user.id, user.username]
    .map((value) => value?.trim().toLowerCase())
    .filter((value): value is string => Boolean(value));
  const ownerValues = [jr.jr_req_emp_no, jr.jr_req_cr_by, jr.jr_req_upd_by]
    .map((value) => value?.trim().toLowerCase())
    .filter((value): value is string => Boolean(value));

  return userValues.some((userValue) => ownerValues.includes(userValue));
}

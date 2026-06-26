import { prisma } from "@/lib/db";
import { ensureJrAssignTable } from "@/lib/jr-assignment";
import { sendJrRequesterDecisionEmailFromRequest } from "@/lib/jr-email";
import { getDefaultStatusSeq, getDefaultStatusSeqSup, JR_STATUS } from "@/lib/jr-status";
import { syncJrWhoCanReadUsers } from "@/lib/jr-who-can-read";
import { hasRoleUser } from "@/lib/roles";
import { getAuditUserId } from "@/lib/audit-user";
import type { SessionUser } from "@/lib/session";

export type AssignmentDecisionAction = "REVISE" | "REJECTED";

type AssignmentDecisionRow = {
  jr_req_id: string;
  jr_req_no: string;
  jr_req_status: string | null;
};

export class JrAssignmentDecisionError extends Error {
  constructor(
    message: string,
    public code: "FORBIDDEN" | "INVALID_STATUS" | "NOT_FOUND" | "VALIDATION",
  ) {
    super(message);
  }
}

export async function decideJrFromAssignment({
  jrId,
  action,
  remark,
  user,
  requestOrigin,
}: {
  jrId: string;
  action: AssignmentDecisionAction;
  remark: string;
  user: SessionUser;
  requestOrigin?: string;
}) {
  await ensureJrAssignTable();

  const reason = remark.trim();

  if (!reason) {
    throw new JrAssignmentDecisionError("กรุณาระบุเหตุผลก่อนดำเนินการ", "VALIDATION");
  }

  if (reason.length > 1000) {
    throw new JrAssignmentDecisionError("เหตุผลต้องไม่เกิน 1000 ตัวอักษร", "VALIDATION");
  }

  const canDecide = await hasRoleUser(user, ["ADMIN", "DISPATCHER"]);
  const auditUserId = await getAuditUserId(user);

  if (!canDecide) {
    throw new JrAssignmentDecisionError("คุณไม่มีสิทธิ์ดำเนินการกับ JR นี้", "FORBIDDEN");
  }

  const decided = await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<AssignmentDecisionRow[]>`
      SELECT TOP (1)
        CONVERT(varchar(30), jr_req_id) AS jr_req_id,
        jr_req_no,
        jr_req_status
      FROM dbo.jr_req WITH (UPDLOCK, HOLDLOCK)
      WHERE jr_req_id = ${jrId}
    `;
    const jr = rows[0];

    if (!jr) {
      throw new JrAssignmentDecisionError("ไม่พบ JR นี้ในระบบ", "NOT_FOUND");
    }

    if (
      jr.jr_req_status !== JR_STATUS.WAIT_ASSIGN &&
      jr.jr_req_status !== JR_STATUS.WAIT_ACCEPT &&
      jr.jr_req_status !== JR_STATUS.APPROVED
    ) {
      throw new JrAssignmentDecisionError(
        "JR นี้ไม่อยู่ในสถานะที่ส่งกลับหรือ Reject จากหน้ามอบหมายงานได้",
        "INVALID_STATUS",
      );
    }

    await tx.$executeRaw`
      UPDATE dbo.jr_req
      SET jr_req_status = ${action},
          jr_req_status_seq = ${getDefaultStatusSeq(action)},
          jr_req_status_seq_sup = ${getDefaultStatusSeqSup(action)},
          jr_req_upd_by = ${auditUserId},
          jr_req_upd_dt = SYSDATETIME()
      WHERE jr_req_id = ${jrId}
    `;

    await tx.$executeRaw`
      UPDATE dbo.jr_assign
      SET jr_asg_status = ${"REJECTED"},
          jr_asg_remark = ${reason},
          jr_asg_upd_by = ${user.id},
          jr_asg_upd_dt = SYSDATETIME()
      WHERE jr_asg_req_id = ${jrId}
        AND jr_asg_status = ${"ASSIGNED"}
    `;

    await syncJrWhoCanReadUsers(tx, jrId);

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
        ${action === JR_STATUS.REVISE ? "DISPATCH_REVISE" : "DISPATCH_REJECT"},
        ${jr.jr_req_status || JR_STATUS.WAIT_ASSIGN},
        ${action},
        ${user.id},
        SYSDATETIME(),
        ${reason}
      )
    `;

    return jr;
  });

  await sendJrRequesterDecisionEmailFromRequest({
    jrReqId: jrId,
    action,
    remark: reason,
    requestOrigin,
  }).catch((error) => {
    console.error("[mail] assignment decision requester notification failed", error);
  });

  return decided;
}

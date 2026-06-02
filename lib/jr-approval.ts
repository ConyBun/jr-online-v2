import { prisma } from "@/lib/db";
import {
  sendJrApprovalEmailFromRequest,
  sendJrRequesterDecisionEmailFromRequest,
} from "@/lib/jr-email";
import { getDefaultStatusSeq, getDefaultStatusSeqSup, JR_STATUS } from "@/lib/jr-status";

export type ApprovalAction = "APPROVED" | "REJECTED" | "REVISE";

type CurrentApproverRow = {
  jr_req_id: string;
  jr_req_no: string;
  jr_req_status: string | null;
  jr_appr_id: string;
  jr_appr_seq: number;
  jr_appr_emp_no: string | null;
};

type NextApproverRow = {
  jr_appr_seq: number;
};

export class JrApprovalError extends Error {
  constructor(
    message: string,
    public readonly code: "NOT_FOUND" | "FORBIDDEN" | "INVALID_ACTION",
  ) {
    super(message);
    this.name = "JrApprovalError";
  }
}

export async function processJrApproval({
  jrId,
  action,
  actorId,
  remark,
  requestOrigin,
  allowLocalAdmin = false,
  allowAdminOverride = false,
  bypassActorCheck = false,
}: {
  jrId: string;
  action: ApprovalAction;
  actorId: string;
  remark: string;
  requestOrigin?: string;
  allowLocalAdmin?: boolean;
  allowAdminOverride?: boolean;
  bypassActorCheck?: boolean;
}) {
  const currentApprover = await getCurrentApprover(jrId);

  if (!currentApprover) {
    throw new JrApprovalError("Current approver was not found", "NOT_FOUND");
  }

  if (
    !bypassActorCheck &&
    currentApprover.jr_appr_emp_no !== actorId &&
    !(allowLocalAdmin && actorId === "LOCAL-ADMIN") &&
    !allowAdminOverride
  ) {
    throw new JrApprovalError("Approver is not allowed for this step", "FORBIDDEN");
  }

  let nextSeq: number | null = null;

  if (action === "APPROVED") {
    nextSeq = await approveCurrentStep(currentApprover, actorId, remark);
  } else {
    await closeRequestWithDecision(currentApprover, action, actorId, remark);
  }

  if (action === "APPROVED" && nextSeq) {
    await sendJrApprovalEmailFromRequest(
      currentApprover.jr_req_id,
      requestOrigin,
      nextSeq,
    ).catch((error) => {
      console.error("[mail] next approver notification failed", error);
    });
  }

  await sendJrRequesterDecisionEmailFromRequest({
    jrReqId: currentApprover.jr_req_id,
    action,
    remark,
    requestOrigin,
    nextSeq,
  }).catch((error) => {
    console.error("[mail] requester approval notification failed", error);
  });

  return {
    jrReqId: currentApprover.jr_req_id,
    jrNo: currentApprover.jr_req_no,
    nextSeq,
  };
}

async function approveCurrentStep(
  currentApprover: CurrentApproverRow,
  actorId: string,
  remark: string,
) {
  return await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      UPDATE dbo.jr_appr
      SET jr_appr_status = ${"APPROVED"},
          jr_appr_dt = SYSDATETIME(),
          jr_appr_remark = ${remark || null},
          jr_appr_upd_by = ${actorId},
          jr_appr_upd_dt = SYSDATETIME()
      WHERE jr_appr_id = ${currentApprover.jr_appr_id}
        AND jr_appr_status = ${"WAIT"}
    `;

    const nextRows = await tx.$queryRaw<NextApproverRow[]>`
      SELECT TOP (1) jr_appr_seq
      FROM dbo.jr_appr
      WHERE jr_appr_req_id = ${currentApprover.jr_req_id}
        AND jr_appr_status = ${"WAIT"}
      ORDER BY jr_appr_seq ASC
    `;
    const nextSeq = nextRows[0]?.jr_appr_seq ?? null;

    if (!nextSeq) {
      await tx.$executeRaw`
        UPDATE dbo.jr_req
        SET jr_req_status = ${JR_STATUS.WAIT_ASSIGN},
            jr_req_status_seq = ${getDefaultStatusSeq(JR_STATUS.WAIT_ASSIGN)},
            jr_req_status_seq_sup = ${getDefaultStatusSeqSup(JR_STATUS.WAIT_ASSIGN)},
            jr_req_upd_by = ${actorId},
            jr_req_upd_dt = SYSDATETIME()
        WHERE jr_req_id = ${currentApprover.jr_req_id}
      `;
    }

    await tx.$executeRaw`
      INSERT INTO dbo.jr_log (
        jr_log_req_id,
        jr_log_action,
        jr_log_from,
        jr_log_to,
        jr_log_by,
        jr_log_dt,
        jr_log_remark
      )
      VALUES (
        ${currentApprover.jr_req_id},
        ${"APPROVE"},
        ${"WAIT_APPROVE"},
        ${nextSeq ? "WAIT_APPROVE" : "WAIT_ASSIGN"},
        ${actorId},
        SYSDATETIME(),
        ${remark || `Approve step ${currentApprover.jr_appr_seq}`}
      )
    `;

    return nextSeq;
  });
}

async function closeRequestWithDecision(
  currentApprover: CurrentApproverRow,
  action: "REJECTED" | "REVISE",
  actorId: string,
  remark: string,
) {
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      UPDATE dbo.jr_appr
      SET jr_appr_status = ${action},
          jr_appr_dt = SYSDATETIME(),
          jr_appr_remark = ${remark || null},
          jr_appr_upd_by = ${actorId},
          jr_appr_upd_dt = SYSDATETIME()
      WHERE jr_appr_id = ${currentApprover.jr_appr_id}
        AND jr_appr_status = ${"WAIT"}
    `;

    await tx.$executeRaw`
      UPDATE dbo.jr_req
      SET jr_req_status = ${action},
          jr_req_status_seq = ${getDefaultStatusSeq(action)},
          jr_req_status_seq_sup = ${getDefaultStatusSeqSup(action)},
          jr_req_upd_by = ${actorId},
          jr_req_upd_dt = SYSDATETIME()
      WHERE jr_req_id = ${currentApprover.jr_req_id}
    `;

    await tx.$executeRaw`
      INSERT INTO dbo.jr_log (
        jr_log_req_id,
        jr_log_action,
        jr_log_from,
        jr_log_to,
        jr_log_by,
        jr_log_dt,
        jr_log_remark
      )
      VALUES (
        ${currentApprover.jr_req_id},
        ${action === "REJECTED" ? "REJECT" : "REVISE"},
        ${"WAIT_APPROVE"},
        ${action},
        ${actorId},
        SYSDATETIME(),
        ${remark || action}
      )
    `;
  });
}

async function getCurrentApprover(jrId: string) {
  const rows = await prisma.$queryRaw<CurrentApproverRow[]>`
    SELECT TOP (1)
      CONVERT(varchar(30), r.jr_req_id) AS jr_req_id,
      r.jr_req_no,
      r.jr_req_status,
      CONVERT(varchar(30), ap.jr_appr_id) AS jr_appr_id,
      ap.jr_appr_seq,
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

export function getApprovalAction(value: string): ApprovalAction | "" {
  if (value === "APPROVED" || value === "REJECTED" || value === "REVISE") {
    return value;
  }

  return "";
}

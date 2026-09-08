import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { withFreshDb } from "@/lib/db-fresh";
import {
  sendJrApprovalEmailFromRequest,
  sendJrReadyForAssignmentEmailFromRequest,
  sendJrRequesterDecisionEmailFromRequest,
} from "@/lib/jr-email";
import { clearJrAssignmentsForNewApprovalRound } from "@/lib/jr-assignment";
import { ensureJrReferenceColumns } from "@/lib/jr-reference-columns";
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

type DateRangeFilter = {
  startDate: string;
  endDate: string;
};

export type PendingApprovalRow = {
  jr_req_id: string;
  jr_req_no: string;
  jr_req_date: string;
  jr_req_emp_no: string | null;
  jr_req_emp_name: string | null;
  jr_req_dept: string | null;
  jr_req_work_type: string | null;
  jr_req_mc_code: string | null;
  jr_status_name: string | null;
  jr_status_color: string | null;
  jr_appr_seq: number;
};

export type CompletedApprovalRow = PendingApprovalRow & {
  jr_appr_status: string | null;
  jr_appr_dt: string | null;
  jr_appr_remark: string | null;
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
  actorUsername,
  remark,
  requestOrigin,
  allowAdminOverride = false,
  bypassActorCheck = false,
  awaitNotifications = true,
}: {
  jrId: string;
  action: ApprovalAction;
  actorId: string;
  actorUsername?: string;
  remark: string;
  requestOrigin?: string;
  allowAdminOverride?: boolean;
  bypassActorCheck?: boolean;
  awaitNotifications?: boolean;
}) {
  await ensureJrReferenceColumns();

  const currentApprover = await getCurrentApprover(jrId);

  if (!currentApprover) {
    throw new JrApprovalError("Current approver was not found", "NOT_FOUND");
  }

  if (
    !bypassActorCheck &&
    currentApprover.jr_appr_emp_no !== actorId &&
    !allowAdminOverride
  ) {
    throw new JrApprovalError("Approver is not allowed for this step", "FORBIDDEN");
  }

  let nextSeq: number | null = null;
  const auditActorId = actorUsername?.trim() || await resolveAuditActorId(actorId);

  if (action === "APPROVED") {
    nextSeq = await approveCurrentStep(currentApprover, actorId, auditActorId, remark);
  } else {
    await closeRequestWithDecision(currentApprover, action, actorId, auditActorId, remark);
  }

  const notificationTask = sendApprovalNotifications({
    jrReqId: currentApprover.jr_req_id,
    jrNo: currentApprover.jr_req_no,
    action,
    remark,
    requestOrigin,
    nextSeq,
  });

  if (awaitNotifications) {
    await notificationTask;
  } else {
    void notificationTask;
  }

  return {
    jrReqId: currentApprover.jr_req_id,
    jrNo: currentApprover.jr_req_no,
    nextSeq,
  };
}

async function sendApprovalNotifications({
  jrReqId,
  jrNo,
  action,
  remark,
  requestOrigin,
  nextSeq,
}: {
  jrReqId: string;
  jrNo: string;
  action: ApprovalAction;
  remark: string;
  requestOrigin?: string;
  nextSeq: number | null;
}) {
  const startedAt = Date.now();
  const tasks: Array<Promise<unknown>> = [];

  if (action === "APPROVED" && nextSeq) {
    tasks.push(
      sendJrApprovalEmailFromRequest(jrReqId, requestOrigin, nextSeq).catch((error) => {
        console.error("[mail] next approver notification failed", {
          jrNo,
          nextSeq,
          error,
        });
      }),
    );
  }

  if (action === "APPROVED" && !nextSeq) {
    tasks.push(
      sendJrReadyForAssignmentEmailFromRequest({
        jrReqId,
        requestOrigin,
      }).catch((error) => {
        console.error("[mail] center assignment notification failed", {
          jrNo,
          error,
        });
      }),
    );
  }

  tasks.push(
    sendJrRequesterDecisionEmailFromRequest({
      jrReqId,
      action,
      remark,
      requestOrigin,
      nextSeq,
    }).catch((error) => {
      console.error("[mail] requester approval notification failed", {
        jrNo,
        error,
      });
    }),
  );

  await Promise.allSettled(tasks);

  console.log("[mail] approval notification tasks finished", {
    jrNo,
    action,
    nextSeq,
    elapsedMs: Date.now() - startedAt,
  });
}

async function approveCurrentStep(
  currentApprover: CurrentApproverRow,
  actorId: string,
  auditActorId: string,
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
      await clearJrAssignmentsForNewApprovalRound(tx, currentApprover.jr_req_id);

      await tx.$executeRaw`
        UPDATE dbo.jr_req
        SET jr_req_status = ${JR_STATUS.WAIT_ASSIGN},
            jr_req_status_seq = ${getDefaultStatusSeq(JR_STATUS.WAIT_ASSIGN)},
            jr_req_status_seq_sup = ${getDefaultStatusSeqSup(JR_STATUS.WAIT_ASSIGN)},
            jr_req_upd_by = ${auditActorId},
            jr_req_upd_dt = SYSDATETIME()
        WHERE jr_req_id = ${currentApprover.jr_req_id}
      `;
    }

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
        ${currentApprover.jr_req_id},
        ${currentApprover.jr_req_no},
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
  auditActorId: string,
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
          jr_req_upd_by = ${auditActorId},
          jr_req_upd_dt = SYSDATETIME()
      WHERE jr_req_id = ${currentApprover.jr_req_id}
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
        ${currentApprover.jr_req_id},
        ${currentApprover.jr_req_no},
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
      AND ISNULL(r.jr_req_is_active, 1) = 1
      AND ap.jr_appr_status = ${"WAIT"}
    ORDER BY ap.jr_appr_seq ASC
  `;

  return rows[0] ?? null;
}

export async function hasPendingApprovalForUser(userId: string) {
  if (!userId) return false;

  return await hasPendingApprovalForViewer({ id: userId, username: userId });
}

export async function hasPendingApprovalForViewer(user: {
  id?: string | null;
  username?: string | null;
}) {
  const viewerId = user.id ?? "";
  const mirror = getApprovalMirrorConfig();
  const canViewAllApprovals = canViewAllPendingApprovals(user);
  const canViewMirroredApprovals = canViewApprovalMirror(user, mirror);

  if (!viewerId && !canViewMirroredApprovals && !canViewAllApprovals) return false;
  const approvalEmpNos = await getApprovalVisibleEmpNos(user, mirror, canViewMirroredApprovals);

  const rows = await withFreshDb((db) =>
    db.$queryRaw<Array<{ has_pending: number }>>`
      SELECT TOP (1) 1 AS has_pending
      FROM dbo.jr_req r
      JOIN dbo.jr_appr ap
        ON ap.jr_appr_req_id = r.jr_req_id
      WHERE r.jr_req_status = ${"WAIT_APPROVE"}
        AND ISNULL(r.jr_req_is_active, 1) = 1
        AND ap.jr_appr_status = ${"WAIT"}
        AND (
          ap.jr_appr_emp_no IN (${Prisma.join(approvalEmpNos)})
          OR ${canViewAllApprovals ? 1 : 0} = 1
        )
        AND ap.jr_appr_seq = (
          SELECT MIN(next_ap.jr_appr_seq)
          FROM dbo.jr_appr next_ap
          WHERE next_ap.jr_appr_req_id = r.jr_req_id
            AND next_ap.jr_appr_status = ${"WAIT"}
        )
    `,
  );

  return rows.length > 0;
}

export function canAlwaysViewApprovalQueue(user: {
  id?: string | null;
  username?: string | null;
}) {
  const configuredUsers = (process.env.JR_APPROVAL_VIEWER_USERS ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  const alwaysVisibleUsers = new Set(configuredUsers);
  const userId = user.id?.toLowerCase() ?? "";
  const username = user.username?.toLowerCase() ?? "";

  return (
    alwaysVisibleUsers.has(userId) ||
    alwaysVisibleUsers.has(username) ||
    canViewAllPendingApprovals(user)
  );
}

export async function getPendingApprovalsForUser(userId: string) {
  return await getPendingApprovalsForViewer({ id: userId, username: userId });
}

export async function getPendingApprovalsForViewer(user: {
  id?: string | null;
  username?: string | null;
}, dateRange?: DateRangeFilter) {
  const viewerId = user.id ?? "";
  const mirror = getApprovalMirrorConfig();
  const canViewAllApprovals = canViewAllPendingApprovals(user);
  const canViewMirroredApprovals = canViewApprovalMirror(user, mirror);

  if (!viewerId && !canViewMirroredApprovals && !canViewAllApprovals) return [];
  const approvalEmpNos = await getApprovalVisibleEmpNos(user, mirror, canViewMirroredApprovals);

  return await withFreshDb((db) =>
    db.$queryRaw<PendingApprovalRow[]>`
      SELECT
        CONVERT(varchar(30), r.jr_req_id) AS jr_req_id,
        r.jr_req_no,
        CONVERT(varchar(16), r.jr_req_cr_dt, 120) AS jr_req_date,
        r.jr_req_emp_no,
        r.jr_req_emp_name,
        r.jr_req_dept,
        r.jr_req_work_type,
        r.jr_req_mc_code,
        COALESCE(s.jr_status_name, r.jr_req_status) AS jr_status_name,
        s.jr_status_color,
        ap.jr_appr_seq
      FROM dbo.jr_req r
      JOIN dbo.jr_appr ap
        ON ap.jr_appr_req_id = r.jr_req_id
      LEFT JOIN dbo.jr_status s
        ON s.jr_status_code = r.jr_req_status
      WHERE r.jr_req_status = ${"WAIT_APPROVE"}
        AND ISNULL(r.jr_req_is_active, 1) = 1
        AND (${dateRange?.startDate ?? null} IS NULL OR r.jr_req_cr_dt >= ${dateRange?.startDate ?? null})
        AND (${dateRange?.endDate ?? null} IS NULL OR r.jr_req_cr_dt < ${dateRange?.endDate ?? null})
        AND ap.jr_appr_status = ${"WAIT"}
        AND (
          ap.jr_appr_emp_no IN (${Prisma.join(approvalEmpNos)})
          OR ${canViewAllApprovals ? 1 : 0} = 1
        )
        AND ap.jr_appr_seq = (
          SELECT MIN(next_ap.jr_appr_seq)
          FROM dbo.jr_appr next_ap
          WHERE next_ap.jr_appr_req_id = r.jr_req_id
            AND next_ap.jr_appr_status = ${"WAIT"}
        )
      ORDER BY r.jr_req_cr_dt ASC, r.jr_req_id ASC
    `,
  );
}

export async function getCompletedApprovalsForViewer(user: {
  id?: string | null;
  username?: string | null;
}, dateRange?: DateRangeFilter) {
  const viewerId = user.id ?? "";
  const mirror = getApprovalMirrorConfig();
  const canViewAllApprovals = canViewAllPendingApprovals(user);
  const canViewMirroredApprovals = canViewApprovalMirror(user, mirror);

  if (!viewerId && !canViewMirroredApprovals && !canViewAllApprovals) return [];
  const approvalEmpNos = await getApprovalVisibleEmpNos(user, mirror, canViewMirroredApprovals);

  return await withFreshDb((db) =>
    db.$queryRaw<CompletedApprovalRow[]>`
      SELECT
        CONVERT(varchar(30), r.jr_req_id) AS jr_req_id,
        r.jr_req_no,
        CONVERT(varchar(16), r.jr_req_cr_dt, 120) AS jr_req_date,
        r.jr_req_emp_no,
        r.jr_req_emp_name,
        r.jr_req_dept,
        r.jr_req_work_type,
        r.jr_req_mc_code,
        COALESCE(s.jr_status_name, r.jr_req_status) AS jr_status_name,
        s.jr_status_color,
        ap.jr_appr_seq,
        ap.jr_appr_status,
        CONVERT(varchar(16), ap.jr_appr_dt, 120) AS jr_appr_dt,
        ap.jr_appr_remark
      FROM dbo.jr_req r
      JOIN dbo.jr_appr ap
        ON ap.jr_appr_req_id = r.jr_req_id
      LEFT JOIN dbo.jr_status s
        ON s.jr_status_code = r.jr_req_status
      WHERE ap.jr_appr_status IN (${"APPROVED"}, ${"REVISE"}, ${"REJECTED"})
        AND ISNULL(r.jr_req_is_active, 1) = 1
        AND (${dateRange?.startDate ?? null} IS NULL OR r.jr_req_cr_dt >= ${dateRange?.startDate ?? null})
        AND (${dateRange?.endDate ?? null} IS NULL OR r.jr_req_cr_dt < ${dateRange?.endDate ?? null})
        AND (
          ap.jr_appr_emp_no IN (${Prisma.join(approvalEmpNos)})
          OR ${canViewAllApprovals ? 1 : 0} = 1
        )
      ORDER BY ap.jr_appr_dt DESC, r.jr_req_id DESC
    `,
  );
}

export async function hasCompletedApprovalForViewer(user: {
  id?: string | null;
  username?: string | null;
}) {
  const viewerId = user.id ?? "";
  const mirror = getApprovalMirrorConfig();
  const canViewAllApprovals = canViewAllPendingApprovals(user);
  const canViewMirroredApprovals = canViewApprovalMirror(user, mirror);

  if (!viewerId && !canViewMirroredApprovals && !canViewAllApprovals) return false;
  const approvalEmpNos = await getApprovalVisibleEmpNos(user, mirror, canViewMirroredApprovals);

  const rows = await withFreshDb((db) =>
    db.$queryRaw<Array<{ has_completed: number }>>`
      SELECT TOP (1) 1 AS has_completed
      FROM dbo.jr_req r
      JOIN dbo.jr_appr ap
        ON ap.jr_appr_req_id = r.jr_req_id
      WHERE ap.jr_appr_status IN (${"APPROVED"}, ${"REVISE"}, ${"REJECTED"})
        AND ISNULL(r.jr_req_is_active, 1) = 1
        AND (
          ap.jr_appr_emp_no IN (${Prisma.join(approvalEmpNos)})
          OR ${canViewAllApprovals ? 1 : 0} = 1
        )
    `,
  );

  return rows.length > 0;
}

function getApprovalMirrorConfig() {
  return {
    from: (process.env.JR_APPROVAL_MIRROR_FROM ?? "").trim().toLowerCase(),
    to: (process.env.JR_APPROVAL_MIRROR_TO ?? "").trim().toLowerCase(),
  };
}

async function getApprovalVisibleEmpNos(
  user: { id?: string | null; username?: string | null },
  mirror: { from: string; to: string },
  canViewMirroredApprovals: boolean,
) {
  const values = [user.id, user.username].filter(isNonEmptyString);
  const baseEmployee = await findEmployeeApprovalIdentity(values);

  values.push(
    ...[
      baseEmployee?.emp_person_num,
      baseEmployee?.emp_scg_emp_id,
      baseEmployee?.emp_user_id,
      baseEmployee?.emp_email_bus,
    ].filter(isNonEmptyString),
  );

  if (canViewMirroredApprovals && mirror.from) {
    values.push(mirror.from);

    const mirrorEmployee = await findEmployeeApprovalIdentity([mirror.from]);
    values.push(
      ...[
        mirrorEmployee?.emp_person_num,
        mirrorEmployee?.emp_scg_emp_id,
        mirrorEmployee?.emp_user_id,
        mirrorEmployee?.emp_email_bus,
      ].filter(isNonEmptyString),
    );
  }

  const uniqueValues = Array.from(
    new Set(values.filter(isNonEmptyString).map((value) => value.trim())),
  );

  return uniqueValues.length > 0 ? uniqueValues : ["__approval_no_match__"];
}

async function findEmployeeApprovalIdentity(values: string[]) {
  const lookupValues = Array.from(
    new Set(
      values
        .flatMap((value) => {
          const trimmed = value.trim();
          return [trimmed, trimmed.toUpperCase(), trimmed.toLowerCase()];
        })
        .filter(Boolean),
    ),
  );

  if (lookupValues.length === 0) return null;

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
      ORDER BY
        CASE WHEN emp_user_id IN (${Prisma.join(lookupValues)}) THEN 0 ELSE 1 END,
        emp_person_num ASC
    `,
  );

  return rows[0] ?? null;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

async function resolveAuditActorId(actorId: string) {
  const trimmedActorId = actorId.trim();
  if (!trimmedActorId) return actorId;

  const rows = await withFreshDb((db) =>
    db.$queryRaw<Array<{ emp_user_id: string | null }>>`
      SELECT TOP (1) emp_user_id
      FROM dbo.emp_mstr
      WHERE emp_person_num = ${trimmedActorId}
         OR emp_scg_emp_id = ${trimmedActorId}
         OR emp_user_id = ${trimmedActorId}
         OR emp_email_bus = ${trimmedActorId}
    `,
  );

  return rows[0]?.emp_user_id?.trim() || trimmedActorId;
}

function canViewAllPendingApprovals(user: { id?: string | null; username?: string | null }) {
  const configuredUsers = (process.env.JR_APPROVAL_VIEW_ALL_USERS ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);

  if (configuredUsers.length === 0) return false;

  const userId = user.id?.toLowerCase() ?? "";
  const username = user.username?.toLowerCase() ?? "";

  return configuredUsers.includes(userId) || configuredUsers.includes(username);
}

function canViewApprovalMirror(
  user: { id?: string | null; username?: string | null },
  mirror: { from: string; to: string },
) {
  if (!mirror.from || !mirror.to) return false;

  const userId = user.id?.toLowerCase() ?? "";
  const username = user.username?.toLowerCase() ?? "";

  return userId === mirror.to || username === mirror.to;
}

export function getApprovalAction(value: string): ApprovalAction | "" {
  if (value === "APPROVED" || value === "REJECTED" || value === "REVISE") {
    return value;
  }

  return "";
}

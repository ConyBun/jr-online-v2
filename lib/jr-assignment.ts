import { prisma } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { sendJrAssignedEmail, sendJrAssignmentRecalledEmail } from "@/lib/jr-email";
import {
  getCenterPlantCodeFromRoles,
  getCenterTeamCodeFromRoles,
  getCenterUnitCodeFromRoles,
  getRoleAliasValues,
  getUserRoleAccess,
  hasDispatcherRoleCode,
  hasGlobalCenterUnitRole,
  isKnownTeamCode,
  isAdminUser,
  normalizeRole,
  normalizeTeamCode,
} from "@/lib/roles";
import { JR_STATUS } from "@/lib/jr-status";
import { getAuditUserId } from "@/lib/audit-user";
import { ensureJrCenterTransferTable } from "@/lib/jr-center-transfer";
import type { SessionUser } from "@/lib/session";
import { ensureJrWhoCanReadColumn, syncJrWhoCanReadUsers } from "@/lib/jr-who-can-read";

export type AssignmentUnitCode = "M" | "UT" | "ENG";

export type JrAssignmentInput = {
  jrId: string;
  assignments: Array<{
    unit: AssignmentUnitCode;
    teamCode: string;
    empNo: string;
    empName: string;
    dept: string;
    costCenter: string;
    email: string;
  }>;
};

type JrAssignmentRecallInput = {
  assignmentId: string;
  reason: string;
  user: SessionUser;
  requestOrigin?: string;
};

type JrAssignmentRow = {
  jr_asg_id: string;
  jr_asg_req_id: string;
  jr_asg_unit: string;
  jr_asg_team_code: string | null;
  jr_asg_emp_no: string | null;
  jr_asg_emp_name: string | null;
  jr_asg_dept: string | null;
  jr_asg_cc: string | null;
  jr_asg_email: string | null;
  jr_asg_status: string | null;
  jr_asg_remark: string | null;
};

type JrAssignRequestRow = {
  jr_req_id: string;
  jr_req_no: string;
  jr_req_status: string | null;
};

type OpenAssignmentRow = {
  total_open: number;
};

type TechnicianIdentityRow = {
  jr_role_emp_no: string;
  jr_role_username: string | null;
  jr_role_name: string | null;
  jr_role_email: string | null;
  jr_role_role: string;
  emp_person_num: string | null;
  emp_scg_emp_id: string | null;
  emp_display_id: string | null;
  emp_user_id: string | null;
  emp_name: string | null;
  emp_dept: string | null;
  emp_cost_center: string | null;
  emp_email: string | null;
};

type TechnicianSelection = {
  unit: AssignmentUnitCode;
  teamCode: string;
  empNo: string;
  empName?: string;
  dept?: string;
  costCenter?: string;
  email?: string;
};

type CanonicalTechnician = TechnicianSelection & {
  empName: string;
  dept: string;
  costCenter: string;
  email: string;
};

type EditableJrDetailRow = {
  jr_req_id: string;
  jr_req_no: string;
  jr_req_detail: string | null;
  jr_req_pbm_code: string | null;
  jr_req_pbm_detail: string | null;
  jr_req_status: string | null;
};

type AssignmentAccessRow = {
  jr_asg_id: string;
  jr_asg_req_id: string;
  jr_asg_unit: string;
  jr_asg_team_code: string | null;
  jr_asg_emp_no: string | null;
  jr_asg_emp_name: string | null;
  jr_asg_email?: string | null;
  jr_asg_status: string | null;
  jr_req_no: string;
  jr_req_status: string | null;
};

export type JrAssignmentTeamMember = {
  jr_team_id: string;
  jr_team_asg_id: string;
  jr_team_req_id: string;
  jr_team_emp_no: string | null;
  jr_team_emp_name: string | null;
  jr_team_dept: string | null;
  jr_team_cc: string | null;
  jr_team_email: string | null;
};

export async function ensureJrAssignTable() {
  await prisma.$executeRaw`
    IF OBJECT_ID(N'dbo.jr_assign', N'U') IS NULL
    BEGIN
      CREATE TABLE dbo.jr_assign (
        jr_asg_id bigint IDENTITY(1,1) NOT NULL PRIMARY KEY,
        jr_asg_req_id bigint NOT NULL,
        jr_asg_req_no nvarchar(50) NULL,
        jr_asg_unit nvarchar(20) NOT NULL,
        jr_asg_emp_no nvarchar(50) NOT NULL,
        jr_asg_emp_name nvarchar(255) NULL,
        jr_asg_dept nvarchar(255) NULL,
        jr_asg_cc nvarchar(255) NULL,
        jr_asg_email nvarchar(255) NULL,
        jr_asg_status nvarchar(30) NOT NULL,
        jr_asg_accept_dt datetime2 NULL,
        jr_asg_close_dt datetime2 NULL,
        jr_asg_remark nvarchar(max) NULL,
        jr_asg_cr_by nvarchar(50) NOT NULL,
        jr_asg_cr_dt datetime2 NOT NULL,
        jr_asg_upd_by nvarchar(50) NOT NULL,
        jr_asg_upd_dt datetime2 NOT NULL
      );

      CREATE UNIQUE INDEX UX_jr_assign_req_unit
        ON dbo.jr_assign (jr_asg_req_id, jr_asg_unit);

      CREATE INDEX IX_jr_assign_emp_status
        ON dbo.jr_assign (jr_asg_emp_no, jr_asg_status);
    END

    IF OBJECT_ID(N'dbo.jr_assign_team', N'U') IS NULL
    BEGIN
      CREATE TABLE dbo.jr_assign_team (
        jr_team_id bigint IDENTITY(1,1) NOT NULL PRIMARY KEY,
        jr_team_asg_id bigint NOT NULL,
        jr_team_req_id bigint NOT NULL,
        jr_team_req_no nvarchar(50) NULL,
        jr_team_emp_no nvarchar(50) NOT NULL,
        jr_team_emp_name nvarchar(255) NULL,
        jr_team_dept nvarchar(255) NULL,
        jr_team_cc nvarchar(255) NULL,
        jr_team_email nvarchar(255) NULL,
        jr_team_status nvarchar(30) NOT NULL,
        jr_team_cr_by nvarchar(50) NOT NULL,
        jr_team_cr_dt datetime2 NOT NULL,
        jr_team_upd_by nvarchar(50) NOT NULL,
        jr_team_upd_dt datetime2 NOT NULL
      );

      CREATE UNIQUE INDEX UX_jr_assign_team_asg_emp
        ON dbo.jr_assign_team (jr_team_asg_id, jr_team_emp_no);

      CREATE INDEX IX_jr_assign_team_emp_status
        ON dbo.jr_assign_team (jr_team_emp_no, jr_team_status);
    END

    IF COL_LENGTH('dbo.jr_assign', 'jr_asg_req_no') IS NULL
    BEGIN
      ALTER TABLE dbo.jr_assign
      ADD jr_asg_req_no nvarchar(50) NULL;
    END

    IF COL_LENGTH('dbo.jr_assign', 'jr_asg_team_code') IS NULL
    BEGIN
      ALTER TABLE dbo.jr_assign
      ADD jr_asg_team_code nvarchar(20) NULL;
    END

    IF COL_LENGTH('dbo.jr_assign_team', 'jr_team_req_no') IS NULL
    BEGIN
      ALTER TABLE dbo.jr_assign_team
      ADD jr_team_req_no nvarchar(50) NULL;
    END
  `;
}

export async function getJrAssignments(jrId: string) {
  await ensureJrAssignTable();

  return await prisma.$queryRaw<JrAssignmentRow[]>`
    SELECT
      CONVERT(varchar(30), jr_asg_id) AS jr_asg_id,
      CONVERT(varchar(30), jr_asg_req_id) AS jr_asg_req_id,
      jr_asg_unit,
      jr_asg_team_code,
      jr_asg_emp_no,
      jr_asg_emp_name,
      jr_asg_dept,
      jr_asg_cc,
      jr_asg_email,
      jr_asg_status,
      jr_asg_remark
    FROM dbo.jr_assign
    WHERE jr_asg_req_id = ${jrId}
    ORDER BY
      CASE jr_asg_unit
        WHEN 'M' THEN 1
        WHEN 'UT' THEN 2
        WHEN 'ENG' THEN 3
        ELSE 9
      END
  `;
}

export async function clearJrAssignmentsForNewApprovalRound(
  tx: Prisma.TransactionClient,
  jrId: string,
) {
  await tx.$executeRaw`
    IF OBJECT_ID(N'dbo.jr_assign_team', N'U') IS NOT NULL
    BEGIN
      DELETE FROM dbo.jr_assign_team
      WHERE jr_team_req_id = ${jrId}
    END

    IF OBJECT_ID(N'dbo.jr_assign', N'U') IS NOT NULL
    BEGIN
      DELETE FROM dbo.jr_assign
      WHERE jr_asg_req_id = ${jrId}
    END
  `;
}

export async function assignJrToTechnicians(
  input: JrAssignmentInput,
  user: SessionUser,
  requestOrigin?: string,
) {
  const assignments = input.assignments.map((assignment) => ({
    ...assignment,
    teamCode: normalizeTeamCode(assignment.teamCode),
  }));
  const { isAdmin, roleCodes } = await getUserRoleAccess(user);
  const canDispatch = isAdmin || hasDispatcherRoleCode(roleCodes);

  if (!canDispatch) {
    throw new Error("คุณไม่มีสิทธิ์มอบหมายงาน");
  }

  const allowedTeamCode = getCenterTeamCodeFromRoles(roleCodes, user.plantCode);
  const centerPlantCode = getCenterPlantCodeFromRoles(roleCodes, user.plantCode);
  const centerUnitCode = getCenterUnitCodeFromRoles(roleCodes);
  const hasGlobalCenterUnit = centerUnitCode
    ? hasGlobalCenterUnitRole(roleCodes, centerUnitCode)
    : false;

  if (
    !isAdmin &&
    (!allowedTeamCode ||
      !centerPlantCode ||
      !centerUnitCode ||
      assignments.some((assignment) => assignment.unit !== centerUnitCode) ||
      (!hasGlobalCenterUnit && assignments.some((assignment) => assignment.teamCode !== allowedTeamCode)))
  ) {
    throw new Error("คุณไม่มีสิทธิ์มอบหมายงานข้าม Team");
  }

  await ensureJrAssignTable();
  await ensureJrCenterTransferTable();
  await ensureJrWhoCanReadColumn();
  const auditUserId = await getAuditUserId(user);

  if (assignments.length === 0) {
    throw new Error("กรุณาเลือกหน่วยงานและพนักงานรับผิดชอบอย่างน้อย 1 รายการ");
  }

    const invalid = assignments.find(
    (assignment) =>
      !assignment.unit || !assignment.teamCode || !assignment.empNo || !assignment.empName,
  );

  if (invalid) {
    throw new Error("กรุณาเลือกพนักงานรับผิดชอบให้ครบทุกหน่วยงาน");
  }

  let notifiedAssignments: CanonicalTechnician[] = [];

  const result = await prisma.$transaction(async (tx) => {
    let requestRows: JrAssignRequestRow[];

    if (isAdmin) {
      requestRows = await tx.$queryRaw<JrAssignRequestRow[]>`
        SELECT TOP (1)
          CONVERT(varchar(30), jr_req_id) AS jr_req_id,
          jr_req_no,
          jr_req_status
        FROM dbo.jr_req WITH (UPDLOCK, HOLDLOCK)
        WHERE CONVERT(varchar(30), jr_req_id) = ${input.jrId}
          AND jr_req_status IN (
            ${JR_STATUS.WAIT_ASSIGN},
            ${JR_STATUS.WAIT_ACCEPT},
            ${JR_STATUS.APPROVED},
            ${JR_STATUS.TEC_REJECT}
          )
      `;
    } else {
      const centerJrPrefix = `${centerPlantCode}-%`;

      requestRows = await tx.$queryRaw<JrAssignRequestRow[]>`
        SELECT TOP (1)
          CONVERT(varchar(30), jr_req_id) AS jr_req_id,
          jr_req_no,
          jr_req_status
        FROM dbo.jr_req WITH (UPDLOCK, HOLDLOCK)
        WHERE CONVERT(varchar(30), jr_req_id) = ${input.jrId}
          AND jr_req_status IN (
            ${JR_STATUS.WAIT_ASSIGN},
            ${JR_STATUS.WAIT_ACCEPT},
            ${JR_STATUS.APPROVED},
            ${JR_STATUS.TEC_REJECT}
          )
          AND (${hasGlobalCenterUnit ? 1 : 0} = 1 OR jr_req_no LIKE ${centerJrPrefix})
          AND (
            (${centerUnitCode === "M" ? 1 : 0} = 1 AND COALESCE(NULLIF(jr_req_target_unit, ''), CASE WHEN ISNULL(jr_req_work_type, '') IN (${"UT"}, ${"ENG"}) THEN jr_req_work_type ELSE ${"M"} END) = ${"M"})
            OR EXISTS (
              SELECT 1 FROM dbo.jr_center_transfer transfer
              WHERE transfer.jr_ctr_req_id = jr_req_id
                AND transfer.jr_ctr_status = ${"PENDING"}
                AND (${hasGlobalCenterUnit ? 1 : 0} = 1 OR transfer.jr_ctr_team_code = ${centerPlantCode})
                AND transfer.jr_ctr_to_unit = ${centerUnitCode}
            )
            OR jr_req_target_unit = ${centerUnitCode}
            OR jr_req_work_type = ${centerUnitCode}
          )
      `;
    }

    const jr = requestRows[0];

    if (!jr) {
      throw new Error(
        "ไม่พบเอกสาร JR ในสถานะที่สามารถจ่ายงานได้ หรือ Plant ไม่ตรงกัน",
      );
    }

    const canonicalAssignments = await resolveTechnicianSelections(tx, assignments);
    notifiedAssignments = canonicalAssignments;

    for (const assignment of canonicalAssignments) {
      await tx.$executeRaw`
        MERGE dbo.jr_assign AS target
        USING (
          SELECT
            ${input.jrId} AS jr_asg_req_id,
            ${jr.jr_req_no} AS jr_asg_req_no,
            ${assignment.unit} AS jr_asg_unit
        ) AS source
        ON target.jr_asg_req_id = source.jr_asg_req_id
          AND target.jr_asg_unit = source.jr_asg_unit
        WHEN MATCHED THEN
          UPDATE SET
            jr_asg_req_no = source.jr_asg_req_no,
            jr_asg_team_code = ${assignment.teamCode},
            jr_asg_emp_no = ${assignment.empNo},
            jr_asg_emp_name = ${assignment.empName},
            jr_asg_dept = ${assignment.dept || null},
            jr_asg_cc = ${assignment.costCenter || null},
            jr_asg_email = ${assignment.email || null},
            jr_asg_status = ${"ASSIGNED"},
            jr_asg_accept_dt = NULL,
            jr_asg_remark = NULL,
            jr_asg_upd_by = ${user.id},
            jr_asg_upd_dt = SYSDATETIME()
        WHEN NOT MATCHED THEN
          INSERT (
            jr_asg_req_id,
            jr_asg_req_no,
            jr_asg_unit,
            jr_asg_team_code,
            jr_asg_emp_no,
            jr_asg_emp_name,
            jr_asg_dept,
            jr_asg_cc,
            jr_asg_email,
            jr_asg_status,
            jr_asg_cr_by,
            jr_asg_cr_dt,
            jr_asg_upd_by,
            jr_asg_upd_dt
          )
          VALUES (
            ${input.jrId},
            ${jr.jr_req_no},
            ${assignment.unit},
            ${assignment.teamCode},
            ${assignment.empNo},
            ${assignment.empName},
            ${assignment.dept || null},
            ${assignment.costCenter || null},
            ${assignment.email || null},
            ${"ASSIGNED"},
            ${user.id},
            SYSDATETIME(),
            ${user.id},
            SYSDATETIME()
          );
      `;
    }

    await tx.$executeRaw`
      UPDATE dbo.jr_req
SET jr_req_status = ${JR_STATUS.WAIT_ACCEPT},
    jr_req_status_seq = ${40},
    jr_req_status_seq_sup = ${401},
    jr_req_upd_by = ${auditUserId},
    jr_req_upd_dt = SYSDATETIME()
WHERE jr_req_id = ${input.jrId}
    `;

    await syncJrWhoCanReadUsers(tx, input.jrId, [
      user.username,
      user.id,
      user.name,
      user.email,
      ...assignments.map((assignment) => assignment.empName),
      ...assignments.map((assignment) => assignment.empNo),
      ...assignments.map((assignment) => assignment.email),
    ]);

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
        ${input.jrId},
        ${jr.jr_req_no},
        ${"ASSIGN"},
        ${jr.jr_req_status || JR_STATUS.WAIT_ASSIGN},
        ${JR_STATUS.WAIT_ACCEPT},
        ${user.id},
        SYSDATETIME(),
        ${`Assign JR ${jr.jr_req_no} to ${assignments.map((assignment) => `${assignment.unit}:${assignment.empNo}`).join(", ")}`}
      )
    `;

    return jr;
  });

  await Promise.all(
    notifiedAssignments.map((assignment) =>
      sendJrAssignedEmail({
        jrReqId: input.jrId,
        jrNo: result.jr_req_no,
        unit: assignment.unit,
        technicianName: assignment.empName,
        technicianEmail: assignment.email,
        requestOrigin,
      }).catch((error) => {
        console.error("[mail] assignment notification failed", error);
      }),
    ),
  );

  return result;
}

export async function updateAssignedJrDetail(input: {
  jrId: string;
  detail: string;
  user: SessionUser;
}) {
  const jrId = input.jrId.trim();
  const detail = input.detail.trim();
  const { isAdmin, roleCodes } = await getUserRoleAccess(input.user);
  const canDispatch = isAdmin || hasDispatcherRoleCode(roleCodes);
  const centerPlantCode = getCenterPlantCodeFromRoles(roleCodes, input.user.plantCode);
  const auditUserId = await getAuditUserId(input.user);

  if (!canDispatch || (!isAdmin && !centerPlantCode)) {
    throw new Error("You do not have permission to edit JR detail.");
  }

  if (!jrId) {
    throw new Error("JR id is required.");
  }

  if (!detail) {
    throw new Error("รายละเอียดงานต้องไม่ว่าง");
  }

  if (detail.length > 4000) {
    throw new Error("รายละเอียดงานต้องไม่เกิน 4000 ตัวอักษร");
  }

  await prisma.$transaction(async (tx) => {
    const centerJrPrefix = centerPlantCode ? `${centerPlantCode}-%` : "__NO_CENTER_QUEUE__";
    const rows = await tx.$queryRaw<EditableJrDetailRow[]>`
      SELECT TOP (1)
        CONVERT(varchar(30), jr_req_id) AS jr_req_id,
        jr_req_no,
        jr_req_detail,
        jr_req_pbm_code,
        jr_req_status
      FROM dbo.jr_req WITH (UPDLOCK, HOLDLOCK)
      WHERE jr_req_id = ${jrId}
        AND jr_req_status IN (
          ${JR_STATUS.WAIT_ASSIGN},
          ${JR_STATUS.APPROVED},
          ${JR_STATUS.TEC_REJECT}
        )
        AND (
          ${isAdmin ? 1 : 0} = 1
          OR jr_req_no LIKE ${centerJrPrefix}
        )
    `;
    const jr = rows[0];

    if (!jr) {
      throw new Error("JR นี้ไม่พร้อมให้แก้รายละเอียดงาน หรือไม่มีสิทธิ์เข้าถึง");
    }

    if ((jr.jr_req_detail || "").trim() === detail) {
      return;
    }

    const oldDetail = (jr.jr_req_detail || "").trim() || "-";

    await tx.$executeRaw`
      UPDATE dbo.jr_req
      SET jr_req_detail = ${detail},
          jr_req_upd_by = ${auditUserId},
          jr_req_upd_dt = SYSDATETIME()
      WHERE jr_req_id = ${jrId}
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
        ${"EDIT_DETAIL"},
        ${jr.jr_req_status || null},
        ${jr.jr_req_status || null},
        ${input.user.id},
        SYSDATETIME(),
        ${`แก้รายละเอียดงาน\n\nก่อนแก้:\n${oldDetail}\n\nหลังแก้:\n${detail}`}
      )
    `;
  });
}

async function getAssignmentForUser(
  tx: Prisma.TransactionClient,
  assignmentId: string,
  userIdentityValues: readonly string[],
  isAdmin: boolean,
  requireAssigned = false,
): Promise<AssignmentAccessRow | null> {
  if (isAdmin) {
    const rows = await tx.$queryRaw<AssignmentAccessRow[]>`
      SELECT TOP (1)
        CONVERT(varchar(30), a.jr_asg_id) AS jr_asg_id,
        CONVERT(varchar(30), a.jr_asg_req_id) AS jr_asg_req_id,
        a.jr_asg_unit,
        a.jr_asg_team_code,
        a.jr_asg_emp_no,
        a.jr_asg_emp_name,
        a.jr_asg_status,
        r.jr_req_no,
        r.jr_req_status
      FROM dbo.jr_assign a WITH (UPDLOCK, HOLDLOCK)
      JOIN dbo.jr_req r
        ON r.jr_req_id = a.jr_asg_req_id
      WHERE a.jr_asg_id = ${assignmentId}
        AND (${requireAssigned ? 1 : 0} = 0 OR a.jr_asg_status = ${"ASSIGNED"})
    `;

    return rows[0] ?? null;
  }

  if (userIdentityValues.length === 0) {
    return null;
  }

  const rows = await tx.$queryRaw<AssignmentAccessRow[]>`
    SELECT TOP (1)
      CONVERT(varchar(30), a.jr_asg_id) AS jr_asg_id,
      CONVERT(varchar(30), a.jr_asg_req_id) AS jr_asg_req_id,
      a.jr_asg_unit,
      a.jr_asg_team_code,
      a.jr_asg_emp_no,
      a.jr_asg_emp_name,
      a.jr_asg_status,
      r.jr_req_no,
      r.jr_req_status
    FROM dbo.jr_assign a WITH (UPDLOCK, HOLDLOCK)
    JOIN dbo.jr_req r
      ON r.jr_req_id = a.jr_asg_req_id
    WHERE a.jr_asg_id = ${assignmentId}
      AND (${requireAssigned ? 1 : 0} = 0 OR a.jr_asg_status = ${"ASSIGNED"})
      AND (
        a.jr_asg_emp_no IN (${Prisma.join(userIdentityValues)})
        OR REPLACE(a.jr_asg_emp_no, '-', '') IN (${Prisma.join(userIdentityValues)})
        OR a.jr_asg_email IN (${Prisma.join(userIdentityValues)})
        OR EXISTS (
          SELECT 1
          FROM dbo.emp_mstr emp
          WHERE (
            emp.emp_person_num = a.jr_asg_emp_no
            OR emp.emp_scg_emp_id = a.jr_asg_emp_no
            OR emp.emp_user_id = a.jr_asg_emp_no
            OR emp.emp_email_bus = a.jr_asg_email
          )
          AND (
            emp.emp_person_num IN (${Prisma.join(userIdentityValues)})
            OR emp.emp_scg_emp_id IN (${Prisma.join(userIdentityValues)})
            OR emp.emp_user_id IN (${Prisma.join(userIdentityValues)})
            OR emp.emp_email_bus IN (${Prisma.join(userIdentityValues)})
            OR REPLACE(emp.emp_person_num, '-', '') IN (${Prisma.join(userIdentityValues)})
            OR REPLACE(emp.emp_scg_emp_id, '-', '') IN (${Prisma.join(userIdentityValues)})
          )
        )
      )
  `;

  return rows[0] ?? null;
}

export async function acceptJrAssignment(
  assignmentId: string,
  user: SessionUser,
) {
  await ensureJrAssignTable();
  await ensureJrWhoCanReadColumn();
  const isAdmin = await isAdminUser(user);
  const auditUserId = await getAuditUserId(user);
  const userIdentityValues = getUserIdentityValues(user);

  return await prisma.$transaction(async (tx) => {
    const assignment = await getAssignmentForUser(
      tx,
      assignmentId,
      userIdentityValues,
      isAdmin,
    );

    if (!assignment) {
      throw new Error("ไม่พบงานที่มอบหมาย หรือคุณไม่มีสิทธิ์รับงานนี้");
    }

    if (assignment.jr_asg_status === "ACCEPTED") {
      return assignment;
    }

    if (assignment.jr_asg_status !== "ASSIGNED") {
      throw new Error("งานนี้ไม่อยู่ในสถานะที่รับงานได้");
    }

    await tx.$executeRaw`
      UPDATE dbo.jr_assign
      SET jr_asg_status = ${"ACCEPTED"},
          jr_asg_accept_dt = SYSDATETIME(),
          jr_asg_upd_by = ${user.id},
          jr_asg_upd_dt = SYSDATETIME()
      WHERE jr_asg_id = ${assignmentId}
    `;

    const openRows = await tx.$queryRaw<OpenAssignmentRow[]>`
      SELECT COUNT(*) AS total_open
      FROM dbo.jr_assign
      WHERE jr_asg_req_id = ${assignment.jr_asg_req_id}
        AND jr_asg_status <> ${"ACCEPTED"}
    `;
    const totalOpen = Number(openRows[0]?.total_open ?? 0);

    if (totalOpen === 0) {
      await tx.$executeRaw`
        UPDATE dbo.jr_req
SET jr_req_status = ${JR_STATUS.ACCEPTED},
    jr_req_status_seq = ${40},
    jr_req_status_seq_sup = ${410},
    jr_req_upd_by = ${auditUserId},
    jr_req_upd_dt = SYSDATETIME()
WHERE jr_req_id = ${assignment.jr_asg_req_id}
      `;
    }

    await syncJrWhoCanReadUsers(tx, assignment.jr_asg_req_id, [
      user.username,
      user.id,
      user.name,
      user.email,
      assignment.jr_asg_emp_no,
      assignment.jr_asg_emp_name,
    ]);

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
        ${assignment.jr_asg_req_id},
        ${assignment.jr_req_no},
        ${"ACCEPT_ASSIGN"},
        ${assignment.jr_req_status || JR_STATUS.WAIT_ACCEPT},
        ${totalOpen === 0 ? JR_STATUS.ACCEPTED : JR_STATUS.WAIT_ACCEPT},
        ${user.id},
        SYSDATETIME(),
        ${`Accept ${assignment.jr_asg_unit} assignment for JR ${assignment.jr_req_no}`}
      )
    `;

    return assignment;
  });
}

export async function rejectJrAssignment({
  assignmentId,
  remark,
  user,
}: {
  assignmentId: string;
  remark: string;
  user: SessionUser;
}) {
  await ensureJrAssignTable();

  const reason = remark.trim();
  const isAdmin = await isAdminUser(user);
  const auditUserId = await getAuditUserId(user);
  const userIdentityValues = getUserIdentityValues(user);

  if (!reason) {
    throw new Error("กรุณาระบุเหตุผลที่ไม่รับงาน");
  }

  if (reason.length > 1000) {
    throw new Error("เหตุผลต้องไม่เกิน 1000 ตัวอักษร");
  }

  return await prisma.$transaction(async (tx) => {
    const assignment = await getAssignmentForUser(
      tx,
      assignmentId,
      userIdentityValues,
      isAdmin,
      true,
    );

    if (!assignment) {
      throw new Error(
        "ไม่พบงานที่สามารถ Reject ได้ หรือคุณไม่มีสิทธิ์ในงานนี้",
      );
    }

    await tx.$executeRaw`
      UPDATE dbo.jr_assign
      SET jr_asg_status = ${"REJECTED"},
          jr_asg_remark = ${reason},
          jr_asg_upd_by = ${user.id},
          jr_asg_upd_dt = SYSDATETIME()
      WHERE jr_asg_id = ${assignmentId}
    `;
    await tx.$executeRaw`
      UPDATE dbo.jr_req
SET jr_req_status = ${JR_STATUS.TEC_REJECT},
    jr_req_status_seq = ${30},
    jr_req_status_seq_sup = ${301},
    jr_req_upd_by = ${auditUserId},
    jr_req_upd_dt = SYSDATETIME()
WHERE jr_req_id = ${assignment.jr_asg_req_id}
    `;

    await syncJrWhoCanReadUsers(tx, assignment.jr_asg_req_id);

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
        ${assignment.jr_asg_req_id},
        ${assignment.jr_req_no},
        ${"REJECT_ASSIGN"},
        ${assignment.jr_req_status || JR_STATUS.WAIT_ACCEPT},
        ${JR_STATUS.TEC_REJECT},
        ${user.id},
        SYSDATETIME(),
        ${`Reject ${assignment.jr_asg_unit} assignment for JR ${assignment.jr_req_no}: ${reason}`}
      )
    `;

    return assignment;
  });
}

export async function updateAssignedJrProblemCode(input: {
  jrId: string;
  problemCode: string;
  problemDetail: string;
  user: SessionUser;
}) {
  const jrId = input.jrId.trim();
  const problemCode = input.problemCode.trim().toUpperCase();
  const problemDetail = input.problemDetail.trim();
  const { isAdmin, roleCodes } = await getUserRoleAccess(input.user);
  const canDispatch = isAdmin || hasDispatcherRoleCode(roleCodes);
  const centerPlantCode = getCenterPlantCodeFromRoles(roleCodes, input.user.plantCode);
  const auditUserId = await getAuditUserId(input.user);

  if (!canDispatch || (!isAdmin && !centerPlantCode)) {
    throw new Error("You do not have permission to edit JR problem code.");
  }

  if (!jrId) {
    throw new Error("JR id is required.");
  }

  if (!problemCode || problemCode.length > 8) {
    throw new Error("รหัสปัญหาไม่ถูกต้อง");
  }

  if (problemDetail.length > 1000) {
    throw new Error("รายละเอียดปัญหาต้องไม่เกิน 1000 ตัวอักษร");
  }

  await prisma.$transaction(async (tx) => {
    const centerJrPrefix = centerPlantCode ? `${centerPlantCode}-%` : "__NO_CENTER_QUEUE__";
    const rows = await tx.$queryRaw<EditableJrDetailRow[]>`
      SELECT TOP (1)
        CONVERT(varchar(30), jr_req_id) AS jr_req_id,
        jr_req_no,
        jr_req_detail,
        jr_req_pbm_code,
        jr_req_pbm_detail,
        jr_req_status
      FROM dbo.jr_req WITH (UPDLOCK, HOLDLOCK)
      WHERE jr_req_id = ${jrId}
        AND jr_req_status IN (
          ${JR_STATUS.WAIT_ASSIGN},
          ${JR_STATUS.APPROVED},
          ${JR_STATUS.TEC_REJECT}
        )
        AND (
          ${isAdmin ? 1 : 0} = 1
          OR jr_req_no LIKE ${centerJrPrefix}
        )
    `;
    const jr = rows[0];

    if (!jr) {
      throw new Error("JR นี้ไม่พร้อมให้แก้รหัสปัญหา หรือไม่มีสิทธิ์เข้าถึง");
    }

    const oldProblemCode = (jr.jr_req_pbm_code || "").trim().toUpperCase();
    const oldProblemDetail = (jr.jr_req_pbm_detail || "").trim();
    if (oldProblemCode === problemCode && oldProblemDetail === problemDetail) return;

    await tx.$executeRaw`
      UPDATE dbo.jr_req
      SET jr_req_pbm_code = ${problemCode},
          jr_req_pbm_detail = ${problemDetail || null},
          jr_req_upd_by = ${auditUserId},
          jr_req_upd_dt = SYSDATETIME()
      WHERE jr_req_id = ${jrId}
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
        ${"EDIT_PROBLEM_CODE"},
        ${jr.jr_req_status || null},
        ${jr.jr_req_status || null},
        ${input.user.id},
        SYSDATETIME(),
        ${`แก้รหัสปัญหา: ${oldProblemCode || "-"} → ${problemCode}\nรายละเอียดปัญหา: ${oldProblemDetail || "-"} → ${problemDetail || "-"}`}
      )
    `;
  });
}

export async function recallJrAssignment({
  assignmentId,
  reason,
  user,
  requestOrigin,
}: JrAssignmentRecallInput) {
  await ensureJrAssignTable();
  await ensureJrCenterTransferTable();
  await ensureJrWhoCanReadColumn();

  const trimmedAssignmentId = assignmentId.trim();
  const recallReason = reason.trim();
  const { isAdmin, roleCodes } = await getUserRoleAccess(user);
  const canDispatch = isAdmin || hasDispatcherRoleCode(roleCodes);
  const auditUserId = await getAuditUserId(user);

  if (!canDispatch) {
    throw new Error("คุณไม่มีสิทธิ์ดึงงานกลับ");
  }

  if (!/^\d+$/.test(trimmedAssignmentId)) {
    throw new Error("ไม่พบข้อมูลงานที่ต้องการดึงกลับ");
  }

  if (!recallReason) {
    throw new Error("กรุณาระบุเหตุผลในการดึงงานกลับ");
  }

  if (recallReason.length > 1000) {
    throw new Error("เหตุผลต้องไม่เกิน 1000 ตัวอักษร");
  }

  const allowedTeamCode = getCenterTeamCodeFromRoles(roleCodes, user.plantCode);
  const centerPlantCode = getCenterPlantCodeFromRoles(roleCodes, user.plantCode);

  const recalledAssignment = await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<AssignmentAccessRow[]>`
      SELECT TOP (1)
        CONVERT(varchar(30), a.jr_asg_id) AS jr_asg_id,
        CONVERT(varchar(30), a.jr_asg_req_id) AS jr_asg_req_id,
        a.jr_asg_unit,
        a.jr_asg_team_code,
        a.jr_asg_emp_no,
        a.jr_asg_emp_name,
        a.jr_asg_email,
        a.jr_asg_status,
        r.jr_req_no,
        r.jr_req_status
      FROM dbo.jr_assign a WITH (UPDLOCK, HOLDLOCK)
      INNER JOIN dbo.jr_req r WITH (UPDLOCK, HOLDLOCK)
        ON r.jr_req_id = a.jr_asg_req_id
      WHERE a.jr_asg_id = ${trimmedAssignmentId}
        AND a.jr_asg_status IN (${"ASSIGNED"}, ${JR_STATUS.WAIT_ACCEPT})
        AND a.jr_asg_accept_dt IS NULL
        AND r.jr_req_status IN (${JR_STATUS.WAIT_ACCEPT}, ${"ASSIGNED"})
    `;
    const assignment = rows[0];

    if (!assignment) {
      throw new Error("ดึงงานกลับได้เฉพาะงานที่จ่ายให้ช่างแล้วและช่างยังไม่กดรับงาน");
    }

    const assignmentTeamCode = normalizeTeamCode(assignment.jr_asg_team_code);

    if (
      !isAdmin &&
      (!allowedTeamCode ||
        !centerPlantCode ||
        assignmentTeamCode !== allowedTeamCode ||
        !assignment.jr_req_no.startsWith(`${centerPlantCode}-`))
    ) {
      throw new Error("คุณไม่มีสิทธิ์ดึงงานกลับข้าม Team");
    }

    await tx.$executeRaw`
      UPDATE dbo.jr_assign
      SET jr_asg_status = ${"RECALLED"},
          jr_asg_remark = ${recallReason},
          jr_asg_upd_by = ${user.id},
          jr_asg_upd_dt = SYSDATETIME()
      WHERE jr_asg_id = ${trimmedAssignmentId}
    `;

    await tx.$executeRaw`
      UPDATE dbo.jr_assign_team
      SET jr_team_status = ${"INACTIVE"},
          jr_team_upd_by = ${user.id},
          jr_team_upd_dt = SYSDATETIME()
      WHERE jr_team_asg_id = ${trimmedAssignmentId}
        AND jr_team_status = ${"ACTIVE"}
    `;

    await tx.$executeRaw`
      UPDATE dbo.jr_req
      SET jr_req_status = ${JR_STATUS.WAIT_ASSIGN},
          jr_req_status_seq = ${30},
          jr_req_status_seq_sup = ${301},
          jr_req_upd_by = ${auditUserId},
          jr_req_upd_dt = SYSDATETIME()
      WHERE jr_req_id = ${assignment.jr_asg_req_id}
    `;

    await syncJrWhoCanReadUsers(tx, assignment.jr_asg_req_id);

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
        ${assignment.jr_asg_req_id},
        ${assignment.jr_req_no},
        ${"RECALL_ASSIGN"},
        ${assignment.jr_req_status || JR_STATUS.WAIT_ACCEPT},
        ${JR_STATUS.WAIT_ASSIGN},
        ${user.id},
        SYSDATETIME(),
        ${`Recall ${assignment.jr_asg_unit} assignment from ${assignment.jr_asg_emp_no || assignment.jr_asg_emp_name || "-"} for JR ${assignment.jr_req_no}: ${recallReason}`}
      )
    `;

    return assignment;
  });

  await sendJrAssignmentRecalledEmail({
    jrReqId: recalledAssignment.jr_asg_req_id,
    jrNo: recalledAssignment.jr_req_no,
    unit: recalledAssignment.jr_asg_unit,
    technicianName: recalledAssignment.jr_asg_emp_name || recalledAssignment.jr_asg_emp_no || "-",
    technicianEmail: recalledAssignment.jr_asg_email || null,
    reason: recallReason,
    requestOrigin,
  }).catch((error) => {
    console.error("[mail] assignment recall notification failed", error);
  });

  return recalledAssignment;
}

export async function getJrAssignmentTeamMembers(
  assignmentIds: string[],
) {
  await ensureJrAssignTable();

  const safeAssignmentIds = Array.from(
    new Set(
      assignmentIds
        .map((id) => id.trim())
        .filter((id) => /^\d+$/.test(id)),
    ),
  );

  if (safeAssignmentIds.length === 0) {
    return [];
  }

  return await prisma.$queryRaw<JrAssignmentTeamMember[]>`
    SELECT
      CONVERT(varchar(30), jr_team_id) AS jr_team_id,
      CONVERT(varchar(30), jr_team_asg_id) AS jr_team_asg_id,
      CONVERT(varchar(30), jr_team_req_id) AS jr_team_req_id,
      jr_team_emp_no,
      jr_team_emp_name,
      jr_team_dept,
      jr_team_cc,
      jr_team_email
    FROM dbo.jr_assign_team
    WHERE CONVERT(varchar(30), jr_team_asg_id)
      IN (${Prisma.join(safeAssignmentIds)})
      AND jr_team_status = ${"ACTIVE"}
    ORDER BY jr_team_cr_dt ASC, jr_team_id ASC
  `;
}

export async function addJrAssignmentTeamMembers({
  assignmentId,
  members,
  user,
}: {
  assignmentId: string;
  members: Array<{
    empNo: string;
    empName: string;
    dept: string;
    costCenter: string;
    email: string;
  }>;
  user: SessionUser;
}) {
  await ensureJrAssignTable();
  await ensureJrWhoCanReadColumn();
  const shouldRequireTeamMember = false;
  const isAdmin = await isAdminUser(user);
  const userIdentityValues = getUserIdentityValues(user);

  if (shouldRequireTeamMember && members.length === 0) {
    throw new Error("กรุณาเลือกสมาชิกทีมอย่างน้อย 1 คน");
  }

  return await prisma.$transaction(async (tx) => {
    const assignment = await getAssignmentForUser(
      tx,
      assignmentId,
      userIdentityValues,
      isAdmin,
    );

    if (!assignment) {
      throw new Error(
        "ไม่พบงานที่มอบหมาย หรือคุณไม่มีสิทธิ์เพิ่มทีมให้รายการนี้",
      );
    }

    if (
      assignment.jr_asg_status !== "ASSIGNED" &&
      assignment.jr_asg_status !== "ACCEPTED"
    ) {
      throw new Error("สถานะงานไม่ถูกต้อง");
    }

    if (!assignment.jr_asg_team_code) {
      throw new Error("ไม่พบ Team ของงานที่มอบหมาย");
    }

    const canonicalMembers = await resolveTechnicianSelections(
      tx,
      members
        .filter((member) => member.empNo)
        .map((member) => ({
          unit: assignment.jr_asg_unit as AssignmentUnitCode,
          teamCode: assignment.jr_asg_team_code as string,
          empNo: member.empNo,
        })),
    );

    for (const member of canonicalMembers) {
      await tx.$executeRaw`
        MERGE dbo.jr_assign_team AS target
        USING (
          SELECT
            ${assignmentId} AS jr_team_asg_id,
            ${assignment.jr_req_no} AS jr_team_req_no,
            ${member.empNo} AS jr_team_emp_no
        ) AS source
        ON target.jr_team_asg_id = source.jr_team_asg_id
          AND target.jr_team_emp_no = source.jr_team_emp_no
        WHEN MATCHED THEN
          UPDATE SET
            jr_team_req_no = source.jr_team_req_no,
            jr_team_emp_name = ${member.empName},
            jr_team_dept = ${member.dept || null},
            jr_team_cc = ${member.costCenter || null},
            jr_team_email = ${member.email || null},
            jr_team_status = ${"ACTIVE"},
            jr_team_upd_by = ${user.id},
            jr_team_upd_dt = SYSDATETIME()
        WHEN NOT MATCHED THEN
          INSERT (
            jr_team_asg_id,
            jr_team_req_id,
            jr_team_req_no,
            jr_team_emp_no,
            jr_team_emp_name,
            jr_team_dept,
            jr_team_cc,
            jr_team_email,
            jr_team_status,
            jr_team_cr_by,
            jr_team_cr_dt,
            jr_team_upd_by,
            jr_team_upd_dt
          )
          VALUES (
            ${assignmentId},
            ${assignment.jr_asg_req_id},
            ${assignment.jr_req_no},
            ${member.empNo},
            ${member.empName},
            ${member.dept || null},
            ${member.costCenter || null},
            ${member.email || null},
            ${"ACTIVE"},
            ${user.id},
            SYSDATETIME(),
            ${user.id},
            SYSDATETIME()
          );
      `;
    }

    await syncJrWhoCanReadUsers(tx, assignment.jr_asg_req_id, [
      ...canonicalMembers.map((member) => member.empNo),
      ...canonicalMembers.map((member) => member.empName),
      ...canonicalMembers.map((member) => member.email),
    ]);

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
        ${assignment.jr_asg_req_id},
        ${assignment.jr_req_no},
        ${"ADD_TEAM"},
        ${"ACCEPTED"},
        ${"ACCEPTED"},
        ${user.id},
        SYSDATETIME(),
        ${
          canonicalMembers.length > 0
            ? `Add team to ${assignment.jr_asg_unit} assignment for JR ${assignment.jr_req_no}: ${canonicalMembers.map((member) => member.empNo).join(", ")}`
            : `Confirm no additional team for ${assignment.jr_asg_unit} assignment on JR ${assignment.jr_req_no}`
        }
      )
    `;

    return assignment;
  });
}

async function resolveTechnicianSelections(
  tx: Prisma.TransactionClient,
  selections: readonly TechnicianSelection[],
): Promise<CanonicalTechnician[]> {
  if (selections.length === 0) return [];

  const requested = selections.map((selection) => ({
    ...selection,
    teamCode: normalizeTeamCode(selection.teamCode),
    roleCode: getTechnicianRoleCode(selection.unit, selection.teamCode),
    normalizedEmpNo: normalizeIdentity(selection.empNo),
  }));
  const roleCodes = Array.from(new Set(requested.map((selection) => selection.roleCode)));
  const roleLookupCodes = Array.from(
    new Set([
      ...roleCodes.flatMap((roleCode) => getRoleAliasValues(roleCode)),
      "TECHNICIAN",
      "ADMIN",
      "C_ADMIN",
      ...requested.map((selection) => `C_${selection.teamCode}`),
    ]),
  );
  const employeeNumbers = Array.from(
    new Set(
      requested
        .flatMap((selection) => getIdentityLookupValues(selection.empNo))
        .filter(Boolean),
    ),
  );

  if (employeeNumbers.length === 0) {
    throw new Error("กรุณาเลือกพนักงานจากรายการค้นหา");
  }

  const rows = await tx.$queryRaw<TechnicianIdentityRow[]>`
    SELECT
      role_user.jr_role_emp_no,
      role_user.jr_role_username,
      role_user.jr_role_name,
      role_user.jr_role_email,
      role_user.jr_role_role,
      employee.emp_person_num,
      employee.emp_scg_emp_id,
      employee.emp_display_id,
      employee.emp_user_id,
      employee.emp_name,
      employee.emp_dept,
      employee.emp_cost_center,
      employee.emp_email
    FROM dbo.jr_role_user role_user
    OUTER APPLY (
      SELECT TOP (1)
        COALESCE(emp.emp_scg_emp_id, emp.emp_person_num, emp.emp_user_id) AS emp_display_id,
        emp.emp_person_num,
        emp.emp_scg_emp_id,
        emp.emp_user_id,
        LTRIM(RTRIM(CONCAT(
          COALESCE(emp.emp_th_firstname, emp.emp_en_firstname, ''),
          ' ',
          COALESCE(emp.emp_th_lastname, emp.emp_en_lastname, '')
        ))) AS emp_name,
        COALESCE(
          emp.emp_en_div,
          emp.emp_th_div,
          emp.emp_en_dept,
          emp.emp_th_dept,
          emp.emp_en_sec,
          emp.emp_th_sec
        ) AS emp_dept,
        emp.emp_cc_code AS emp_cost_center,
        emp.emp_email_bus AS emp_email
      FROM dbo.emp_mstr emp
      WHERE emp.emp_person_num = role_user.jr_role_emp_no
        OR emp.emp_scg_emp_id = role_user.jr_role_emp_no
        OR emp.emp_user_id = role_user.jr_role_username
        OR emp.emp_user_id = role_user.jr_role_emp_no
        OR emp.emp_email_bus = role_user.jr_role_email
      ORDER BY
        CASE
          WHEN emp.emp_person_num = role_user.jr_role_emp_no
            OR emp.emp_scg_emp_id = role_user.jr_role_emp_no
          THEN 0
          WHEN emp.emp_user_id = role_user.jr_role_username
            OR emp.emp_user_id = role_user.jr_role_emp_no
          THEN 1
          ELSE 2
        END ASC
    ) employee
    WHERE LTRIM(RTRIM(role_user.jr_role_status)) = ${"ACTIVE"}
      AND LTRIM(RTRIM(role_user.jr_role_role)) IN (${Prisma.join(roleLookupCodes)})
      AND (
        LTRIM(RTRIM(role_user.jr_role_emp_no)) IN (${Prisma.join(employeeNumbers)})
        OR REPLACE(LTRIM(RTRIM(role_user.jr_role_emp_no)), '-', '') IN (${Prisma.join(employeeNumbers)})
        OR LTRIM(RTRIM(COALESCE(role_user.jr_role_username, ''))) IN (${Prisma.join(employeeNumbers)})
        OR LTRIM(RTRIM(COALESCE(role_user.jr_role_email, ''))) IN (${Prisma.join(employeeNumbers)})
        OR LTRIM(RTRIM(COALESCE(employee.emp_person_num, ''))) IN (${Prisma.join(employeeNumbers)})
        OR REPLACE(LTRIM(RTRIM(COALESCE(employee.emp_person_num, ''))), '-', '') IN (${Prisma.join(employeeNumbers)})
        OR LTRIM(RTRIM(COALESCE(employee.emp_scg_emp_id, ''))) IN (${Prisma.join(employeeNumbers)})
        OR REPLACE(LTRIM(RTRIM(COALESCE(employee.emp_scg_emp_id, ''))), '-', '') IN (${Prisma.join(employeeNumbers)})
        OR LTRIM(RTRIM(COALESCE(employee.emp_display_id, ''))) IN (${Prisma.join(employeeNumbers)})
        OR REPLACE(LTRIM(RTRIM(COALESCE(employee.emp_display_id, ''))), '-', '') IN (${Prisma.join(employeeNumbers)})
        OR LTRIM(RTRIM(COALESCE(employee.emp_user_id, ''))) IN (${Prisma.join(employeeNumbers)})
        OR LTRIM(RTRIM(COALESCE(employee.emp_email, ''))) IN (${Prisma.join(employeeNumbers)})
      )
  `;

  return requested.map((selection) => {
    const row = rows.find(
      (candidate) =>
        isTechnicianRoleMatch(candidate.jr_role_role, selection.roleCode, selection.teamCode) &&
        [
          candidate.jr_role_emp_no,
          candidate.jr_role_username,
          candidate.jr_role_email,
          candidate.emp_person_num,
          candidate.emp_scg_emp_id,
          candidate.emp_display_id,
          candidate.emp_user_id,
          candidate.emp_email,
        ].some((value) => normalizeIdentity(value) === selection.normalizedEmpNo),
    );

    if (!row) {
      console.warn("[assignment] technician role lookup fallback", {
        empNo: selection.empNo,
        unit: selection.unit,
        teamCode: selection.teamCode,
        roleCode: selection.roleCode,
      });

      return {
        unit: selection.unit,
        teamCode: selection.teamCode,
        empNo: selection.empNo,
        empName: selection.empName || selection.empNo,
        dept: selection.dept || selection.roleCode,
        costCenter: selection.costCenter || "",
        email: selection.email || "",
      };
    }
    return {
      unit: selection.unit,
      teamCode: selection.teamCode,
      empNo: row.emp_display_id || row.jr_role_emp_no,
      empName:
        row.emp_name ||
        row.jr_role_name ||
        row.emp_user_id ||
        row.jr_role_username ||
        row.jr_role_emp_no,
      dept: row.emp_dept || row.jr_role_role,
      costCenter: row.emp_cost_center || "",
      email: row.emp_email || row.jr_role_email || "",
    };
  });
}

function isTechnicianRoleMatch(
  actualRole: string,
  expectedRole: string,
  expectedTeamCode: string,
) {
  const normalizedActualRole = normalizeRole(actualRole);

  return (
    normalizedActualRole === expectedRole ||
    normalizedActualRole === "TECHNICIAN" ||
    normalizedActualRole === "ADMIN" ||
    normalizedActualRole === "C_ADMIN" ||
    normalizedActualRole === `C_${normalizeTeamCode(expectedTeamCode)}`
  );
}

function getTechnicianRoleCode(unit: AssignmentUnitCode, teamCode: string) {
  const normalizedTeamCode = normalizeTeamCode(teamCode);

  if (!(["M", "UT", "ENG"] as const).includes(unit)) {
    throw new Error("หน่วยงานที่เลือกไม่ถูกต้อง");
  }

  if (!isKnownTeamCode(normalizedTeamCode)) {
    throw new Error("Team ที่เลือกไม่ถูกต้อง");
  }

  const roleFamily = unit === "M" ? "MTN" : unit;
  return `${roleFamily}_${normalizedTeamCode}`;
}

function getUserIdentityValues(user: SessionUser) {
  return Array.from(
    new Set(
      [user.id, user.username, user.email]
        .flatMap((value) => {
          const trimmed = value?.trim();
          if (!trimmed) return [];
          const normalizedEmployeeNo = trimmed.replace(/-/g, "");
          return [trimmed, trimmed.toUpperCase(), normalizedEmployeeNo];
        })
        .filter(Boolean),
    ),
  );
}

function normalizeIdentity(value: string | null | undefined) {
  return value?.trim().toUpperCase().replace(/-/g, "") ?? "";
}

function getIdentityLookupValues(value: string | null | undefined) {
  const trimmed = value?.trim();
  if (!trimmed) return [];

  return Array.from(
    new Set([
      trimmed,
      trimmed.toUpperCase(),
      trimmed.toLowerCase(),
      trimmed.replace(/-/g, ""),
      trimmed.toUpperCase().replace(/-/g, ""),
    ]),
  );
}

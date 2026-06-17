import { prisma } from "@/lib/db";
import { sendJrAssignedEmail } from "@/lib/jr-email";
import { hasRoleUser, isAdminUser } from "@/lib/roles";
import { JR_STATUS } from "@/lib/jr-status";
import { getAuditUserId, type SessionUser } from "@/lib/session";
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

type EditableJrDetailRow = {
  jr_req_id: string;
  jr_req_no: string;
  jr_req_detail: string | null;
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

export async function assignJrToTechnicians(
  input: JrAssignmentInput,
  user: SessionUser,
  requestOrigin?: string,
) {
  await ensureJrAssignTable();
  await ensureJrWhoCanReadColumn();
  const auditUserId = getAuditUserId(user);

  if (input.assignments.length === 0) {
    throw new Error("กรุณาเลือกหน่วยงานและพนักงานรับผิดชอบอย่างน้อย 1 รายการ");
  }

    const invalid = input.assignments.find(
    (assignment) =>
      !assignment.unit || !assignment.teamCode || !assignment.empNo || !assignment.empName,
  );

  if (invalid) {
    throw new Error("กรุณาเลือกพนักงานรับผิดชอบให้ครบทุกหน่วยงาน");
  }

  const result = await prisma.$transaction(async (tx) => {
    const requestRows = await tx.$queryRaw<JrAssignRequestRow[]>`
      SELECT TOP (1)
        CONVERT(varchar(30), jr_req_id) AS jr_req_id,
        jr_req_no,
        jr_req_status
      FROM dbo.jr_req WITH (UPDLOCK, HOLDLOCK)
      WHERE jr_req_id = ${input.jrId}
        AND jr_req_status IN (${JR_STATUS.WAIT_ASSIGN}, ${JR_STATUS.WAIT_ACCEPT}, ${JR_STATUS.APPROVED}, ${JR_STATUS.TEC_REJECT})
    `;
    const jr = requestRows[0];

    if (!jr) {
      throw new Error("JR นี้ยังไม่พร้อมมอบหมายงาน หรือไม่มีเอกสารนี้ในระบบ");
    }

    for (const assignment of input.assignments) {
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
      ...input.assignments.map((assignment) => assignment.empName),
      ...input.assignments.map((assignment) => assignment.empNo),
      ...input.assignments.map((assignment) => assignment.email),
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
        ${`Assign JR ${jr.jr_req_no} to ${input.assignments.map((assignment) => `${assignment.unit}:${assignment.empNo}`).join(", ")}`}
      )
    `;

    return jr;
  });

  await Promise.all(
    input.assignments.map((assignment) =>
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
  const isAdmin = await isAdminUser(input.user);
  const canDispatch = await hasRoleUser(input.user, ["DISPATCHER"]);
  const auditUserId = getAuditUserId(input.user);

  if (!isAdmin && !canDispatch) {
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
    const rows = await tx.$queryRaw<EditableJrDetailRow[]>`
      SELECT TOP (1)
        CONVERT(varchar(30), jr_req_id) AS jr_req_id,
        jr_req_no,
        jr_req_detail,
        jr_req_status
      FROM dbo.jr_req WITH (UPDLOCK, HOLDLOCK)
      WHERE jr_req_id = ${jrId}
        AND jr_req_status IN (
          ${JR_STATUS.WAIT_ASSIGN},
          ${JR_STATUS.WAIT_ACCEPT},
          ${JR_STATUS.APPROVED},
          ${JR_STATUS.ACCEPTED},
          ${JR_STATUS.TEC_REJECT},
          ${JR_STATUS.IN_PROGRESS}
        )
        AND (
          ${isAdmin ? 1 : 0} = 1
          OR jr_req_com_code = ${input.user.companyCode}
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

export async function acceptJrAssignment(
  assignmentId: string,
  user: SessionUser,
) {
  await ensureJrAssignTable();
  await ensureJrWhoCanReadColumn();
  const isAdmin = await isAdminUser(user);
  const auditUserId = getAuditUserId(user);

  return await prisma.$transaction(async (tx) => {
    const assignmentRows = await tx.$queryRaw<
      Array<{
        jr_asg_id: string;
        jr_asg_req_id: string;
        jr_asg_unit: string;
        jr_asg_emp_no: string | null;
        jr_asg_emp_name: string | null;
        jr_asg_status: string | null;
        jr_req_no: string;
        jr_req_status: string | null;
      }>
    >`
      SELECT TOP (1)
        CONVERT(varchar(30), a.jr_asg_id) AS jr_asg_id,
        CONVERT(varchar(30), a.jr_asg_req_id) AS jr_asg_req_id,
        a.jr_asg_unit,
        a.jr_asg_emp_no,
        a.jr_asg_emp_name,
        a.jr_asg_status,
        r.jr_req_no,
        r.jr_req_status
      FROM dbo.jr_assign a WITH (UPDLOCK, HOLDLOCK)
      JOIN dbo.jr_req r
        ON r.jr_req_id = a.jr_asg_req_id
      WHERE a.jr_asg_id = ${assignmentId}
        AND (
          a.jr_asg_emp_no = ${user.id}
          OR ${isAdmin ? 1 : 0} = 1
        )
    `;
    const assignment = assignmentRows[0];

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
  const auditUserId = getAuditUserId(user);

  if (!reason) {
    throw new Error("กรุณาระบุเหตุผลที่ไม่รับงาน");
  }

  if (reason.length > 1000) {
    throw new Error("เหตุผลต้องไม่เกิน 1000 ตัวอักษร");
  }

  return await prisma.$transaction(async (tx) => {
    const assignmentRows = await tx.$queryRaw<
      Array<{
        jr_asg_id: string;
        jr_asg_req_id: string;
        jr_asg_unit: string;
        jr_asg_emp_no: string | null;
        jr_asg_status: string | null;
        jr_req_no: string;
        jr_req_status: string | null;
      }>
    >`
      SELECT TOP (1)
        CONVERT(varchar(30), a.jr_asg_id) AS jr_asg_id,
        CONVERT(varchar(30), a.jr_asg_req_id) AS jr_asg_req_id,
        a.jr_asg_unit,
        a.jr_asg_emp_no,
        a.jr_asg_status,
        r.jr_req_no,
        r.jr_req_status
      FROM dbo.jr_assign a WITH (UPDLOCK, HOLDLOCK)
      JOIN dbo.jr_req r
        ON r.jr_req_id = a.jr_asg_req_id
      WHERE a.jr_asg_id = ${assignmentId}
        AND a.jr_asg_status = ${"ASSIGNED"}
        AND (
          a.jr_asg_emp_no = ${user.id}
          OR ${isAdmin ? 1 : 0} = 1
        )
    `;
    const assignment = assignmentRows[0];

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
        ${"REJECT_ASSIGN"},
        ${JR_STATUS.TEC_REJECT},
        ${JR_STATUS.WAIT_ASSIGN},
        ${user.id},
        SYSDATETIME(),
        ${`Reject ${assignment.jr_asg_unit} assignment for JR ${assignment.jr_req_no}: ${reason}`}
      )
    `;

    return assignment;
  });
}

export async function getJrAssignmentTeamMembers(assignmentIds: string[]) {
  await ensureJrAssignTable();

  if (assignmentIds.length === 0) {
    return [];
  }

  const idList = assignmentIds
    .map((id) => Number(id))
    .filter((id) => Number.isInteger(id) && id > 0);

  if (idList.length === 0) {
    return [];
  }

  return await prisma.$queryRawUnsafe<JrAssignmentTeamMember[]>(`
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
    WHERE jr_team_asg_id IN (${idList.join(",")})
      AND jr_team_status = 'ACTIVE'
    ORDER BY jr_team_cr_dt ASC, jr_team_id ASC
  `);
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

  if (shouldRequireTeamMember && members.length === 0) {
    throw new Error("กรุณาเลือกสมาชิกทีมอย่างน้อย 1 คน");
  }

  return await prisma.$transaction(async (tx) => {
    const assignmentRows = await tx.$queryRaw<
      Array<{
        jr_asg_id: string;
        jr_asg_req_id: string;
        jr_asg_emp_no: string | null;
        jr_asg_status: string | null;
        jr_asg_unit: string;
        jr_req_no: string;
      }>
    >`
      SELECT TOP (1)
        CONVERT(varchar(30), a.jr_asg_id) AS jr_asg_id,
        CONVERT(varchar(30), a.jr_asg_req_id) AS jr_asg_req_id,
        a.jr_asg_emp_no,
        a.jr_asg_status,
        a.jr_asg_unit,
        r.jr_req_no
      FROM dbo.jr_assign a WITH (UPDLOCK, HOLDLOCK)
      JOIN dbo.jr_req r
        ON r.jr_req_id = a.jr_asg_req_id
      WHERE a.jr_asg_id = ${assignmentId}
        AND (
          a.jr_asg_emp_no = ${user.id}
          OR ${isAdmin ? 1 : 0} = 1
        )
    `;
    const assignment = assignmentRows[0];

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

    for (const member of members) {
      if (!member.empNo || !member.empName) continue;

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
      ...members.map((member) => member.empNo),
      ...members.map((member) => member.empName),
      ...members.map((member) => member.email),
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
          members.length > 0
            ? `Add team to ${assignment.jr_asg_unit} assignment for JR ${assignment.jr_req_no}: ${members.map((member) => member.empNo).join(", ")}`
            : `Confirm no additional team for ${assignment.jr_asg_unit} assignment on JR ${assignment.jr_req_no}`
        }
      )
    `;

    return assignment;
  });
}

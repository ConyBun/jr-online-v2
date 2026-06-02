import { prisma } from "@/lib/db";
import type { SessionUser } from "@/lib/session";

export type JrRole = "ADMIN" | "DISPATCHER" | "TECHNICIAN";

export type JrRoleUserRow = {
  jr_role_id: string;
  jr_role_emp_no: string;
  jr_role_username: string | null;
  jr_role_name: string | null;
  jr_role_email: string | null;
  jr_role_role: JrRole;
  jr_role_status: string;
  jr_role_cr_by: string | null;
  jr_role_cr_dt: string;
  jr_role_disabled_by: string | null;
  jr_role_disabled_dt: string | null;
};

const ROLE_VALUES: JrRole[] = ["ADMIN", "DISPATCHER", "TECHNICIAN"];

export async function ensureJrRoleTable() {
  await prisma.$executeRaw`
    IF OBJECT_ID(N'dbo.jr_role_user', N'U') IS NULL
    BEGIN
      CREATE TABLE dbo.jr_role_user (
        jr_role_id bigint IDENTITY(1,1) NOT NULL PRIMARY KEY,
        jr_role_emp_no nvarchar(50) NOT NULL,
        jr_role_username nvarchar(255) NULL,
        jr_role_name nvarchar(255) NULL,
        jr_role_email nvarchar(255) NULL,
        jr_role_role nvarchar(30) NOT NULL,
        jr_role_status nvarchar(20) NOT NULL,
        jr_role_cr_by nvarchar(50) NULL,
        jr_role_cr_dt datetime2 NOT NULL,
        jr_role_disabled_by nvarchar(50) NULL,
        jr_role_disabled_dt datetime2 NULL,
        jr_role_upd_by nvarchar(50) NULL,
        jr_role_upd_dt datetime2 NOT NULL
      );

      CREATE UNIQUE INDEX UX_jr_role_user_emp_role
        ON dbo.jr_role_user (jr_role_emp_no, jr_role_role);

      CREATE INDEX IX_jr_role_user_status
        ON dbo.jr_role_user (jr_role_status, jr_role_role);
    END

    IF COL_LENGTH('dbo.jr_role_user', 'jr_role_disabled_by') IS NULL
    BEGIN
      ALTER TABLE dbo.jr_role_user
      ADD jr_role_disabled_by nvarchar(50) NULL;
    END

    IF COL_LENGTH('dbo.jr_role_user', 'jr_role_disabled_dt') IS NULL
    BEGIN
      ALTER TABLE dbo.jr_role_user
      ADD jr_role_disabled_dt datetime2 NULL;
    END
  `;
}

export async function isAdminUser(user: Pick<SessionUser, "id" | "username"> | null | undefined) {
  if (!user) return false;
  if (isLocalAdmin(user.id)) return true;
  if (isConfiguredAdmin(user)) return true;

  await ensureJrRoleTable();

  const rows = await prisma.$queryRaw<Array<{ has_role: number }>>`
    SELECT TOP (1) 1 AS has_role
    FROM dbo.jr_role_user
    WHERE jr_role_status = ${"ACTIVE"}
      AND jr_role_role = ${"ADMIN"}
      AND (
        jr_role_emp_no = ${user.id}
        OR jr_role_username = ${user.username}
      )
  `;

  return rows.length > 0;
}

export async function hasRoleUser(
  user: Pick<SessionUser, "id" | "username"> | null | undefined,
  roles: JrRole[],
) {
  if (!user) return false;
  if (await isAdminUser(user)) return true;
  const roleOne = roles[0] ?? "";
  const roleTwo = roles[1] ?? "";
  const roleThree = roles[2] ?? "";

  await ensureJrRoleTable();

  const rows = await prisma.$queryRaw<Array<{ has_role: number }>>`
    SELECT TOP (1) 1 AS has_role
    FROM dbo.jr_role_user
    WHERE jr_role_status = ${"ACTIVE"}
      AND (
        jr_role_role = ${roleOne}
        OR jr_role_role = ${roleTwo}
        OR jr_role_role = ${roleThree}
      )
      AND (
        jr_role_emp_no = ${user.id}
        OR jr_role_username = ${user.username}
      )
  `;

  return rows.length > 0;
}

export async function getRoleUsers() {
  await ensureJrRoleTable();

  return await prisma.$queryRaw<JrRoleUserRow[]>`
    SELECT
      CONVERT(varchar(30), jr_role_id) AS jr_role_id,
      jr_role_emp_no,
      jr_role_username,
      jr_role_name,
      jr_role_email,
      jr_role_role,
      jr_role_status,
      jr_role_cr_by,
      CONVERT(varchar(16), jr_role_cr_dt, 120) AS jr_role_cr_dt,
      jr_role_disabled_by,
      CONVERT(varchar(16), jr_role_disabled_dt, 120) AS jr_role_disabled_dt
    FROM dbo.jr_role_user
    ORDER BY
      CASE jr_role_status WHEN 'ACTIVE' THEN 1 ELSE 2 END,
      jr_role_role ASC,
      jr_role_emp_no ASC
  `;
}

export async function saveRoleUser(input: {
  empNo: string;
  username: string;
  name: string;
  email: string;
  role: JrRole;
  actorId: string;
}) {
  await ensureJrRoleTable();

  const empNo = input.empNo.trim();
  const role = normalizeRole(input.role);

  if (!empNo) {
    throw new Error("Employee number is required");
  }

  const employee = await findEmployee(empNo);
  const username = input.username.trim() || employee?.emp_user_id || null;
  const name = input.name.trim() || employee?.emp_name || null;
  const email = input.email.trim() || employee?.emp_email_bus || null;

  await prisma.$executeRaw`
    MERGE dbo.jr_role_user AS target
    USING (
      SELECT ${empNo} AS jr_role_emp_no, ${role} AS jr_role_role
    ) AS source
    ON target.jr_role_emp_no = source.jr_role_emp_no
      AND target.jr_role_role = source.jr_role_role
    WHEN MATCHED THEN
      UPDATE SET
        jr_role_username = ${username},
        jr_role_name = ${name},
        jr_role_email = ${email},
        jr_role_status = ${"ACTIVE"},
        jr_role_disabled_by = NULL,
        jr_role_disabled_dt = NULL,
        jr_role_upd_by = ${input.actorId},
        jr_role_upd_dt = SYSDATETIME()
    WHEN NOT MATCHED THEN
      INSERT (
        jr_role_emp_no,
        jr_role_username,
        jr_role_name,
        jr_role_email,
        jr_role_role,
        jr_role_status,
        jr_role_cr_by,
        jr_role_cr_dt,
        jr_role_disabled_by,
        jr_role_disabled_dt,
        jr_role_upd_by,
        jr_role_upd_dt
      )
      VALUES (
        ${empNo},
        ${username},
        ${name},
        ${email},
        ${role},
        ${"ACTIVE"},
        ${input.actorId},
        SYSDATETIME(),
        ${null},
        ${null},
        ${input.actorId},
        SYSDATETIME()
      );
  `;
}

export async function deactivateRoleUser(roleId: string, actorId: string) {
  await ensureJrRoleTable();

  const id = Number(roleId);

  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("Invalid role id");
  }

  await prisma.$executeRaw`
    UPDATE dbo.jr_role_user
    SET jr_role_status = ${"INACTIVE"},
        jr_role_disabled_by = ${actorId},
        jr_role_disabled_dt = SYSDATETIME(),
        jr_role_upd_by = ${actorId},
        jr_role_upd_dt = SYSDATETIME()
    WHERE jr_role_id = ${id}
  `;
}

export async function activateRoleUser(roleId: string, actorId: string) {
  await ensureJrRoleTable();

  const id = Number(roleId);

  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("Invalid role id");
  }

  await prisma.$executeRaw`
    UPDATE dbo.jr_role_user
    SET jr_role_status = ${"ACTIVE"},
        jr_role_disabled_by = NULL,
        jr_role_disabled_dt = NULL,
        jr_role_upd_by = ${actorId},
        jr_role_upd_dt = SYSDATETIME()
    WHERE jr_role_id = ${id}
  `;
}

export function normalizeRole(value: string): JrRole {
  const role = value.trim().toUpperCase();

  if (ROLE_VALUES.includes(role as JrRole)) {
    return role as JrRole;
  }

  return "ADMIN";
}

function isLocalAdmin(userId: string) {
  return userId === "LOCAL-ADMIN";
}

function isConfiguredAdmin(user: Pick<SessionUser, "id" | "username">) {
  const values = (process.env.JR_ADMIN_USERS ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);

  if (values.length === 0) return false;

  return values.includes(user.id.toLowerCase()) || values.includes(user.username.toLowerCase());
}

async function findEmployee(value: string) {
  const rows = await prisma.$queryRaw<Array<{
    emp_person_num: string;
    emp_user_id: string | null;
    emp_email_bus: string | null;
    emp_name: string | null;
  }>>`
    SELECT TOP (1)
      emp_person_num,
      emp_user_id,
      emp_email_bus,
      LTRIM(RTRIM(CONCAT(
        COALESCE(emp_th_firstname, emp_en_firstname, ''),
        ' ',
        COALESCE(emp_th_lastname, emp_en_lastname, '')
      ))) AS emp_name
    FROM dbo.emp_mstr
    WHERE emp_person_num = ${value}
      OR emp_user_id = ${value}
      OR emp_email_bus = ${value}
  `;

  return rows[0] ?? null;
}

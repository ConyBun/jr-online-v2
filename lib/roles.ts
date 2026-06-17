import { prisma } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import type { SessionUser } from "@/lib/session";

export const JR_ROLE_CODES = [
  "ADMIN",
  "DISPATCHER",
  "TECHNICIAN",
  "C_ADMIN",
  "C_NE1",
  "C_HK1",
  "C_NK1",
  "C_NK2",
  "MTN_NE1",
  "MTN_HK1",
  "MTN_NK1",
  "MTN_NK2",
  "UT_NE1",
  "UT_HK1",
  "UT_NK1",
  "UT_NK2",
  "ENG_NE1",
  "ENG_HK1",
  "ENG_NK1",
  "ENG_NK2",
] as const;

export type JrRole = (typeof JR_ROLE_CODES)[number];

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

export type JrRoleLogRow = {
  jr_role_log_id: string;
  jr_role_log_action: string;
  jr_role_log_emp_no: string | null;
  jr_role_log_username: string | null;
  jr_role_log_name: string | null;
  jr_role_log_from_role: string | null;
  jr_role_log_to_role: string | null;
  jr_role_log_by: string | null;
  jr_role_log_dt: string;
  jr_role_log_remark: string | null;
};

export type JrRoleLogPage = {
  rows: JrRoleLogRow[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

const ADMIN_ROLES: JrRole[] = ["ADMIN", "C_ADMIN"];
const DISPATCHER_ROLES: JrRole[] = ["DISPATCHER", "C_ADMIN", "C_NE1", "C_HK1", "C_NK1", "C_NK2"];
const TECHNICIAN_ROLES: JrRole[] = [
  "TECHNICIAN",
  "MTN_NE1",
  "MTN_HK1",
  "MTN_NK1",
  "MTN_NK2",
  "UT_NE1",
  "UT_HK1",
  "UT_NK1",
  "UT_NK2",
  "ENG_NE1",
  "ENG_HK1",
  "ENG_NK1",
  "ENG_NK2",
];

type RoleIdentityRow = {
  emp_person_num: string | null;
  emp_scg_emp_id: string | null;
  emp_user_id: string | null;
  emp_email_bus: string | null;
};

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

    IF OBJECT_ID(N'dbo.jr_role_log', N'U') IS NULL
    BEGIN
      CREATE TABLE dbo.jr_role_log (
        jr_role_log_id bigint IDENTITY(1,1) NOT NULL PRIMARY KEY,
        jr_role_log_action nvarchar(30) NOT NULL,
        jr_role_log_emp_no nvarchar(50) NULL,
        jr_role_log_username nvarchar(255) NULL,
        jr_role_log_name nvarchar(255) NULL,
        jr_role_log_from_role nvarchar(30) NULL,
        jr_role_log_to_role nvarchar(30) NULL,
        jr_role_log_by nvarchar(50) NULL,
        jr_role_log_dt datetime2 NOT NULL,
        jr_role_log_remark nvarchar(1000) NULL
      );

      CREATE INDEX IX_jr_role_log_dt
        ON dbo.jr_role_log (jr_role_log_dt DESC);

      CREATE INDEX IX_jr_role_log_emp
        ON dbo.jr_role_log (jr_role_log_emp_no, jr_role_log_username);
    END
  `;
}

export async function isAdminUser(user: Pick<SessionUser, "id" | "username"> | null | undefined) {
  if (!user) return false;
  if (isLocalAdmin(user.id)) return true;
  if (isConfiguredAdmin(user)) return true;

  await ensureJrRoleTable();
  const { exactValues, upperValues } = await getRoleIdentityValues(user);
  const safeExactValues = exactValues.length > 0 ? exactValues : ["__NO_ID__"];
  const safeUpperValues = upperValues.length > 0 ? upperValues : ["__NO_ID__"];

  const rows = await prisma.$queryRaw<Array<{ has_role: number }>>`
    SELECT TOP (1) 1 AS has_role
    FROM dbo.jr_role_user
    WHERE jr_role_status = ${"ACTIVE"}
      AND jr_role_role IN (${Prisma.join(ADMIN_ROLES)})
      AND (
        LTRIM(RTRIM(jr_role_emp_no)) IN (${Prisma.join(safeExactValues)})
        OR UPPER(LTRIM(RTRIM(COALESCE(jr_role_username, '')))) IN (${Prisma.join(safeUpperValues)})
        OR UPPER(LTRIM(RTRIM(COALESCE(jr_role_email, '')))) IN (${Prisma.join(safeUpperValues)})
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
  const expandedRoles = expandRoleGroups(roles);
  const roleValues = expandedRoles.length > 0 ? expandedRoles : ["__NO_ROLE__"];

  await ensureJrRoleTable();
  const { exactValues, upperValues } = await getRoleIdentityValues(user);
  const safeExactValues = exactValues.length > 0 ? exactValues : ["__NO_ID__"];
  const safeUpperValues = upperValues.length > 0 ? upperValues : ["__NO_ID__"];

  const rows = await prisma.$queryRaw<Array<{ has_role: number }>>`
    SELECT TOP (1) 1 AS has_role
    FROM dbo.jr_role_user
    WHERE jr_role_status = ${"ACTIVE"}
      AND jr_role_role IN (${Prisma.join(roleValues)})
      AND (
        LTRIM(RTRIM(jr_role_emp_no)) IN (${Prisma.join(safeExactValues)})
        OR UPPER(LTRIM(RTRIM(COALESCE(jr_role_username, '')))) IN (${Prisma.join(safeUpperValues)})
        OR UPPER(LTRIM(RTRIM(COALESCE(jr_role_email, '')))) IN (${Prisma.join(safeUpperValues)})
      )
  `;

  return rows.length > 0;
}

export async function getActiveRoleCodesForUser(
  user: Pick<SessionUser, "id" | "username"> | null | undefined,
) {
  if (!user) return [];

  await ensureJrRoleTable();
  const { exactValues, upperValues } = await getRoleIdentityValues(user);
  const safeExactValues = exactValues.length > 0 ? exactValues : ["__NO_ID__"];
  const safeUpperValues = upperValues.length > 0 ? upperValues : ["__NO_ID__"];

  const rows = await prisma.$queryRaw<Array<{ jr_role_role: JrRole }>>`
    SELECT jr_role_role
    FROM dbo.jr_role_user
    WHERE jr_role_status = ${"ACTIVE"}
      AND (
        LTRIM(RTRIM(jr_role_emp_no)) IN (${Prisma.join(safeExactValues)})
        OR UPPER(LTRIM(RTRIM(COALESCE(jr_role_username, '')))) IN (${Prisma.join(safeUpperValues)})
        OR UPPER(LTRIM(RTRIM(COALESCE(jr_role_email, '')))) IN (${Prisma.join(safeUpperValues)})
      )
    ORDER BY jr_role_role ASC
  `;

  return rows.map((row) => row.jr_role_role);
}

export async function getRoleDebugInfo(
  user: Pick<SessionUser, "id" | "username"> | null | undefined,
) {
  if (!user) {
    return {
      userId: null,
      username: null,
      identities: [],
      roles: [],
      configuredAdmin: false,
      localAdmin: false,
    };
  }

  const { exactValues } = await getRoleIdentityValues(user);

  return {
    userId: user.id,
    username: user.username,
    identities: exactValues,
    roles: await getActiveRoleCodesForUser(user),
    configuredAdmin: isConfiguredAdmin(user),
    localAdmin: isLocalAdmin(user.id),
  };
}

export function getCenterTeamCodeFromRoles(
  roles: readonly string[],
  plantCode?: string | null,
) {
  const plantTeamCode = mapPlantCodeToTeamCode(plantCode);

  if (roles.includes("C_ADMIN")) {
    return plantTeamCode;
  }

  const centerRole = roles.find((role) => /^C_(NE1|HK1|NK1|NK2)$/.test(role));
  const roleTeamCode = centerRole?.replace("C_", "") ?? "";

  if (plantTeamCode && roleTeamCode && plantTeamCode !== roleTeamCode) {
    return "";
  }

  return roleTeamCode || plantTeamCode;
}

export function mapPlantCodeToTeamCode(plantCode?: string | null) {
  const normalizedPlant = plantCode?.trim().toUpperCase();
  const plantMap: Record<string, string> = {
    NKIE: "NE1",
    HK: "HK1",
    NK1: "NK1",
    NK2: "NK2",
  };

  return normalizedPlant ? plantMap[normalizedPlant] || "" : "";
}

export function mapPlantCodeToCompanyCode(plantCode?: string | null) {
  const normalizedPlant = plantCode?.trim().toUpperCase();
  const companyMap: Record<string, string> = {
    SCG: "0650",
    NKIE: "0650",
    HK: "0650",
    NK1: "0650",
    NK2: "0650",
  };

  return normalizedPlant ? companyMap[normalizedPlant] || null : null;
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

export async function getRoleLogs(page = 1, pageSize = 10): Promise<JrRoleLogPage> {
  await ensureJrRoleTable();

  const safePageSize = Math.min(Math.max(pageSize, 1), 50);
  const safePage = Math.max(page, 1);
  const offset = (safePage - 1) * safePageSize;
  const totalRows = await prisma.$queryRaw<Array<{ total: number }>>`
    SELECT COUNT(1) AS total
    FROM dbo.jr_role_log
  `;
  const total = Number(totalRows[0]?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / safePageSize));
  const boundedPage = Math.min(safePage, totalPages);
  const boundedOffset = (boundedPage - 1) * safePageSize;

  const rows = await prisma.$queryRaw<JrRoleLogRow[]>`
    SELECT
      CONVERT(varchar(30), jr_role_log_id) AS jr_role_log_id,
      jr_role_log_action,
      jr_role_log_emp_no,
      jr_role_log_username,
      jr_role_log_name,
      jr_role_log_from_role,
      jr_role_log_to_role,
      jr_role_log_by,
      CONVERT(varchar(16), jr_role_log_dt, 120) AS jr_role_log_dt,
      jr_role_log_remark
    FROM dbo.jr_role_log
    ORDER BY jr_role_log_dt DESC, jr_role_log_id DESC
    OFFSET ${boundedOffset} ROWS
    FETCH NEXT ${safePageSize} ROWS ONLY
  `;

  return {
    rows,
    page: boundedPage,
    pageSize: safePageSize,
    total,
    totalPages,
  };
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

  await insertRoleLog({
    action: "SAVE",
    empNo,
    username,
    name,
    fromRole: null,
    toRole: role,
    actorId: input.actorId,
    remark: "Save or activate role user",
  });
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

  await insertRoleLogById({
    roleId: id,
    action: "DISABLE",
    actorId,
    remark: "Disable role user",
  });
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

  await insertRoleLogById({
    roleId: id,
    action: "ENABLE",
    actorId,
    remark: "Enable role user",
  });
}

export function normalizeRole(value: string): JrRole {
  const role = value.trim().toUpperCase();

  if ((JR_ROLE_CODES as readonly string[]).includes(role)) {
    return role as JrRole;
  }

  return "ADMIN";
}

function expandRoleGroups(roles: JrRole[]) {
  const expanded = new Set<JrRole>();

  for (const role of roles) {
    if (role === "ADMIN") {
      ADMIN_ROLES.forEach((value) => expanded.add(value));
    } else if (role === "DISPATCHER") {
      DISPATCHER_ROLES.forEach((value) => expanded.add(value));
    } else if (role === "TECHNICIAN") {
      TECHNICIAN_ROLES.forEach((value) => expanded.add(value));
    } else {
      expanded.add(role);
    }
  }

  return Array.from(expanded);
}


function isLocalAdmin(userId: string) {
  return userId === "LOCAL-ADMIN";
}

function isConfiguredAdmin(user: Pick<SessionUser, "id" | "username">) {
  const values = (process.env.JR_ADMIN_USERS ?? "")
    .split(",")
    .flatMap((value) => getIdentityVariants(value))
    .map((value) => value.toLowerCase())
    .filter(Boolean);

  if (values.length === 0) return false;

  const userValues = [user.id, user.username]
    .flatMap((value) => getIdentityVariants(value))
    .map((value) => value.toLowerCase());

  return userValues.some((value) => values.includes(value));
}

async function getRoleIdentityValues(user: Pick<SessionUser, "id" | "username">) {
  const values = new Set<string>();
  const addValue = (value: string | null | undefined) => {
    for (const variant of getIdentityVariants(value)) {
      values.add(variant);
    }
  };

  addValue(user.id);
  addValue(user.username);

  const baseValues = Array.from(values);
  const safeSearchValues = baseValues.length > 0 ? baseValues : ["__NO_ID__"];
  const rows = await prisma.$queryRaw<RoleIdentityRow[]>`
    SELECT TOP (10)
      emp_person_num,
      emp_scg_emp_id,
      emp_user_id,
      emp_email_bus
    FROM dbo.emp_mstr
    WHERE LTRIM(RTRIM(COALESCE(emp_person_num, ''))) IN (${Prisma.join(safeSearchValues)})
      OR LTRIM(RTRIM(COALESCE(emp_scg_emp_id, ''))) IN (${Prisma.join(safeSearchValues)})
      OR UPPER(LTRIM(RTRIM(COALESCE(emp_user_id, '')))) IN (${Prisma.join(
        safeSearchValues.map((value) => value.toUpperCase()),
      )})
      OR UPPER(LTRIM(RTRIM(COALESCE(emp_email_bus, '')))) IN (${Prisma.join(
        safeSearchValues.map((value) => value.toUpperCase()),
      )})
  `;

  for (const row of rows) {
    addValue(row.emp_person_num);
    addValue(row.emp_scg_emp_id);
    addValue(row.emp_user_id);
    addValue(row.emp_email_bus);
  }

  const exactValues = Array.from(values);
  const upperValues = exactValues.map((value) => value.toUpperCase());

  return {
    exactValues,
    upperValues,
  };
}

function getIdentityVariants(value: string | null | undefined) {
  const trimmed = value?.trim();
  if (!trimmed) return [];

  const variants = new Set<string>([trimmed]);
  const slashParts = trimmed.split("\\").filter(Boolean);
  const slashName = slashParts[slashParts.length - 1];

  if (slashName) {
    variants.add(slashName);
  }

  const [mailName] = trimmed.split("@");
  if (mailName) {
    variants.add(mailName);
  }

  return Array.from(variants).filter(Boolean);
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
      OR emp_scg_emp_id = ${value}
      OR emp_user_id = ${value}
      OR emp_email_bus = ${value}
  `;

  return rows[0] ?? null;
}

async function insertRoleLog(input: {
  action: string;
  empNo: string | null;
  username: string | null;
  name: string | null;
  fromRole: string | null;
  toRole: string | null;
  actorId: string;
  remark: string | null;
}) {
  await prisma.$executeRaw`
    INSERT INTO dbo.jr_role_log (
      jr_role_log_action,
      jr_role_log_emp_no,
      jr_role_log_username,
      jr_role_log_name,
      jr_role_log_from_role,
      jr_role_log_to_role,
      jr_role_log_by,
      jr_role_log_dt,
      jr_role_log_remark
    )
    VALUES (
      ${input.action},
      ${input.empNo},
      ${input.username},
      ${input.name},
      ${input.fromRole},
      ${input.toRole},
      ${input.actorId},
      SYSDATETIME(),
      ${input.remark}
    )
  `;
}

async function insertRoleLogById(input: {
  roleId: number;
  action: string;
  actorId: string;
  remark: string | null;
}) {
  const rows = await prisma.$queryRaw<Array<{
    jr_role_emp_no: string;
    jr_role_username: string | null;
    jr_role_name: string | null;
    jr_role_role: string;
  }>>`
    SELECT TOP (1)
      jr_role_emp_no,
      jr_role_username,
      jr_role_name,
      jr_role_role
    FROM dbo.jr_role_user
    WHERE jr_role_id = ${input.roleId}
  `;
  const roleUser = rows[0];

  if (!roleUser) return;

  await insertRoleLog({
    action: input.action,
    empNo: roleUser.jr_role_emp_no,
    username: roleUser.jr_role_username,
    name: roleUser.jr_role_name,
    fromRole: input.action === "DISABLE" ? roleUser.jr_role_role : null,
    toRole: input.action === "ENABLE" ? roleUser.jr_role_role : null,
    actorId: input.actorId,
    remark: input.remark,
  });
}

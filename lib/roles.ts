import { prisma } from "@/lib/db";
import { withFreshDb } from "@/lib/db-fresh";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import {
  mapPlantCodeToConfiguredCompanyCode,
  mapPlantCodeToConfiguredTeamCode,
  normalizeTeamCodeFromConfig,
} from "@/lib/plant-codes";
import type { SessionUser } from "@/lib/session";

export const JR_ROLE_CODES = [
  "ADMIN",
  "DISPATCHER",
  "TECHNICIAN",
  "DASHBOARD_VIEWER",
  "C_ADMIN",
  "C_MTN_ADMIN",
  "C_UT_ADMIN",
  "C_ENG_ADMIN",
  "C_NE1",
  "C_HK1",
  "C_NK1",
  "C_NK2",
  "C_M_NE1",
  "C_M_HK1",
  "C_M_NK1",
  "C_M_NK2",
  "C_UT_NE1",
  "C_UT_HK1",
  "C_UT_NK1",
  "C_UT_NK2",
  "C_ENG_NE1",
  "C_ENG_HK1",
  "C_ENG_NK1",
  "C_ENG_NK2",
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

export type JrRole = string;
export type CenterUnitCode = "M" | "UT" | "ENG";

export type JrRoleAccess = {
  isAdmin: boolean;
  roleCodes: JrRole[];
};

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
  jr_role_log_by_username: string | null;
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
const DISPATCHER_ROLES: JrRole[] = [
  "DISPATCHER",
  "C_ADMIN",
];
const TECHNICIAN_ROLES: JrRole[] = [
  "TECHNICIAN",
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
  return (await getUserRoleAccess(user)).isAdmin;
}

export async function hasRoleUser(
  user: Pick<SessionUser, "id" | "username"> | null | undefined,
  roles: JrRole[],
) {
  if (!user) return false;
  const access = await getUserRoleAccess(user);
  if (access.isAdmin) return true;
  const expandedRoles = expandRoleGroups(roles);

  return access.roleCodes.some((role) => expandedRoles.includes(role));
}

export async function getActiveRoleCodesForUser(
  user: Pick<SessionUser, "id" | "username"> | null | undefined,
) {
  return (await getUserRoleAccess(user)).roleCodes;
}

export async function getUserRoleAccess(
  user: Pick<SessionUser, "id" | "username"> | null | undefined,
): Promise<JrRoleAccess> {
  if (!user) return { isAdmin: false, roleCodes: [] };
  if (isConfiguredAdmin(user)) {
    return { isAdmin: true, roleCodes: [] };
  }

  const roleCodes = await withFreshDb(async (db) => {
    const { exactValues, upperValues } = await getRoleIdentityValues(user, db);
    const safeExactValues = exactValues.length > 0 ? exactValues : ["__NO_ID__"];
    const safeUpperValues = upperValues.length > 0 ? upperValues : ["__NO_ID__"];

    const rows = await db.$queryRaw<Array<{ jr_role_role: JrRole }>>`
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

    return Array.from(new Set(rows.map((row) => normalizeRole(row.jr_role_role))));
  });

  return {
    isAdmin: roleCodes.some((role) => ADMIN_ROLES.includes(role)),
    roleCodes,
  };
}

export function hasDispatcherRoleCode(roles: readonly string[]) {
  return roles.some((role) => {
    const normalizedRole = normalizeRole(role);

    return DISPATCHER_ROLES.includes(normalizedRole) || normalizedRole.startsWith("C_");
  });
}

export function hasCenterDashboardRoleCode(roles: readonly string[]) {
  return roles.some((role) => {
    const normalizedRole = normalizeRole(role);

    return (
      normalizedRole === "C_UT_ADMIN" ||
      normalizedRole === "C_ENG_ADMIN" ||
      normalizedRole === "DASHBOARD_VIEWER"
    );
  });
}

export function hasTechnicianRoleCode(roles: readonly string[]) {
  return roles.some((role) => {
    const normalizedRole = normalizeRole(role);

    return TECHNICIAN_ROLES.includes(normalizedRole) || /^(MTN|UT|ENG)_/.test(normalizedRole);
  });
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
    };
  }

  const { exactValues } = await withFreshDb((db) => getRoleIdentityValues(user, db));

  return {
    userId: user.id,
    username: user.username,
    identities: exactValues,
    roles: await getActiveRoleCodesForUser(user),
    configuredAdmin: isConfiguredAdmin(user),
  };
}

export function getCenterTeamCodeFromRoles(
  roles: readonly string[],
  plantCode?: string | null,
) {
  const plantTeamCode = mapPlantCodeToTeamCode(plantCode);

  if (roles.includes("C_ADMIN") || roles.some((role) => /^C_(?:MTN|UT|ENG)_ADMIN$/.test(normalizeRole(role)))) {
    return plantTeamCode;
  }

  const normalizedRoles = roles.map((role) => normalizeRole(role));
  const centerTeamCodes = normalizedRoles
    .filter((role) => /^C_(?:(?:M|UT|ENG)_)?[A-Z0-9]+$/.test(role))
    .map((role) => normalizeTeamCode(role.split("_").at(-1) ?? ""));
  const roleTeamCode = plantTeamCode
    ? centerTeamCodes.find((teamCode) => teamCode === plantTeamCode) || centerTeamCodes[0] || ""
    : centerTeamCodes[0] || "";

  if (plantTeamCode && roleTeamCode && plantTeamCode !== roleTeamCode) {
    return "";
  }

  return roleTeamCode || plantTeamCode;
}

export function getCenterUnitCodeFromRoles(roles: readonly string[]): CenterUnitCode | null {
  const normalizedRoles = roles.map((role) => normalizeRole(role));

  if (normalizedRoles.some((role) => /^C_ENG_/.test(role))) return "ENG";
  if (normalizedRoles.some((role) => /^C_UT_/.test(role))) return "UT";
  if (normalizedRoles.some((role) => /^C_M_/.test(role) || role === "C_MTN_ADMIN" || /^C_[A-Z0-9]+$/.test(role))) return "M";

  return null;
}

export function hasGlobalCenterUnitRole(roles: readonly string[], unit: CenterUnitCode) {
  const globalRole = unit === "M" ? "C_MTN_ADMIN" : `C_${unit}_ADMIN`;

  return roles.some((role) => normalizeRole(role) === globalRole);
}

export function getCenterPlantCodeFromRoles(
  roles: readonly string[],
  plantCode?: string | null,
) {
  const normalizedPlantCode = plantCode?.trim().toUpperCase() ?? "";
  const hasCenterRole = roles.some((roleCode) =>
    normalizeRole(roleCode).startsWith("C_"),
  );
  const centerTeamCode = getCenterTeamCodeFromRoles(roles, normalizedPlantCode);
  const plantTeamCode = mapPlantCodeToTeamCode(normalizedPlantCode);

  if (!hasCenterRole || !normalizedPlantCode || !centerTeamCode || centerTeamCode !== plantTeamCode) {
    return null;
  }

  return normalizedPlantCode;
}

export function mapPlantCodeToTeamCode(plantCode?: string | null) {
  return mapPlantCodeToConfiguredTeamCode(plantCode);
}

export function normalizeTeamCode(teamCode?: string | null) {
  return normalizeTeamCodeFromConfig(teamCode);
}

export { isKnownTeamCode } from "@/lib/plant-codes";

export function mapPlantCodeToCompanyCode(plantCode?: string | null) {
  return mapPlantCodeToConfiguredCompanyCode(plantCode);
}

export async function getRoleUsers() {
  await ensureJrRoleTable();

  return await prisma.$queryRaw<JrRoleUserRow[]>`
    SELECT
      CONVERT(varchar(30), role_user.jr_role_id) AS jr_role_id,
      role_user.jr_role_emp_no,
      COALESCE(
        NULLIF(LTRIM(RTRIM(role_user.jr_role_username)), ''),
        employee.emp_user_id
      ) AS jr_role_username,
      COALESCE(
        NULLIF(LTRIM(RTRIM(role_user.jr_role_name)), ''),
        NULLIF(LTRIM(RTRIM(CONCAT(
          COALESCE(employee.emp_th_firstname, employee.emp_en_firstname, ''),
          ' ',
          COALESCE(employee.emp_th_lastname, employee.emp_en_lastname, '')
        ))), ''),
        NULLIF(LTRIM(RTRIM(role_user.jr_role_username)), ''),
        role_user.jr_role_emp_no
      ) AS jr_role_name,
      COALESCE(
        NULLIF(LTRIM(RTRIM(role_user.jr_role_email)), ''),
        employee.emp_email_bus
      ) AS jr_role_email,
      role_user.jr_role_role,
      role_user.jr_role_status,
      role_user.jr_role_cr_by,
      CONVERT(varchar(16), role_user.jr_role_cr_dt, 120) AS jr_role_cr_dt,
      role_user.jr_role_disabled_by,
      CONVERT(varchar(16), role_user.jr_role_disabled_dt, 120) AS jr_role_disabled_dt
    FROM dbo.jr_role_user role_user
    LEFT JOIN dbo.emp_mstr employee
      ON employee.emp_person_num = role_user.jr_role_emp_no
    ORDER BY
      CASE role_user.jr_role_status WHEN 'ACTIVE' THEN 1 ELSE 2 END,
      role_user.jr_role_role ASC,
      role_user.jr_role_emp_no ASC
  `;
}

export async function getRoleLogs(page = 1, pageSize = 10): Promise<JrRoleLogPage> {
  await ensureJrRoleTable();

  const safePageSize = Math.min(Math.max(pageSize, 1), 50);
  const safePage = Math.max(page, 1);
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
      actor.emp_user_id AS jr_role_log_by_username,
      CONVERT(varchar(16), jr_role_log_dt, 120) AS jr_role_log_dt,
      jr_role_log_remark
    FROM dbo.jr_role_log role_log
    OUTER APPLY (
      SELECT TOP (1) employee.emp_user_id
      FROM dbo.emp_mstr employee
      WHERE employee.emp_person_num = role_log.jr_role_log_by
        OR employee.emp_scg_emp_id = role_log.jr_role_log_by
        OR employee.emp_user_id = role_log.jr_role_log_by
        OR employee.emp_email_bus = role_log.jr_role_log_by
    ) actor
    ORDER BY role_log.jr_role_log_dt DESC, role_log.jr_role_log_id DESC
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

export async function updateRoleUser(input: {
  roleId: string;
  role: JrRole;
  actorId: string;
}) {
  await ensureJrRoleTable();

  const roleId = Number(input.roleId);
  const nextRole = normalizeRole(input.role);

  if (!Number.isInteger(roleId) || roleId <= 0) {
    throw new Error("Role user ไม่ถูกต้อง");
  }

  await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<Array<{
      jr_role_emp_no: string;
      jr_role_username: string | null;
      jr_role_name: string | null;
      jr_role_email: string | null;
      jr_role_role: JrRole;
      jr_role_status: string;
    }>>`
      SELECT TOP (1)
        jr_role_emp_no,
        jr_role_username,
        jr_role_name,
        jr_role_email,
        jr_role_role,
        jr_role_status
      FROM dbo.jr_role_user WITH (UPDLOCK, HOLDLOCK)
      WHERE jr_role_id = ${roleId}
    `;
    const current = rows[0];

    if (!current) {
      throw new Error("ไม่พบ Role ที่ต้องการแก้ไข");
    }

    if (current.jr_role_role === nextRole) {
      throw new Error("กรุณาเลือก Role ใหม่ก่อนบันทึก");
    }

    const duplicateRows = await tx.$queryRaw<Array<{ jr_role_id: bigint }>>`
      SELECT TOP (1) jr_role_id
      FROM dbo.jr_role_user WITH (UPDLOCK, HOLDLOCK)
      WHERE jr_role_emp_no = ${current.jr_role_emp_no}
        AND jr_role_role = ${nextRole}
        AND jr_role_id <> ${roleId}
    `;

    if (duplicateRows.length > 0) {
      throw new Error("พนักงานคนนี้มี Role ที่เลือกอยู่แล้ว กรุณา Enable รายการเดิมแทน");
    }

    if (
      current.jr_role_status === "ACTIVE" &&
      ADMIN_ROLES.includes(current.jr_role_role) &&
      !ADMIN_ROLES.includes(nextRole)
    ) {
      const remainingAdminRows = await tx.$queryRaw<Array<{ total: number }>>`
        SELECT COUNT(1) AS total
        FROM dbo.jr_role_user WITH (UPDLOCK, HOLDLOCK)
        WHERE jr_role_status = ${"ACTIVE"}
          AND jr_role_role IN (${Prisma.join(ADMIN_ROLES)})
          AND jr_role_id <> ${roleId}
      `;

      if (Number(remainingAdminRows[0]?.total ?? 0) === 0) {
        throw new Error("ไม่สามารถเปลี่ยน Role ของ Admin คนสุดท้ายได้");
      }
    }

    const employee = await findEmployee(current.jr_role_emp_no, tx);
    const username = employee?.emp_user_id || current.jr_role_username;
    const name = employee?.emp_name || current.jr_role_name;
    const email = employee?.emp_email_bus || current.jr_role_email;

    await tx.$executeRaw`
      UPDATE dbo.jr_role_user
      SET jr_role_username = ${username},
          jr_role_name = ${name},
          jr_role_email = ${email},
          jr_role_role = ${nextRole},
          jr_role_upd_by = ${input.actorId},
          jr_role_upd_dt = SYSDATETIME()
      WHERE jr_role_id = ${roleId}
    `;

    await tx.$executeRaw`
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
        ${"EDIT"},
        ${current.jr_role_emp_no},
        ${username},
        ${name},
        ${current.jr_role_role},
        ${nextRole},
        ${input.actorId},
        SYSDATETIME(),
        ${"Change role user"}
      )
    `;
  });
}

export async function deactivateRoleUser(roleId: string, actorId: string) {
  await ensureJrRoleTable();

  const id = Number(roleId);

  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("Invalid role id");
  }

  await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<Array<{
      jr_role_emp_no: string;
      jr_role_username: string | null;
      jr_role_name: string | null;
      jr_role_role: JrRole;
      jr_role_status: string;
    }>>`
      SELECT TOP (1)
        jr_role_emp_no,
        jr_role_username,
        jr_role_name,
        jr_role_role,
        jr_role_status
      FROM dbo.jr_role_user WITH (UPDLOCK, HOLDLOCK)
      WHERE jr_role_id = ${id}
    `;
    const roleUser = rows[0];

    if (!roleUser) {
      throw new Error("ไม่พบ Role ที่ต้องการปิด");
    }

    if (roleUser.jr_role_status !== "ACTIVE") return;

    if (ADMIN_ROLES.includes(roleUser.jr_role_role)) {
      const remainingAdminRows = await tx.$queryRaw<Array<{ total: number }>>`
        SELECT COUNT(1) AS total
        FROM dbo.jr_role_user WITH (UPDLOCK, HOLDLOCK)
        WHERE jr_role_status = ${"ACTIVE"}
          AND jr_role_role IN (${Prisma.join(ADMIN_ROLES)})
          AND jr_role_id <> ${id}
      `;

      if (Number(remainingAdminRows[0]?.total ?? 0) === 0) {
        throw new Error("ไม่สามารถปิด Role ของ Admin คนสุดท้ายได้");
      }
    }

    await tx.$executeRaw`
      UPDATE dbo.jr_role_user
      SET jr_role_status = ${"INACTIVE"},
          jr_role_disabled_by = ${actorId},
          jr_role_disabled_dt = SYSDATETIME(),
          jr_role_upd_by = ${actorId},
          jr_role_upd_dt = SYSDATETIME()
      WHERE jr_role_id = ${id}
    `;

    await tx.$executeRaw`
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
        ${"DISABLE"},
        ${roleUser.jr_role_emp_no},
        ${roleUser.jr_role_username},
        ${roleUser.jr_role_name},
        ${roleUser.jr_role_role},
        ${null},
        ${actorId},
        SYSDATETIME(),
        ${"Disable role user"}
      )
    `;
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
  const roleAliases: Record<string, JrRole> = {
    C_NKIE: "C_NE1",
    C_HK: "C_HK1",
    MTN_NKIE: "MTN_NE1",
    MTN_HK: "MTN_HK1",
    UT_NKIE: "UT_NE1",
    UT_HK: "UT_HK1",
    ENG_NKIE: "ENG_NE1",
    ENG_HK: "ENG_HK1",
  };

  if (roleAliases[role]) {
    return roleAliases[role];
  }

  return role;
}

export function getRoleAliasValues(value: string) {
  const normalizedRole = normalizeRole(value);
  const aliases: Partial<Record<JrRole, string[]>> = {
    C_NE1: ["C_NKIE"],
    C_HK1: ["C_HK"],
    MTN_NE1: ["MTN_NKIE"],
    MTN_HK1: ["MTN_HK"],
    UT_NE1: ["UT_NKIE"],
    UT_HK1: ["UT_HK"],
    ENG_NE1: ["ENG_NKIE"],
    ENG_HK1: ["ENG_HK"],
  };

  return Array.from(new Set([normalizedRole, ...(aliases[normalizedRole] ?? [])]));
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

async function getRoleIdentityValues(
  user: Pick<SessionUser, "id" | "username">,
  db: PrismaClient = prisma,
) {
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
  const rows = await db.$queryRaw<RoleIdentityRow[]>`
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

async function findEmployee(
  value: string,
  db: PrismaClient | Prisma.TransactionClient = prisma,
) {
  const rows = await db.$queryRaw<Array<{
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

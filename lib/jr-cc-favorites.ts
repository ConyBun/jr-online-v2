import { prisma } from "@/lib/db";
import { getAuditUserId } from "@/lib/audit-user";
import type { SessionUser } from "@/lib/session";

export type JrCcSuggestion = {
  id: string;
  username: string | null;
  name: string;
  department: string | null;
  costCenter: string | null;
  email: string | null;
  isFavorite: boolean;
};

type EmployeeRow = {
  emp_person_num: string | null;
  emp_scg_emp_id: string | null;
  emp_user_id: string | null;
  emp_th_firstname: string | null;
  emp_th_lastname: string | null;
  emp_en_firstname: string | null;
  emp_en_lastname: string | null;
  emp_th_dept: string | null;
  emp_en_dept: string | null;
  emp_th_div: string | null;
  emp_en_div: string | null;
  emp_th_sec: string | null;
  emp_en_sec: string | null;
  emp_cc_code: string | null;
  emp_email_bus: string | null;
};

type PreferenceRow = {
  jr_cc_fav_emp_no: string;
  jr_cc_fav_username: string | null;
  jr_cc_fav_name: string;
  jr_cc_fav_department: string | null;
  jr_cc_fav_cost_center: string | null;
  jr_cc_fav_email: string | null;
  jr_cc_fav_is_favorite: boolean | number;
};

const MAX_FAVORITES = 20;
const MAX_RECENTS = 5;

export async function getJrCcSuggestions(user: SessionUser) {
  const ownerId = await getAuditUserId(user);
  await ensureJrCcFavoritesTable();

  const [favoriteRows, recentRows] = await Promise.all([
    prisma.$queryRaw<PreferenceRow[]>`
      SELECT TOP (${MAX_FAVORITES})
        jr_cc_fav_emp_no,
        jr_cc_fav_username,
        jr_cc_fav_name,
        jr_cc_fav_department,
        jr_cc_fav_cost_center,
        jr_cc_fav_email,
        jr_cc_fav_is_favorite
      FROM dbo.jr_cc_favorite
      WHERE jr_cc_fav_owner = ${ownerId}
        AND jr_cc_fav_is_favorite = 1
      ORDER BY jr_cc_fav_upd_dt DESC, jr_cc_fav_name ASC
    `,
    prisma.$queryRaw<PreferenceRow[]>`
      SELECT TOP (${MAX_RECENTS})
        jr_cc_fav_emp_no,
        jr_cc_fav_username,
        jr_cc_fav_name,
        jr_cc_fav_department,
        jr_cc_fav_cost_center,
        jr_cc_fav_email,
        jr_cc_fav_is_favorite
      FROM dbo.jr_cc_favorite
      WHERE jr_cc_fav_owner = ${ownerId}
      ORDER BY jr_cc_fav_last_used_dt DESC, jr_cc_fav_upd_dt DESC
    `,
  ]);

  return {
    favorites: favoriteRows.map(mapPreferenceRow),
    recents: recentRows.map(mapPreferenceRow),
  };
}

export async function saveJrCcPreference({
  user,
  employeeId,
  username,
  favorite,
}: {
  user: SessionUser;
  employeeId: string;
  username?: string | null;
  favorite?: boolean;
}) {
  const ownerId = await getAuditUserId(user);
  const employee = await resolveEmployee(employeeId, username);

  if (!employee) {
    throw new JrCcFavoriteError("ไม่พบพนักงานที่เลือก", "EMPLOYEE_NOT_FOUND");
  }

  await ensureJrCcFavoritesTable();

  if (favorite) {
    const countRows = await prisma.$queryRaw<Array<{ total: number }>>`
      SELECT COUNT(1) AS total
      FROM dbo.jr_cc_favorite
      WHERE jr_cc_fav_owner = ${ownerId}
        AND jr_cc_fav_is_favorite = 1
        AND jr_cc_fav_emp_no <> ${getEmployeeId(employee)}
    `;

    if (Number(countRows[0]?.total ?? 0) >= MAX_FAVORITES) {
      throw new JrCcFavoriteError(
        `บันทึกรายการโปรดได้สูงสุด ${MAX_FAVORITES} คน`,
        "FAVORITE_LIMIT",
      );
    }
  }

  const employeeIdValue = getEmployeeId(employee);
  const employeeName = getEmployeeName(employee);
  const department = getEmployeeDepartment(employee);
  const updateFavorite = favorite === undefined ? 0 : 1;
  const favoriteValue = favorite ? 1 : 0;

  await prisma.$executeRaw`
    UPDATE dbo.jr_cc_favorite
    SET jr_cc_fav_username = ${employee.emp_user_id || null},
        jr_cc_fav_name = ${employeeName},
        jr_cc_fav_department = ${department || null},
        jr_cc_fav_cost_center = ${employee.emp_cc_code || null},
        jr_cc_fav_email = ${employee.emp_email_bus || null},
        jr_cc_fav_is_favorite = CASE
          WHEN ${updateFavorite} = 1 THEN ${favoriteValue}
          ELSE jr_cc_fav_is_favorite
        END,
        jr_cc_fav_last_used_dt = SYSDATETIME(),
        jr_cc_fav_upd_dt = SYSDATETIME()
    WHERE jr_cc_fav_owner = ${ownerId}
      AND jr_cc_fav_emp_no = ${employeeIdValue};

    IF @@ROWCOUNT = 0
    BEGIN
      INSERT INTO dbo.jr_cc_favorite (
        jr_cc_fav_owner,
        jr_cc_fav_emp_no,
        jr_cc_fav_username,
        jr_cc_fav_name,
        jr_cc_fav_department,
        jr_cc_fav_cost_center,
        jr_cc_fav_email,
        jr_cc_fav_is_favorite,
        jr_cc_fav_last_used_dt,
        jr_cc_fav_cr_dt,
        jr_cc_fav_upd_dt
      )
      VALUES (
        ${ownerId},
        ${employeeIdValue},
        ${employee.emp_user_id || null},
        ${employeeName},
        ${department || null},
        ${employee.emp_cc_code || null},
        ${employee.emp_email_bus || null},
        ${favoriteValue},
        SYSDATETIME(),
        SYSDATETIME(),
        SYSDATETIME()
      );
    END
  `;

  return await getJrCcSuggestions(user);
}

export class JrCcFavoriteError extends Error {
  constructor(
    message: string,
    public readonly code: "EMPLOYEE_NOT_FOUND" | "FAVORITE_LIMIT",
  ) {
    super(message);
    this.name = "JrCcFavoriteError";
  }
}

async function ensureJrCcFavoritesTable() {
  await prisma.$executeRaw`
    IF OBJECT_ID(N'dbo.jr_cc_favorite', N'U') IS NULL
    BEGIN
      CREATE TABLE dbo.jr_cc_favorite (
        jr_cc_fav_id bigint IDENTITY(1,1) NOT NULL PRIMARY KEY,
        jr_cc_fav_owner nvarchar(100) NOT NULL,
        jr_cc_fav_emp_no nvarchar(100) NOT NULL,
        jr_cc_fav_username nvarchar(100) NULL,
        jr_cc_fav_name nvarchar(255) NOT NULL,
        jr_cc_fav_department nvarchar(255) NULL,
        jr_cc_fav_cost_center nvarchar(100) NULL,
        jr_cc_fav_email nvarchar(255) NULL,
        jr_cc_fav_is_favorite bit NOT NULL CONSTRAINT DF_jr_cc_fav_favorite DEFAULT (0),
        jr_cc_fav_last_used_dt datetime2 NOT NULL CONSTRAINT DF_jr_cc_fav_last_used DEFAULT (SYSDATETIME()),
        jr_cc_fav_cr_dt datetime2 NOT NULL CONSTRAINT DF_jr_cc_fav_cr_dt DEFAULT (SYSDATETIME()),
        jr_cc_fav_upd_dt datetime2 NOT NULL CONSTRAINT DF_jr_cc_fav_upd_dt DEFAULT (SYSDATETIME()),
        CONSTRAINT UQ_jr_cc_fav_owner_emp UNIQUE (jr_cc_fav_owner, jr_cc_fav_emp_no)
      );

      CREATE INDEX IX_jr_cc_fav_owner_recent
        ON dbo.jr_cc_favorite (jr_cc_fav_owner, jr_cc_fav_last_used_dt DESC);
    END
  `;
}

async function resolveEmployee(employeeId: string, username?: string | null) {
  const id = employeeId.trim();
  const normalizedId = id.replace(/-/g, "");
  const userId = username?.trim() || "";

  if (!id && !userId) return null;

  const rows = await prisma.$queryRaw<EmployeeRow[]>`
    SELECT TOP (1)
      emp_person_num,
      emp_scg_emp_id,
      emp_user_id,
      emp_th_firstname,
      emp_th_lastname,
      emp_en_firstname,
      emp_en_lastname,
      emp_th_dept,
      emp_en_dept,
      emp_th_div,
      emp_en_div,
      emp_th_sec,
      emp_en_sec,
      emp_cc_code,
      emp_email_bus
    FROM dbo.emp_mstr
    WHERE emp_person_num = ${id}
      OR emp_scg_emp_id = ${id}
      OR REPLACE(emp_person_num, '-', '') = ${normalizedId}
      OR REPLACE(emp_scg_emp_id, '-', '') = ${normalizedId}
      OR emp_user_id = ${userId}
    ORDER BY
      CASE WHEN emp_scg_emp_id = ${id} THEN 0 ELSE 1 END,
      CASE WHEN emp_person_num = ${id} THEN 0 ELSE 1 END,
      emp_person_num ASC
  `;

  return rows[0] ?? null;
}

function mapPreferenceRow(row: PreferenceRow): JrCcSuggestion {
  return {
    id: row.jr_cc_fav_emp_no,
    username: row.jr_cc_fav_username,
    name: row.jr_cc_fav_name,
    department: row.jr_cc_fav_department,
    costCenter: row.jr_cc_fav_cost_center,
    email: row.jr_cc_fav_email,
    isFavorite: Boolean(row.jr_cc_fav_is_favorite),
  };
}

function getEmployeeId(employee: EmployeeRow) {
  return employee.emp_scg_emp_id || employee.emp_person_num || employee.emp_user_id || "";
}

function getEmployeeName(employee: EmployeeRow) {
  const thaiName = `${employee.emp_th_firstname ?? ""} ${employee.emp_th_lastname ?? ""}`.trim();
  const englishName = `${employee.emp_en_firstname ?? ""} ${employee.emp_en_lastname ?? ""}`.trim();
  return thaiName || englishName || employee.emp_user_id || getEmployeeId(employee);
}

function getEmployeeDepartment(employee: EmployeeRow) {
  return (
    employee.emp_en_div ||
    employee.emp_th_div ||
    employee.emp_en_dept ||
    employee.emp_th_dept ||
    employee.emp_en_sec ||
    employee.emp_th_sec ||
    ""
  );
}

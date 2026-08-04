import { cookies } from "next/headers";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { getJrCcSuggestions } from "@/lib/jr-cc-favorites";
import {
  getCenterTeamCodeFromRoles,
  getRoleAliasValues,
  getUserRoleAccess,
  hasDispatcherRoleCode,
  isKnownTeamCode,
  normalizeTeamCode,
  normalizeRole,
} from "@/lib/roles";
import { verifySessionToken } from "@/lib/session";
import { buildThaiInitialLikePattern, getThaiFuzzyScore } from "@/lib/thai-fuzzy-search";

export const runtime = "nodejs";

type TechnicianRow = {
  jr_role_id: string;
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

export async function GET(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const user = await verifySessionToken(token);
  const { isAdmin, roleCodes } = await getUserRoleAccess(user);
  const canDispatch = isAdmin || hasDispatcherRoleCode(roleCodes);
  const canSeeAllTeams = isAdmin;
  const allowedTeamCode = getCenterTeamCodeFromRoles(roleCodes, user.plantCode);

  if (!canDispatch) {
    return Response.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const roleParam = searchParams.get("role") ?? "";
  const query = searchParams.get("q")?.trim() ?? "";
  const savedTab = getSavedTab(searchParams.get("saved"));
  const savedSuggestions = savedTab ? await getJrCcSuggestions(user) : null;
  const savedEmployees = savedTab === "favorite"
    ? savedSuggestions?.favorites ?? []
    : savedTab === "recent"
      ? savedSuggestions?.recents ?? []
      : [];
  const savedKeys = Array.from(
    new Set(
      savedEmployees
        .flatMap((employee) => [employee.id, employee.username])
        .map((value) => value?.trim())
        .filter((value): value is string => Boolean(value)),
    ),
  );
  const savedFilterValues = savedKeys.length > 0 ? savedKeys : ["__NO_SAVED_EMPLOYEE__"];
  const savedOrder = new Map(savedKeys.map((key, index) => [key.toUpperCase(), index]));
  const hasSavedFilter = savedTab ? 1 : 0;
  const fastMode = searchParams.get("fast") === "1";
  const page = getPositiveInt(searchParams.get("page"), 1);
  const pageSize = Math.min(getPositiveInt(searchParams.get("pageSize"), 10), 30);
  const fetchSize = fastMode ? pageSize + 1 : pageSize;
  const offset = (page - 1) * pageSize;
  const role = normalizeTechnicianRole(roleParam);
  const roleFamily = getTechnicianRoleFamily(role);
  const roleTeamCode = role ? getRoleTeamCode(role) : null;
  const roleMatchValue = canSeeAllTeams && roleFamily ? `${roleFamily}_%` : role;
  const useRolePrefixMatch = canSeeAllTeams && Boolean(roleFamily);
  const roleMatchValues = !useRolePrefixMatch && role
    ? Array.from(
        new Set([
          ...getRoleAliasValues(role),
          "TECHNICIAN",
          "ADMIN",
          "C_ADMIN",
          ...(roleTeamCode ? [`C_${roleTeamCode}`] : []),
        ]),
      )
    : ["__NO_ROLE__"];

  if (!role) {
    return Response.json({
      success: true,
      employees: [],
      pagination: {
        page,
        pageSize,
        total: 0,
        totalPages: 1,
      },
    });
  }

  if (!canSeeAllTeams && (!allowedTeamCode || getRoleTeamCode(role) !== allowedTeamCode)) {
    return Response.json(
      { success: false, error: "คุณไม่มีสิทธิ์ค้นหาช่างข้าม Team" },
      { status: 403 },
    );
  }

  const likeQuery = `%${query}%`;
  const whereQuery = query ? likeQuery : "%";

  const rows = await prisma.$queryRaw<TechnicianRow[]>`
    SELECT
      CONVERT(varchar(30), role_user.jr_role_id) AS jr_role_id,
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
      AND (
        (${useRolePrefixMatch ? 1 : 0} = 1 AND LTRIM(RTRIM(role_user.jr_role_role)) LIKE ${roleMatchValue})
        OR (${useRolePrefixMatch ? 1 : 0} = 0 AND LTRIM(RTRIM(role_user.jr_role_role)) IN (${Prisma.join(roleMatchValues)}))
      )
      AND (
        ${query ? 1 : 0} = 0
        OR role_user.jr_role_emp_no LIKE ${whereQuery}
        OR role_user.jr_role_username LIKE ${whereQuery}
        OR role_user.jr_role_name LIKE ${whereQuery}
        OR role_user.jr_role_email LIKE ${whereQuery}
        OR employee.emp_person_num LIKE ${whereQuery}
        OR employee.emp_scg_emp_id LIKE ${whereQuery}
        OR employee.emp_display_id LIKE ${whereQuery}
        OR employee.emp_user_id LIKE ${whereQuery}
        OR employee.emp_name LIKE ${whereQuery}
        OR employee.emp_dept LIKE ${whereQuery}
        OR employee.emp_cost_center LIKE ${whereQuery}
        OR employee.emp_email LIKE ${whereQuery}
      )
      AND (
        ${hasSavedFilter} = 0
        OR role_user.jr_role_emp_no IN (${Prisma.join(savedFilterValues)})
        OR role_user.jr_role_username IN (${Prisma.join(savedFilterValues)})
        OR employee.emp_person_num IN (${Prisma.join(savedFilterValues)})
        OR employee.emp_scg_emp_id IN (${Prisma.join(savedFilterValues)})
        OR employee.emp_user_id IN (${Prisma.join(savedFilterValues)})
      )
    ORDER BY
      COALESCE(employee.emp_display_id, role_user.jr_role_emp_no) ASC,
      COALESCE(employee.emp_name, role_user.jr_role_name) ASC
    OFFSET ${offset} ROWS FETCH NEXT ${fetchSize} ROWS ONLY
  `;

  const orderedRows = savedTab
    ? [...rows].sort(
        (left, right) => getSavedTechnicianOrder(left, savedOrder) - getSavedTechnicianOrder(right, savedOrder),
      )
    : rows;
  const rowsWithFuzzy = query && page === 1 && orderedRows.length < fetchSize
    ? mergeTechnicianRowsWithFuzzyMatches(
        query,
        orderedRows,
        await getFuzzyTechnicianRows({
          query,
          useRolePrefixMatch,
          roleMatchValue,
          roleMatchValues,
        }),
        fetchSize,
      )
    : orderedRows;
  const hasNextPage = fastMode && rowsWithFuzzy.length > pageSize;
  const visibleRows = hasNextPage ? rowsWithFuzzy.slice(0, pageSize) : rowsWithFuzzy;
  const countRows = fastMode ? null : await prisma.$queryRaw<Array<{ total: number }>>`
    SELECT COUNT(1) AS total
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
      AND (
        (${useRolePrefixMatch ? 1 : 0} = 1 AND LTRIM(RTRIM(role_user.jr_role_role)) LIKE ${roleMatchValue})
        OR (${useRolePrefixMatch ? 1 : 0} = 0 AND LTRIM(RTRIM(role_user.jr_role_role)) IN (${Prisma.join(roleMatchValues)}))
      )
      AND (
        ${query ? 1 : 0} = 0
        OR role_user.jr_role_emp_no LIKE ${whereQuery}
        OR role_user.jr_role_username LIKE ${whereQuery}
        OR role_user.jr_role_name LIKE ${whereQuery}
        OR role_user.jr_role_email LIKE ${whereQuery}
        OR employee.emp_person_num LIKE ${whereQuery}
        OR employee.emp_scg_emp_id LIKE ${whereQuery}
        OR employee.emp_display_id LIKE ${whereQuery}
        OR employee.emp_user_id LIKE ${whereQuery}
        OR employee.emp_name LIKE ${whereQuery}
        OR employee.emp_dept LIKE ${whereQuery}
        OR employee.emp_cost_center LIKE ${whereQuery}
        OR employee.emp_email LIKE ${whereQuery}
      )
      AND (
        ${hasSavedFilter} = 0
        OR role_user.jr_role_emp_no IN (${Prisma.join(savedFilterValues)})
        OR role_user.jr_role_username IN (${Prisma.join(savedFilterValues)})
        OR employee.emp_person_num IN (${Prisma.join(savedFilterValues)})
        OR employee.emp_scg_emp_id IN (${Prisma.join(savedFilterValues)})
        OR employee.emp_user_id IN (${Prisma.join(savedFilterValues)})
      )
  `;

  const total = countRows
    ? Number(countRows[0]?.total ?? 0)
    : offset + visibleRows.length + (hasNextPage ? 1 : 0);

  return Response.json({
    success: true,
    employees: visibleRows.map((row) => ({
      rowKey: row.jr_role_id,
      id: row.emp_display_id || row.jr_role_emp_no,
      username: row.emp_user_id || row.jr_role_username,
      name:
        row.emp_name ||
        row.jr_role_name ||
        row.emp_user_id ||
        row.jr_role_username ||
        row.jr_role_emp_no,
      department: row.emp_dept || row.jr_role_role,
      costCenter: row.emp_cost_center,
      email: row.emp_email || row.jr_role_email,
      roleCode: normalizeRole(row.jr_role_role),
      teamCode: getRoleTeamCode(row.jr_role_role),
      plantCode: getRoleTeamCode(row.jr_role_role),
    })),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(
        1,
        fastMode ? page + (hasNextPage ? 1 : 0) : Math.ceil(total / pageSize),
      ),
    },
  });
}

function normalizeTechnicianRole(value: string): string | null {
  const normalizedValue = value.trim().toUpperCase();

  if (["MTN_ALL", "UT_ALL", "ENG_ALL"].includes(normalizedValue)) {
    return normalizedValue;
  }

  const aliasMatch = normalizedValue.match(/^(MTN|UT|ENG)_(.+)$/);
  if (aliasMatch) {
    const normalizedTeamCode = normalizeTeamCode(aliasMatch[2]);
    if (isKnownTeamCode(normalizedTeamCode)) {
      return `${aliasMatch[1]}_${normalizedTeamCode}`;
    }
  }

  const role = normalizeRole(normalizedValue);

  if (role.startsWith("MTN_") || role.startsWith("UT_") || role.startsWith("ENG_")) {
    return role;
  }

  return null;
}

async function getFuzzyTechnicianRows({
  query,
  useRolePrefixMatch,
  roleMatchValue,
  roleMatchValues,
}: {
  query: string;
  useRolePrefixMatch: boolean;
  roleMatchValue: string | null;
  roleMatchValues: string[];
}) {
  const initialLikePattern = buildThaiInitialLikePattern(query);
  if (!initialLikePattern) return [];

  const rows = await prisma.$queryRaw<TechnicianRow[]>`
    SELECT TOP (200)
      CONVERT(varchar(30), role_user.jr_role_id) AS jr_role_id,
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
      AND (
        (${useRolePrefixMatch ? 1 : 0} = 1 AND LTRIM(RTRIM(role_user.jr_role_role)) LIKE ${roleMatchValue})
        OR (${useRolePrefixMatch ? 1 : 0} = 0 AND LTRIM(RTRIM(role_user.jr_role_role)) IN (${Prisma.join(roleMatchValues)}))
      )
      AND (
        role_user.jr_role_name LIKE ${initialLikePattern}
        OR employee.emp_name LIKE ${initialLikePattern}
      )
    ORDER BY
      COALESCE(employee.emp_name, role_user.jr_role_name) ASC,
      COALESCE(employee.emp_display_id, role_user.jr_role_emp_no) ASC
  `;

  return rows
    .map((row) => ({
      row,
      score: getTechnicianFuzzyScore(query, row),
    }))
    .filter((item) => item.score >= 35)
    .sort((left, right) => right.score - left.score)
    .map((item) => item.row);
}

function mergeTechnicianRowsWithFuzzyMatches(
  query: string,
  exactRows: TechnicianRow[],
  fuzzyRows: TechnicianRow[],
  fetchSize: number,
) {
  const seenKeys = new Set(exactRows.map(getTechnicianUniqueKey));
  const rankedFuzzyRows = fuzzyRows
    .filter((row) => {
      const key = getTechnicianUniqueKey(row);
      if (seenKeys.has(key)) return false;
      seenKeys.add(key);
      return true;
    })
    .sort((left, right) => getTechnicianFuzzyScore(query, right) - getTechnicianFuzzyScore(query, left));

  return [...exactRows, ...rankedFuzzyRows].slice(0, fetchSize);
}

function getTechnicianFuzzyScore(query: string, row: TechnicianRow) {
  return getThaiFuzzyScore(query, [
    row.emp_name,
    row.jr_role_name,
    row.emp_user_id,
    row.jr_role_username,
    row.emp_display_id,
    row.emp_scg_emp_id,
    row.emp_person_num,
    row.jr_role_emp_no,
    row.emp_email,
    row.jr_role_email,
    row.emp_cost_center,
  ]);
}

function getTechnicianUniqueKey(row: TechnicianRow) {
  return [
    row.jr_role_id,
    row.emp_display_id,
    row.jr_role_emp_no,
    row.emp_user_id,
    row.jr_role_username,
  ].find((value) => value?.trim()) ?? "";
}

function getSavedTechnicianOrder(row: TechnicianRow, order: Map<string, number>) {
  const positions = [
    row.emp_display_id,
    row.emp_scg_emp_id,
    row.emp_person_num,
    row.emp_user_id,
    row.jr_role_emp_no,
    row.jr_role_username,
  ]
    .map((value) => order.get(value?.trim().toUpperCase() ?? ""))
    .filter((value): value is number => value !== undefined);
  return positions.length > 0 ? Math.min(...positions) : Number.MAX_SAFE_INTEGER;
}

function getTechnicianRoleFamily(role: string | null) {
  if (!role) return "";

  if (role.startsWith("MTN_")) return "MTN";
  if (role.startsWith("UT_")) return "UT";
  if (role.startsWith("ENG_")) return "ENG";

  return "";
}

function getRoleTeamCode(role: string) {
  const match = role.match(/^(?:MTN|UT|ENG|C)_([A-Z0-9]+)$/);
  return match ? normalizeTeamCode(match[1]) : null;
}

function getPositiveInt(value: string | null, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function getSavedTab(value: string | null): "recent" | "favorite" | null {
  return value === "recent" || value === "favorite" ? value : null;
}

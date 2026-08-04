import { cookies } from "next/headers";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { getJrCcSuggestions } from "@/lib/jr-cc-favorites";
import { verifySessionToken } from "@/lib/session";
import { buildThaiInitialLikePattern, getThaiFuzzyScore } from "@/lib/thai-fuzzy-search";

export const runtime = "nodejs";

type EmployeeRow = {
  emp_person_num: string;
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
  emp_manager_per_num: string | null;
  emp_manager_name: string | null;
  emp_manager_user_id: string | null;
  emp_manager_email: string | null;
};

export async function GET(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) {
    return Response.json({ employees: [] }, { status: 401 });
  }

  const user = await verifySessionToken(token);

  const { searchParams } = new URL(request.url);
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
  const query = searchParams.get("q")?.trim();
  const includeManagers = searchParams.get("includeManagers") === "1";
  const fastMode = searchParams.get("fast") === "1";
  const page = getPositiveInt(searchParams.get("page"), 1);
  const pageSize = Math.min(getPositiveInt(searchParams.get("pageSize"), query ? 20 : 5), 50);
  const fetchSize = fastMode ? pageSize + 1 : pageSize;
  const offset = (page - 1) * pageSize;
  const codeLikeQuery = `${query ?? ""}%`;
  const nameLikeQuery = `%${query ?? ""}%`;
  const canSearchNames = (query?.length ?? 0) >= 2;

  const rows = query
    ? includeManagers
      ? await prisma.$queryRaw<EmployeeRow[]>`
        WITH employee_matches AS (
          SELECT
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
            emp_email_bus,
            emp_manager_per_num,
            emp_manager_name,
            emp_manager_user_id,
            emp_manager_email,
            CAST(0 AS int) AS source_priority
          FROM dbo.emp_mstr
          WHERE
            emp_person_num LIKE ${codeLikeQuery}
            OR emp_scg_emp_id LIKE ${codeLikeQuery}
            OR emp_user_id LIKE ${codeLikeQuery}
            OR emp_cc_code LIKE ${codeLikeQuery}
            OR (
              ${canSearchNames ? 1 : 0} = 1
              AND (
                emp_th_firstname LIKE ${nameLikeQuery}
                OR emp_th_lastname LIKE ${nameLikeQuery}
                OR emp_en_firstname LIKE ${nameLikeQuery}
                OR emp_en_lastname LIKE ${nameLikeQuery}
              )
            )
        ),
        manager_matches AS (
          SELECT
            CONCAT('manager:', COALESCE(emp_manager_per_num, emp_manager_user_id, emp_manager_email, emp_manager_name)) AS emp_person_num,
            emp_manager_per_num AS emp_scg_emp_id,
            emp_manager_user_id AS emp_user_id,
            emp_manager_name AS emp_th_firstname,
            CAST(NULL AS nvarchar(255)) AS emp_th_lastname,
            emp_manager_name AS emp_en_firstname,
            CAST(NULL AS nvarchar(255)) AS emp_en_lastname,
            CAST(NULL AS nvarchar(255)) AS emp_th_dept,
            CAST(NULL AS nvarchar(255)) AS emp_en_dept,
            CAST(NULL AS nvarchar(255)) AS emp_th_div,
            CAST(NULL AS nvarchar(255)) AS emp_en_div,
            CAST(NULL AS nvarchar(255)) AS emp_th_sec,
            CAST(NULL AS nvarchar(255)) AS emp_en_sec,
            CAST(NULL AS nvarchar(255)) AS emp_cc_code,
            emp_manager_email AS emp_email_bus,
            CAST(NULL AS nvarchar(255)) AS emp_manager_per_num,
            CAST(NULL AS nvarchar(255)) AS emp_manager_name,
            CAST(NULL AS nvarchar(255)) AS emp_manager_user_id,
            CAST(NULL AS nvarchar(255)) AS emp_manager_email,
            CAST(1 AS int) AS source_priority
          FROM dbo.emp_mstr
          WHERE
            (emp_manager_per_num IS NOT NULL OR emp_manager_user_id IS NOT NULL OR emp_manager_name IS NOT NULL)
            AND (
              emp_manager_per_num LIKE ${codeLikeQuery}
              OR emp_manager_user_id LIKE ${codeLikeQuery}
              OR emp_manager_email LIKE ${codeLikeQuery}
              OR (${canSearchNames ? 1 : 0} = 1 AND emp_manager_name LIKE ${nameLikeQuery})
            )
          GROUP BY
            emp_manager_per_num,
            emp_manager_user_id,
            emp_manager_name,
            emp_manager_email
        )
        SELECT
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
          emp_email_bus,
          emp_manager_per_num,
          emp_manager_name,
          emp_manager_user_id,
          emp_manager_email
        FROM (
          SELECT * FROM employee_matches
          UNION ALL
          SELECT * FROM manager_matches
          WHERE NOT EXISTS (
            SELECT 1
            FROM employee_matches e
            WHERE e.emp_scg_emp_id = manager_matches.emp_scg_emp_id
              OR e.emp_user_id = manager_matches.emp_user_id
          )
        ) matched
        ORDER BY
          source_priority ASC,
          CASE
            WHEN emp_scg_emp_id LIKE ${codeLikeQuery}
              OR emp_person_num LIKE ${codeLikeQuery}
              OR emp_user_id LIKE ${codeLikeQuery}
              OR emp_cc_code LIKE ${codeLikeQuery}
            THEN 0
            ELSE 1
          END ASC,
          CASE
            WHEN LEFT(LTRIM(COALESCE(emp_scg_emp_id, emp_user_id, '')), 1) LIKE '[0-9]' THEN 0
            ELSE 1
          END ASC,
          COALESCE(emp_th_firstname, emp_en_firstname, emp_user_id, emp_scg_emp_id, '') ASC,
          COALESCE(emp_th_lastname, emp_en_lastname, '') ASC,
          COALESCE(emp_scg_emp_id, emp_user_id, emp_person_num) ASC,
          emp_person_num ASC
        OFFSET ${offset} ROWS FETCH NEXT ${fetchSize} ROWS ONLY
      `
      : await prisma.$queryRaw<EmployeeRow[]>`
        SELECT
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
          emp_email_bus,
          emp_manager_per_num,
          emp_manager_name,
          emp_manager_user_id,
          emp_manager_email
        FROM dbo.emp_mstr
        WHERE
          emp_person_num LIKE ${codeLikeQuery}
          OR emp_scg_emp_id LIKE ${codeLikeQuery}
          OR emp_user_id LIKE ${codeLikeQuery}
          OR emp_cc_code LIKE ${codeLikeQuery}
          OR (
            ${canSearchNames ? 1 : 0} = 1
            AND (
              emp_th_firstname LIKE ${nameLikeQuery}
              OR emp_th_lastname LIKE ${nameLikeQuery}
              OR emp_en_firstname LIKE ${nameLikeQuery}
              OR emp_en_lastname LIKE ${nameLikeQuery}
            )
          )
        ORDER BY
          CASE
            WHEN emp_scg_emp_id LIKE ${codeLikeQuery}
              OR emp_person_num LIKE ${codeLikeQuery}
              OR emp_user_id LIKE ${codeLikeQuery}
              OR emp_cc_code LIKE ${codeLikeQuery}
            THEN 0
            ELSE 1
          END ASC,
          CASE
            WHEN LEFT(LTRIM(COALESCE(emp_scg_emp_id, emp_user_id, '')), 1) LIKE '[0-9]' THEN 0
            ELSE 1
          END ASC,
          COALESCE(emp_th_firstname, emp_en_firstname, emp_user_id, emp_scg_emp_id, '') ASC,
          COALESCE(emp_th_lastname, emp_en_lastname, '') ASC,
          COALESCE(emp_scg_emp_id, emp_user_id, emp_person_num) ASC,
          emp_person_num ASC
        OFFSET ${offset} ROWS FETCH NEXT ${fetchSize} ROWS ONLY
      `
    : await prisma.$queryRaw<EmployeeRow[]>`
        SELECT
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
          emp_email_bus,
          emp_manager_per_num,
          emp_manager_name,
          emp_manager_user_id,
          emp_manager_email
        FROM dbo.emp_mstr
        WHERE ${hasSavedFilter} = 0
          OR emp_person_num IN (${Prisma.join(savedFilterValues)})
          OR emp_scg_emp_id IN (${Prisma.join(savedFilterValues)})
          OR emp_user_id IN (${Prisma.join(savedFilterValues)})
        ORDER BY
          CASE
            WHEN LEFT(LTRIM(COALESCE(emp_scg_emp_id, emp_user_id, '')), 1) LIKE '[0-9]' THEN 0
            ELSE 1
          END ASC,
          COALESCE(emp_th_firstname, emp_en_firstname, emp_user_id, emp_scg_emp_id, '') ASC,
          COALESCE(emp_th_lastname, emp_en_lastname, '') ASC,
          COALESCE(emp_scg_emp_id, emp_user_id, emp_person_num) ASC,
          emp_person_num ASC
        OFFSET ${offset} ROWS FETCH NEXT ${fetchSize} ROWS ONLY
      `;

  const orderedRows = savedTab
    ? [...rows].sort(
        (left, right) => getSavedEmployeeOrder(left, savedOrder) - getSavedEmployeeOrder(right, savedOrder),
      )
    : rows;
  const rowsWithFuzzy = query && canSearchNames && page === 1 && orderedRows.length < fetchSize
    ? mergeEmployeeRowsWithFuzzyMatches(
        query,
        orderedRows,
        await getFuzzyEmployeeRows(query, includeManagers),
        fetchSize,
      )
    : orderedRows;
  const hasNextPage = fastMode && rowsWithFuzzy.length > pageSize;
  const employees = hasNextPage ? rowsWithFuzzy.slice(0, pageSize) : rowsWithFuzzy;
  const exactTotal = fastMode
    ? null
    : await getEmployeeTotal(
        query,
        codeLikeQuery,
        nameLikeQuery,
        includeManagers,
        canSearchNames,
        hasSavedFilter,
        savedFilterValues,
      );
  const total = exactTotal ?? offset + employees.length + (hasNextPage ? 1 : 0);

  return Response.json({
    employees: employees.map((employee) => {
      const thaiName = `${employee.emp_th_firstname ?? ""} ${employee.emp_th_lastname ?? ""}`.trim();
      const englishName = `${employee.emp_en_firstname ?? ""} ${employee.emp_en_lastname ?? ""}`.trim();

      return {
        rowKey: employee.emp_person_num,
        id: employee.emp_scg_emp_id || employee.emp_user_id || "",
        username: employee.emp_user_id,
        name: thaiName || englishName || employee.emp_user_id || employee.emp_scg_emp_id,
        department:
          employee.emp_en_div ||
          employee.emp_th_div ||
          employee.emp_en_dept ||
          employee.emp_th_dept ||
          employee.emp_en_sec ||
          employee.emp_th_sec,
        costCenter: employee.emp_cc_code,
        email: employee.emp_email_bus,
        manager: employee.emp_manager_per_num || employee.emp_manager_user_id || employee.emp_manager_name
          ? {
              id: employee.emp_manager_per_num || employee.emp_manager_user_id || "",
              username: employee.emp_manager_user_id,
              name: employee.emp_manager_name || employee.emp_manager_user_id || "",
              department: null,
              costCenter: null,
              email: employee.emp_manager_email,
            }
          : null,
      };
    }),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, fastMode ? page + (hasNextPage ? 1 : 0) : Math.ceil(total / pageSize)),
    },
  });
}

async function getFuzzyEmployeeRows(query: string, includeManagers: boolean) {
  const initialLikePattern = buildThaiInitialLikePattern(query);
  if (!initialLikePattern) return [];

  const managerNamePattern = `%${query.trim().slice(0, 1)}%`;

  const rows = await prisma.$queryRaw<EmployeeRow[]>`
    SELECT TOP (300)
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
      emp_email_bus,
      emp_manager_per_num,
      emp_manager_name,
      emp_manager_user_id,
      emp_manager_email
    FROM dbo.emp_mstr
    WHERE
      emp_th_firstname LIKE ${initialLikePattern}
      OR emp_th_lastname LIKE ${initialLikePattern}
      OR emp_en_firstname LIKE ${initialLikePattern}
      OR emp_en_lastname LIKE ${initialLikePattern}
      OR (
        ${includeManagers ? 1 : 0} = 1
        AND emp_manager_name LIKE ${managerNamePattern}
      )
    ORDER BY
      CASE
        WHEN emp_th_firstname LIKE ${initialLikePattern}
          OR emp_en_firstname LIKE ${initialLikePattern}
        THEN 0
        ELSE 1
      END ASC,
      COALESCE(emp_th_firstname, emp_en_firstname, emp_user_id, emp_scg_emp_id, '') ASC,
      COALESCE(emp_th_lastname, emp_en_lastname, '') ASC,
      COALESCE(emp_scg_emp_id, emp_user_id, emp_person_num) ASC
  `;

  return rows
    .map((row) => ({
      row,
      score: getEmployeeFuzzyScore(query, row),
    }))
    .filter((item) => item.score >= 35)
    .sort((left, right) => right.score - left.score)
    .map((item) => item.row);
}

function mergeEmployeeRowsWithFuzzyMatches(
  query: string,
  exactRows: EmployeeRow[],
  fuzzyRows: EmployeeRow[],
  fetchSize: number,
) {
  const seenKeys = new Set(exactRows.map(getEmployeeUniqueKey));
  const rankedFuzzyRows = fuzzyRows
    .filter((row) => {
      const key = getEmployeeUniqueKey(row);
      if (seenKeys.has(key)) return false;
      seenKeys.add(key);
      return true;
    })
    .sort((left, right) => getEmployeeFuzzyScore(query, right) - getEmployeeFuzzyScore(query, left));

  return [...exactRows, ...rankedFuzzyRows].slice(0, fetchSize);
}

function getEmployeeFuzzyScore(query: string, row: EmployeeRow) {
  const thaiName = `${row.emp_th_firstname ?? ""} ${row.emp_th_lastname ?? ""}`.trim();
  const englishName = `${row.emp_en_firstname ?? ""} ${row.emp_en_lastname ?? ""}`.trim();

  return getThaiFuzzyScore(query, [
    thaiName,
    englishName,
    row.emp_th_firstname,
    row.emp_th_lastname,
    row.emp_en_firstname,
    row.emp_en_lastname,
    row.emp_user_id,
    row.emp_scg_emp_id,
    row.emp_person_num,
    row.emp_email_bus,
    row.emp_cc_code,
    row.emp_manager_name,
    row.emp_manager_user_id,
  ]);
}

function getEmployeeUniqueKey(row: EmployeeRow) {
  return [
    row.emp_person_num,
    row.emp_scg_emp_id,
    row.emp_user_id,
    row.emp_email_bus,
  ].find((value) => value?.trim()) ?? "";
}

function getSavedEmployeeOrder(row: EmployeeRow, order: Map<string, number>) {
  const positions = [row.emp_scg_emp_id, row.emp_person_num, row.emp_user_id]
    .map((value) => order.get(value?.trim().toUpperCase() ?? ""))
    .filter((value): value is number => value !== undefined);
  return positions.length > 0 ? Math.min(...positions) : Number.MAX_SAFE_INTEGER;
}

async function getEmployeeTotal(
  query: string | undefined,
  codeLikeQuery: string,
  nameLikeQuery: string,
  includeManagers: boolean,
  canSearchNames: boolean,
  hasSavedFilter: number,
  savedFilterValues: string[],
) {
  const countRows = query
    ? includeManagers
      ? await prisma.$queryRaw<Array<{ total: number }>>`
        WITH employee_matches AS (
          SELECT
            emp_person_num,
            emp_scg_emp_id,
            emp_user_id
          FROM dbo.emp_mstr
          WHERE
            emp_person_num LIKE ${codeLikeQuery}
            OR emp_scg_emp_id LIKE ${codeLikeQuery}
            OR emp_user_id LIKE ${codeLikeQuery}
            OR emp_cc_code LIKE ${codeLikeQuery}
            OR (
              ${canSearchNames ? 1 : 0} = 1
              AND (
                emp_th_firstname LIKE ${nameLikeQuery}
                OR emp_th_lastname LIKE ${nameLikeQuery}
                OR emp_en_firstname LIKE ${nameLikeQuery}
                OR emp_en_lastname LIKE ${nameLikeQuery}
              )
            )
        ),
        manager_matches AS (
          SELECT
            CONCAT('manager:', COALESCE(emp_manager_per_num, emp_manager_user_id, emp_manager_email, emp_manager_name)) AS emp_person_num,
            emp_manager_per_num AS emp_scg_emp_id,
            emp_manager_user_id AS emp_user_id
          FROM dbo.emp_mstr
          WHERE
            (emp_manager_per_num IS NOT NULL OR emp_manager_user_id IS NOT NULL OR emp_manager_name IS NOT NULL)
            AND (
              emp_manager_per_num LIKE ${codeLikeQuery}
              OR emp_manager_user_id LIKE ${codeLikeQuery}
              OR emp_manager_email LIKE ${codeLikeQuery}
              OR (${canSearchNames ? 1 : 0} = 1 AND emp_manager_name LIKE ${nameLikeQuery})
            )
          GROUP BY
            emp_manager_per_num,
            emp_manager_user_id,
            emp_manager_name,
            emp_manager_email
        )
        SELECT COUNT(1) AS total
        FROM (
          SELECT emp_person_num FROM employee_matches
          UNION ALL
          SELECT emp_person_num
          FROM manager_matches
          WHERE NOT EXISTS (
            SELECT 1
            FROM employee_matches e
            WHERE e.emp_scg_emp_id = manager_matches.emp_scg_emp_id
              OR e.emp_user_id = manager_matches.emp_user_id
          )
        ) matched
      `
      : await prisma.$queryRaw<Array<{ total: number }>>`
        SELECT COUNT(1) AS total
        FROM dbo.emp_mstr
        WHERE
          emp_person_num LIKE ${codeLikeQuery}
          OR emp_scg_emp_id LIKE ${codeLikeQuery}
          OR emp_user_id LIKE ${codeLikeQuery}
          OR emp_cc_code LIKE ${codeLikeQuery}
          OR (
            ${canSearchNames ? 1 : 0} = 1
            AND (
              emp_th_firstname LIKE ${nameLikeQuery}
              OR emp_th_lastname LIKE ${nameLikeQuery}
              OR emp_en_firstname LIKE ${nameLikeQuery}
              OR emp_en_lastname LIKE ${nameLikeQuery}
            )
          )
      `
    : await prisma.$queryRaw<Array<{ total: number }>>`
        SELECT COUNT(1) AS total
        FROM dbo.emp_mstr
        WHERE ${hasSavedFilter} = 0
          OR emp_person_num IN (${Prisma.join(savedFilterValues)})
          OR emp_scg_emp_id IN (${Prisma.join(savedFilterValues)})
          OR emp_user_id IN (${Prisma.join(savedFilterValues)})
      `;

  return Number(countRows[0]?.total ?? 0);
}

function getSavedTab(value: string | null): "recent" | "favorite" | null {
  return value === "recent" || value === "favorite" ? value : null;
}

function getPositiveInt(value: string | null, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

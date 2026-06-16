import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { hasRoleUser, normalizeRole, type JrRole } from "@/lib/roles";
import { verifySessionToken } from "@/lib/session";

export const runtime = "nodejs";

type TechnicianRow = {
  jr_role_id: string;
  jr_role_emp_no: string;
  jr_role_username: string | null;
  jr_role_name: string | null;
  jr_role_email: string | null;
  jr_role_role: string;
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
  const canDispatch = await hasRoleUser(user, ["DISPATCHER"]);

  if (!canDispatch) {
    return Response.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const roleParam = searchParams.get("role") ?? "";
  const query = searchParams.get("q")?.trim() ?? "";
  const page = getPositiveInt(searchParams.get("page"), 1);
  const pageSize = Math.min(getPositiveInt(searchParams.get("pageSize"), 10), 30);
  const offset = (page - 1) * pageSize;
  const role = normalizeTechnicianRole(roleParam);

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
    WHERE role_user.jr_role_status = ${"ACTIVE"}
      AND role_user.jr_role_role = ${role}
      AND (
        ${query ? 1 : 0} = 0
        OR role_user.jr_role_emp_no LIKE ${whereQuery}
        OR role_user.jr_role_username LIKE ${whereQuery}
        OR role_user.jr_role_name LIKE ${whereQuery}
        OR role_user.jr_role_email LIKE ${whereQuery}
        OR employee.emp_display_id LIKE ${whereQuery}
        OR employee.emp_user_id LIKE ${whereQuery}
        OR employee.emp_name LIKE ${whereQuery}
        OR employee.emp_dept LIKE ${whereQuery}
        OR employee.emp_cost_center LIKE ${whereQuery}
        OR employee.emp_email LIKE ${whereQuery}
      )
    ORDER BY
      COALESCE(employee.emp_display_id, role_user.jr_role_emp_no) ASC,
      COALESCE(employee.emp_name, role_user.jr_role_name) ASC
    OFFSET ${offset} ROWS FETCH NEXT ${pageSize} ROWS ONLY
  `;

  const countRows = await prisma.$queryRaw<Array<{ total: number }>>`
    SELECT COUNT(1) AS total
    FROM dbo.jr_role_user role_user
    OUTER APPLY (
      SELECT TOP (1)
        COALESCE(emp.emp_scg_emp_id, emp.emp_person_num, emp.emp_user_id) AS emp_display_id,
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
    WHERE role_user.jr_role_status = ${"ACTIVE"}
      AND role_user.jr_role_role = ${role}
      AND (
        ${query ? 1 : 0} = 0
        OR role_user.jr_role_emp_no LIKE ${whereQuery}
        OR role_user.jr_role_username LIKE ${whereQuery}
        OR role_user.jr_role_name LIKE ${whereQuery}
        OR role_user.jr_role_email LIKE ${whereQuery}
        OR employee.emp_display_id LIKE ${whereQuery}
        OR employee.emp_user_id LIKE ${whereQuery}
        OR employee.emp_name LIKE ${whereQuery}
        OR employee.emp_dept LIKE ${whereQuery}
        OR employee.emp_cost_center LIKE ${whereQuery}
        OR employee.emp_email LIKE ${whereQuery}
      )
  `;

  const total = Number(countRows[0]?.total ?? 0);

  return Response.json({
    success: true,
    employees: rows.map((row) => ({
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
    })),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  });
}

function normalizeTechnicianRole(value: string): JrRole | null {
  const role = normalizeRole(value);

  if (role.startsWith("MTN_") || role.startsWith("UT_") || role.startsWith("ENG_")) {
    return role;
  }

  return null;
}

function getPositiveInt(value: string | null, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

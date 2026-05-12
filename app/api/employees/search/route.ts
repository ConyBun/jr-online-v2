import { PrismaClient } from "@/generated/prisma/client";
import { PrismaMssql } from "@prisma/adapter-mssql";
import { cookies } from "next/headers";
import { verifySessionToken } from "@/lib/session";

export const runtime = "nodejs";

const adapter = new PrismaMssql({
  server: process.env.DB_SERVER!,
  port: Number(process.env.DB_PORT),
  database: process.env.DB_NAME!,
  user: process.env.DB_USER!,
  password: process.env.DB_PASSWORD!,
  options: {
    encrypt: true,
    trustServerCertificate: true,
  },
});

const prisma = new PrismaClient({ adapter });

export async function GET(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) {
    return Response.json({ employees: [] }, { status: 401 });
  }

  await verifySessionToken(token);

  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim();

  const employees = await prisma.emp_mstr.findMany({
    where: query
      ? {
          OR: [
            { emp_person_num: { contains: query } },
            { emp_user_id: { contains: query } },
            { emp_th_firstname: { contains: query } },
            { emp_th_lastname: { contains: query } },
            { emp_en_firstname: { contains: query } },
            { emp_en_lastname: { contains: query } },
            { emp_cc_code: { contains: query } },
          ],
        }
      : undefined,
    select: {
      emp_person_num: true,
      emp_user_id: true,
      emp_th_firstname: true,
      emp_th_lastname: true,
      emp_en_firstname: true,
      emp_en_lastname: true,
      emp_th_dept: true,
      emp_en_dept: true,
      emp_cc_code: true,
      emp_email_bus: true,
      emp_manager_per_num: true,
      emp_manager_name: true,
      emp_manager_user_id: true,
      emp_manager_email: true,
    },
    orderBy: {
      emp_person_num: "asc",
    },
    take: query ? 20 : 5,
  });

  return Response.json({
    employees: employees.map((employee) => {
      const thaiName = `${employee.emp_th_firstname ?? ""} ${employee.emp_th_lastname ?? ""}`.trim();
      const englishName = `${employee.emp_en_firstname ?? ""} ${employee.emp_en_lastname ?? ""}`.trim();

      return {
        id: employee.emp_person_num,
        username: employee.emp_user_id,
        name: thaiName || englishName || employee.emp_user_id || employee.emp_person_num,
        department: employee.emp_th_dept || employee.emp_en_dept,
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
  });
}

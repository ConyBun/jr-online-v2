import { cookies } from "next/headers";
import { unstable_noStore as noStore } from "next/cache";
import { redirect } from "next/navigation";
import AppSidebar from "@/components/app-sidebar";
import JrBreakdownForm from "@/components/jr-breakdown-form";
import ViewModeSegmentedControl from "@/components/view-mode-segmented-control";
import { prisma } from "@/lib/db";
import { getTodayJrNoPreview } from "@/lib/jr-number";
import { verifySessionToken } from "@/lib/session";
import { normalizeViewMode, VIEW_MODE_COOKIE } from "@/lib/view-mode";

export const dynamic = "force-dynamic";

export default async function JrBreakdownPage() {
  noStore();
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;
  const viewMode = normalizeViewMode(cookieStore.get(VIEW_MODE_COOKIE)?.value);

  if (!token) redirect("/login");

  const user = await verifySessionToken(token);
  const currentJrNo = getTodayJrNoPreview(user.plantCode);
  const currentEmployee = await prisma.emp_mstr.findFirst({
    where: {
      OR: [
        { emp_person_num: user.id },
        { emp_scg_emp_id: user.id },
        { emp_user_id: user.id },
        ...(user.username ? [{ emp_user_id: user.username }] : []),
        ...(user.email ? [{ emp_email_bus: user.email }] : []),
      ],
    },
    select: {
      emp_en_div: true,
      emp_th_div: true,
      emp_en_dept: true,
      emp_th_dept: true,
      emp_en_sec: true,
      emp_th_sec: true,
      emp_cc_code: true,
    },
  });
  const requesterDepartment = currentEmployee
    ? getEmployeeDepartment(currentEmployee)
    : user.department;
  const initialInspector = await getInspectorEmployee();

  return (
    <main className="jr-breakdown-page flex min-h-screen bg-[#0f1115] text-[#111827]">
      <AppSidebar active="breakdown" />
      <div className="jr-breakdown-content flex-1 bg-[#f4f4f5] px-4 py-5 sm:px-8 sm:py-6">
        <header className="mb-5 rounded-xl bg-[#181b22] p-5 text-white shadow-xl">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-2xl font-bold sm:text-3xl">JR Breakdown</h1>
              <p className="mt-2 max-w-3xl text-sm font-medium text-slate-200">
                แจ้ง Breakdown ด้วยเสียงหรือพิมพ์เอง ตรวจข้อความ แล้วส่งเมลให้ผู้ตรวจสอบ
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <ViewModeSegmentedControl initialMode={viewMode} />
              <div className="rounded-lg bg-white/10 px-4 py-3 text-right">
                <div className="text-xs font-semibold text-slate-300">Requester</div>
                <div className="mt-1 text-sm font-bold">{user.name || user.username}</div>
              </div>
            </div>
          </div>
        </header>
        <JrBreakdownForm
          jrNo={currentJrNo}
          initialRequester={{
            id: user.id,
            username: user.username,
            name: user.name || user.username,
            department: requesterDepartment,
            costCenter: currentEmployee?.emp_cc_code || user.costCenter,
            email: user.email,
          }}
          initialInspector={initialInspector}
        />
      </div>
    </main>
  );
}

async function getInspectorEmployee() {
  const inspectorId = "0650-000764";
  const inspectorName = "จักรกฤษ แสงเพลิง";
  const employee = await prisma.emp_mstr.findFirst({
    where: {
      OR: [
        { emp_scg_emp_id: inspectorId },
        { emp_person_num: inspectorId },
        { emp_user_id: inspectorId },
      ],
    },
    select: {
      emp_person_num: true,
      emp_scg_emp_id: true,
      emp_user_id: true,
      emp_th_firstname: true,
      emp_th_lastname: true,
      emp_en_firstname: true,
      emp_en_lastname: true,
      emp_en_div: true,
      emp_th_div: true,
      emp_en_dept: true,
      emp_th_dept: true,
      emp_en_sec: true,
      emp_th_sec: true,
      emp_cc_code: true,
      emp_email_bus: true,
    },
  });

  if (!employee) {
    return {
      id: inspectorId,
      username: null,
      name: inspectorName,
      department: null,
      costCenter: null,
      email: null,
    };
  }

  const thaiName = `${employee.emp_th_firstname ?? ""} ${employee.emp_th_lastname ?? ""}`.trim();
  const englishName = `${employee.emp_en_firstname ?? ""} ${employee.emp_en_lastname ?? ""}`.trim();

  return {
    id: employee.emp_scg_emp_id || employee.emp_person_num || employee.emp_user_id || inspectorId,
    username: employee.emp_user_id,
    name: thaiName || englishName || employee.emp_user_id || inspectorName,
    department: getEmployeeDepartment(employee),
    costCenter: employee.emp_cc_code,
    email: employee.emp_email_bus,
  };
}

function getEmployeeDepartment(employee: {
  emp_en_div?: string | null;
  emp_th_div?: string | null;
  emp_en_dept?: string | null;
  emp_th_dept?: string | null;
  emp_en_sec?: string | null;
  emp_th_sec?: string | null;
}) {
  return (
    employee.emp_en_div ||
    employee.emp_th_div ||
    employee.emp_en_dept ||
    employee.emp_th_dept ||
    employee.emp_en_sec ||
    employee.emp_th_sec ||
    null
  );
}

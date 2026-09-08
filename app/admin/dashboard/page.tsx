import Link from "next/link";
import { cookies } from "next/headers";
import { unstable_noStore as noStore } from "next/cache";
import { redirect } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock3,
  ClipboardList,
  FileClock,
  LayoutDashboard,
  ListChecks,
  Users,
} from "lucide-react";
import AppSidebar from "@/components/app-sidebar";
import DashboardStatusDrilldown, {
  type DashboardDrilldownItem,
} from "@/components/dashboard-status-drilldown";
import RouteMonthPicker from "@/components/route-month-picker";
import UserIdentityBlock from "@/components/user-identity-block";
import { withAppBasePath } from "@/lib/app-paths";
import { prisma } from "@/lib/db";
import { getUserRoleAccess, hasCenterDashboardRoleCode } from "@/lib/roles";
import { verifySessionToken } from "@/lib/session";

type AdminDashboardPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

type StatusCountRow = {
  status: string;
  statusName: string;
  statusColor: string | null;
  total: unknown;
};

type OverdueRow = {
  jr_req_id: string;
  jr_req_no: string;
  jr_req_status: string | null;
  jr_status_name: string | null;
  jr_req_need_dt: string | null;
  jr_req_emp_name: string | null;
  jr_req_dept: string | null;
  jr_req_work_type: string | null;
  jr_req_mc_code: string | null;
  overdue_days: unknown;
};

type ApprovalBottleneckRow = {
  approverNo: string | null;
  approverName: string | null;
  pendingCount: unknown;
  oldestDate: string | null;
};

type WorkloadRow = {
  unit: string | null;
  teamCode: string | null;
  openCount: unknown;
  acceptedCount: unknown;
};

type RecentRow = {
  jr_req_id: string;
  jr_req_no: string;
  jr_req_status: string | null;
  jr_status_name: string | null;
  jr_req_emp_name: string | null;
  jr_req_work_type: string | null;
  jr_req_upd_dt: string | null;
};

type DrilldownRow = {
  jr_req_id: string;
  jr_req_no: string;
  jr_req_status: string;
  jr_status_name: string;
  jr_req_emp_name: string | null;
  jr_req_work_type: string | null;
  jr_req_mc_code: string | null;
  jr_req_cr_dt: string | null;
  current_approver: string | null;
  assigned_to: string | null;
};

type MonthlyTrendRow = {
  monthKey: string;
  total: unknown;
  waitApprove: unknown;
  waitAssign: unknown;
  waitAccept: unknown;
  closed: unknown;
};

const openStatuses = new Set([
  "WAIT_APPROVE",
  "WAIT_ASSIGN",
  "APPROVED",
  "WAIT_ACCEPT",
  "ASSIGNED",
  "ACCEPTED",
  "IN_PROGRESS",
  "TEC_REJECT",
  "REVISE",
]);

const DASHBOARD_UNITS = [
  { value: "M", label: "MTN" },
  { value: "ENG", label: "ENG" },
  { value: "UT", label: "UT" },
] as const;

export default async function AdminDashboardPage({
  searchParams,
}: AdminDashboardPageProps) {
  noStore();
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) redirect("/login");

  const user = await verifySessionToken(token);
  const access = await getUserRoleAccess(user);

  if (!access.isAdmin && !hasCenterDashboardRoleCode(access.roleCodes)) redirect("/main");

  const params = (await searchParams) ?? {};
  const viewMode = getValue(params.view) === "year" ? "year" : "month";
  const month = normalizeMonth(getValue(params.month));
  const year = normalizeYear(getValue(params.year) || month.slice(0, 4));
  const requestedUnit = getValue(params.unit);
  const targetUnit = DASHBOARD_UNITS.some((unit) => unit.value === requestedUnit)
    ? requestedUnit
    : "";
  const dateRange = viewMode === "year" ? getYearRange(year) : getMonthRange(month);
  const today = getBangkokDateKey();
  const [
    statusRows,
    overdueRows,
    approvalRows,
    workloadRows,
    recentRows,
    drilldownRows,
    monthlyTrendRows,
  ] = await Promise.all([
    getStatusCounts(dateRange, targetUnit),
    getOverdueRows(today, targetUnit),
    getApprovalBottlenecks(targetUnit),
    getAssignmentWorkload(dateRange, targetUnit),
    getRecentRows(dateRange, targetUnit),
    getDrilldownRows(dateRange, targetUnit),
    viewMode === "year" ? getMonthlyTrendRows(year, targetUnit) : Promise.resolve([]),
  ]);
  const statusCounts = statusRows.map((row) => ({
    ...row,
    total: toNumber(row.total),
  }));
  const drilldownItems: DashboardDrilldownItem[] = drilldownRows.map((row) => ({
    id: row.jr_req_id,
    jrNo: row.jr_req_no,
    status: row.jr_req_status,
    statusName: row.jr_status_name,
    openedBy: row.jr_req_emp_name || "-",
    responsible: getResponsibleLabel(row),
    createdAt: row.jr_req_cr_dt || "-",
    workType: row.jr_req_work_type || "-",
    machineCode: row.jr_req_mc_code || "-",
  }));
  const totalJr = statusCounts.reduce((sum, row) => sum + row.total, 0);
  const openCount = statusCounts
    .filter((row) => openStatuses.has(row.status))
    .reduce((sum, row) => sum + row.total, 0);
  const closedCount = getStatusTotal(statusCounts, ["CLOSED"]);
  const waitApproveCount = getStatusTotal(statusCounts, ["WAIT_APPROVE"]);
  const waitAssignCount = getStatusTotal(statusCounts, ["WAIT_ASSIGN", "APPROVED", "TEC_REJECT"]);
  const waitAcceptCount = getStatusTotal(statusCounts, ["WAIT_ACCEPT", "ASSIGNED"]);
  const statusChartItems = getStatusChartItems(statusCounts);

  return (
    <main className="flex min-h-screen bg-[#0f1115] text-[#111827]">
      <AppSidebar active="dashboard" />

      <section className="min-w-0 flex-1 bg-[#f4f4f5] px-4 py-5 sm:px-6 lg:p-8">
        <header className="mb-6 flex flex-col gap-5 rounded-xl border border-slate-800 bg-[#181b22] p-5 shadow-xl lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-red-300">
              Center Admin
            </p>
            <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold text-white">
              <LayoutDashboard size={25} className="text-red-200" />
              JR Dashboard
            </h1>
            <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-300">
              ภาพรวม JR สำหรับ Admin และ C_ADMIN: ใช้ดูงานค้าง อนุมัติ มอบหมาย และภาระงานของทีม
            </p>
          </div>

          <div className="flex w-full flex-col gap-3 lg:w-auto lg:flex-row lg:items-center">
            <DashboardPeriodControls
              viewMode={viewMode}
              month={month}
              year={year}
              targetUnit={targetUnit}
            />
            <UserIdentityBlock
              name={user.name as string}
              username={user.username as string}
              department={user.department}
              plantCode={user.plantCode}
              role="admin"
            />
          </div>
        </header>

        <section className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
          <MetricCard
            label="รออนุมัติ"
            value={waitApproveCount}
            icon={<Clock3 size={19} />}
            tone="warning"
          />
          <MetricCard
            label="รอมอบหมาย"
            value={waitAssignCount}
            icon={<Users size={19} />}
            tone="info"
          />
          <MetricCard
            label="รอช่างรับงาน"
            value={waitAcceptCount}
            icon={<FileClock size={19} />}
            tone="warning"
          />
          <MetricCard
            label="งานที่ยังเปิดอยู่"
            value={openCount}
            icon={<ListChecks size={19} />}
          />
          <MetricCard
            label={viewMode === "year" ? "JR ปีนี้" : "JR เดือนนี้"}
            value={totalJr}
            icon={<ClipboardList size={19} />}
            tone="dark"
          />
          <MetricCard
            label="ปิดงานแล้ว"
            value={closedCount}
            icon={<CheckCircle2 size={19} />}
            tone="success"
          />
        </section>

        <div className="mb-6">
          <DashboardStatusDrilldown
            items={statusChartItems}
            drilldownItems={drilldownItems}
          />
        </div>

        {viewMode === "year" ? (
          <div className="mb-6">
            <YearTrendPanel rows={monthlyTrendRows} year={year} />
          </div>
        ) : null}

        <section className="mb-6 grid gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(360px,0.85fr)]">
          <Panel
            title="Status Summary"
            description={`สรุปสถานะ JR ในเดือน ${formatMonth(month)}`}
            icon={<BarChart3 size={20} />}
          >
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {statusCounts.length > 0 ? (
                statusCounts.map((row) => (
                  <StatusCard
                    key={row.status}
                    status={row.status}
                    label={row.statusName}
                    total={row.total}
                    color={row.statusColor}
                  />
                ))
              ) : (
                <EmptyMessage text="ยังไม่มี JR ในเดือนที่เลือก" />
              )}
            </div>
          </Panel>

          <Panel
            title="Overdue Watch"
            description="รายการที่เลยวันที่ต้องการและยังไม่ปิดงาน"
            icon={<AlertTriangle size={20} />}
          >
            <div className="space-y-2">
              {overdueRows.length > 0 ? (
                overdueRows.map((row) => (
                  <OverdueItem key={row.jr_req_id} row={row} />
                ))
              ) : (
                <EmptyMessage text="ไม่มีงาน overdue ที่ต้องตามตอนนี้" />
              )}
            </div>
          </Panel>
        </section>

        <section className="grid gap-6 xl:grid-cols-3">
          <Panel
            title="Approval Bottleneck"
            description="ผู้อนุมัติที่มีงานรอดำเนินการ"
            icon={<FileClock size={20} />}
          >
            <div className="space-y-2">
              {approvalRows.length > 0 ? (
                approvalRows.map((row) => (
                  <CompactRankItem
                    key={`${row.approverNo ?? "unknown"}-${row.oldestDate ?? ""}`}
                    title={row.approverName || row.approverNo || "-"}
                    meta={`เก่าสุด: ${row.oldestDate || "-"}`}
                    value={toNumber(row.pendingCount)}
                    valueLabel="JR"
                  />
                ))
              ) : (
                <EmptyMessage text="ไม่มีรายการรออนุมัติ" />
              )}
            </div>
          </Panel>

          <Panel
            title="Assignment Workload"
            description={`งานมอบหมายในเดือน ${formatMonth(month)}`}
            icon={<Users size={20} />}
          >
            <div className="space-y-2">
              {workloadRows.length > 0 ? (
                workloadRows.map((row) => (
                  <CompactRankItem
                    key={`${row.unit ?? "-"}-${row.teamCode ?? "-"}`}
                    title={`${row.unit || "-"} ${row.teamCode || ""}`.trim()}
                    meta={`รับแล้ว ${toNumber(row.acceptedCount)} รายการ`}
                    value={toNumber(row.openCount)}
                    valueLabel="open"
                  />
                ))
              ) : (
                <EmptyMessage text="ยังไม่มีข้อมูลมอบหมายในเดือนนี้" />
              )}
            </div>
          </Panel>

          <Panel
            title="Recent Updates"
            description="JR ที่มีการอัปเดตล่าสุด"
            icon={<Clock3 size={20} />}
          >
            <div className="space-y-2">
              {recentRows.length > 0 ? (
                recentRows.map((row) => (
                  <RecentItem key={row.jr_req_id} row={row} />
                ))
              ) : (
                <EmptyMessage text="ยังไม่มีรายการอัปเดตในเดือนนี้" />
              )}
            </div>
          </Panel>
        </section>

        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Link
            href="/approval-jr"
            className="flex h-10 items-center justify-center rounded-md border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 hover:border-[#7f1d1d]/50 hover:text-[#7f1d1d]"
          >
            เปิดคิวอนุมัติ
          </Link>
          <Link
            href="/assigned-jr"
            className="flex h-10 items-center justify-center rounded-md bg-[#7f1d1d] px-4 text-sm font-bold text-white hover:bg-[#991b1b]"
          >
            เปิดหน้ามอบหมายงาน
          </Link>
        </div>
      </section>
    </main>
  );
}

function MetricCard({
  label,
  value,
  icon,
  tone = "default",
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
  tone?: "default" | "dark" | "success" | "warning" | "info";
}) {
  const toneClass = {
    default: "border-slate-200 bg-white text-[#111827]",
    dark: "border-[#181b22] bg-[#181b22] text-white",
    success: "border-green-200 bg-green-50 text-green-900",
    warning: "border-amber-200 bg-amber-50 text-amber-950",
    info: "border-blue-200 bg-blue-50 text-blue-950",
  }[tone];
  const iconClass = tone === "dark" ? "bg-white/10 text-red-200" : "bg-white text-[#7f1d1d]";

  return (
    <article className={`rounded-xl border px-4 py-3 shadow-sm ${toneClass}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className={tone === "dark" ? "text-xs font-semibold text-slate-300" : "text-xs font-semibold text-slate-500"}>
            {label}
          </div>
          <div className="mt-1 text-3xl font-bold tabular-nums">{value}</div>
        </div>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${iconClass}`}>
          {icon}
        </div>
      </div>
    </article>
  );
}

function Panel({
  title,
  description,
  icon,
  children,
}: {
  title: string;
  description: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-start gap-3 border-b border-slate-100 pb-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-[#7f1d1d]">
          {icon}
        </div>
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-[#111827]">{title}</h2>
          <p className="mt-0.5 text-sm text-slate-500">{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

function DashboardPeriodControls({
  viewMode,
  month,
  year,
  targetUnit,
}: {
  viewMode: "month" | "year";
  month: string;
  year: string;
  targetUnit: string;
}) {
  const previousYear = String(Number(year) - 1);
  const nextYear = String(Number(year) + 1);

  return (
    <div className="flex flex-col gap-2 rounded-lg bg-white/5 p-2">
      <div className="grid grid-cols-2 rounded-md bg-black/20 p-1">
        <Link
          href={getDashboardHref({ month, targetUnit })}
          className={[
            "flex h-8 items-center justify-center rounded px-3 text-xs font-bold",
            viewMode === "month"
              ? "bg-white text-[#111827]"
              : "text-slate-300 hover:bg-white/10 hover:text-white",
          ].join(" ")}
        >
          Month
        </Link>
        <Link
          href={getDashboardHref({ view: "year", year, targetUnit })}
          className={[
            "flex h-8 items-center justify-center rounded px-3 text-xs font-bold",
            viewMode === "year"
              ? "bg-white text-[#111827]"
              : "text-slate-300 hover:bg-white/10 hover:text-white",
          ].join(" ")}
        >
          Year
        </Link>
      </div>

      {viewMode === "year" ? (
        <div className="flex items-center gap-2">
          <Link
            href={getDashboardHref({ view: "year", year: previousYear, targetUnit })}
            className="flex h-9 min-w-9 items-center justify-center rounded-md bg-white text-sm font-bold text-[#111827] hover:bg-slate-100"
          >
            {"<"}
          </Link>
          <div className="flex h-9 min-w-28 items-center justify-center rounded-md border border-white/10 bg-[#111827] px-4 text-sm font-bold text-white">
            {year}
          </div>
          <Link
            href={getDashboardHref({ view: "year", year: nextYear, targetUnit })}
            className="flex h-9 min-w-9 items-center justify-center rounded-md bg-white text-sm font-bold text-[#111827] hover:bg-slate-100"
          >
            {">"}
          </Link>
        </div>
      ) : (
        <RouteMonthPicker
          basePath="/admin/dashboard"
          month={month}
          preserve={{ unit: targetUnit || undefined }}
        />
      )}
      <form action={withAppBasePath("/admin/dashboard")} method="get" className="flex items-end gap-2 rounded-lg bg-white/5 p-2">
        <input type="hidden" name="view" value={viewMode === "year" ? "year" : ""} />
        <input type="hidden" name="month" value={month} />
        <input type="hidden" name="year" value={year} />
        <label className="min-w-0 flex-1 text-[11px] font-bold text-slate-300">
          ทีมผู้รับผิดชอบ
          <select
            name="unit"
            defaultValue={targetUnit}
            className="mt-1 h-9 w-full min-w-44 rounded-md border border-white/10 bg-[#111827] px-2 text-sm font-semibold text-white outline-none focus:border-red-300 focus:ring-2 focus:ring-red-300/30"
          >
            <option value="">ภาพรวมทุกทีม</option>
            {DASHBOARD_UNITS.map((unit) => (
              <option key={unit.value} value={unit.value}>{unit.label}</option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="h-9 rounded-md bg-[#7f1d1d] px-3 text-xs font-bold text-white hover:bg-[#991b1b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
        >
          แสดง
        </button>
      </form>
    </div>
  );
}

function YearTrendPanel({ rows, year }: { rows: MonthlyTrendRow[]; year: string }) {
  const trendRows = buildYearTrendRows(rows, year);
  const maxTotal = Math.max(1, ...trendRows.map((row) => row.total));

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-5 flex flex-col gap-2 border-b border-slate-100 pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-lg font-bold text-[#111827]">Year Trend</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            จำนวน JR รายเดือนในปี {year} แยกสีตามสถานะที่ต้องติดตาม
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-[11px] font-bold">
          <span className="rounded-full bg-amber-100 px-2.5 py-1 text-amber-800">Approve</span>
          <span className="rounded-full bg-blue-100 px-2.5 py-1 text-blue-800">Assign</span>
          <span className="rounded-full bg-red-100 px-2.5 py-1 text-red-800">Accept</span>
          <span className="rounded-full bg-green-100 px-2.5 py-1 text-green-800">Closed</span>
        </div>
      </div>

      <div className="grid min-h-72 grid-cols-[44px_minmax(0,1fr)] gap-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 px-4 pb-4 pt-8">
        <YearChartScale maxTotal={maxTotal} />
        <div className="relative min-w-0">
          <YearChartGrid />
          <div className="relative flex items-end gap-3 overflow-x-auto pb-1">
            {trendRows.map((row) => (
              <div key={row.monthKey} className="flex min-w-[82px] flex-[0_0_88px] flex-col items-center justify-end gap-2 lg:flex-1">
                <div className="rounded-full bg-white px-2 py-0.5 text-xs font-bold tabular-nums text-[#111827] shadow-sm ring-1 ring-slate-200">
                  {row.total}
                </div>
                <div className="flex h-48 w-full items-end rounded-md bg-white px-2 py-2 shadow-sm">
                  <div
                    className="flex w-full flex-col justify-end overflow-hidden rounded-t-md bg-slate-200"
                    style={{ height: Math.max(10, Math.round((row.total / maxTotal) * 150)) }}
                  >
                    <StackSegment value={row.closed} total={row.total} className="bg-green-600" />
                    <StackSegment value={row.waitAccept} total={row.total} className="bg-red-500" />
                    <StackSegment value={row.waitAssign} total={row.total} className="bg-blue-600" />
                    <StackSegment value={row.waitApprove} total={row.total} className="bg-amber-500" />
                  </div>
                </div>
                <div className="text-center">
                  <div className="text-xs font-bold text-[#111827]">{row.monthLabel}</div>
                  <div className="text-[11px] font-semibold text-slate-500">
                    ปิด {row.closed}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function YearChartScale({ maxTotal }: { maxTotal: number }) {
  const middleTotal = Math.round(maxTotal / 2);

  return (
    <div className="flex h-64 flex-col justify-between border-r border-slate-200 pr-2 pb-14 pt-3 text-right text-[11px] font-bold tabular-nums text-slate-500">
      <span>{maxTotal}</span>
      <span>{middleTotal}</span>
      <span>0</span>
    </div>
  );
}

function YearChartGrid() {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-16 top-5 flex flex-col justify-between">
      <span className="border-t border-dashed border-slate-200" />
      <span className="border-t border-dashed border-slate-200" />
      <span className="border-t border-slate-200" />
    </div>
  );
}

function StackSegment({
  value,
  total,
  className,
}: {
  value: number;
  total: number;
  className: string;
}) {
  if (value <= 0 || total <= 0) return null;

  return (
    <div
      className={className}
      style={{ height: `${Math.max(8, (value / total) * 100)}%` }}
    />
  );
}

function StatusCard({
  status,
  label,
  total,
  color,
}: {
  status: string;
  label: string;
  total: number;
  color: string | null;
}) {
  return (
    <Link
      href={`/my-jr?all=1`}
      className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 transition hover:border-[#7f1d1d]/40 hover:bg-white"
    >
      <div className="flex items-center justify-between gap-3">
        <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${getStatusClass(color)}`}>
          {status}
        </span>
        <span className="text-2xl font-bold tabular-nums text-[#111827]">{total}</span>
      </div>
      <div className="mt-2 truncate text-sm font-semibold text-slate-600">{label}</div>
    </Link>
  );
}

function OverdueItem({ row }: { row: OverdueRow }) {
  return (
    <Link
      href={`/preview-jr?jrId=${encodeURIComponent(row.jr_req_id)}`}
      className="block rounded-lg border border-red-100 bg-red-50/80 px-3 py-2.5 hover:border-red-300 hover:bg-red-50"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate font-bold text-[#7f1d1d]">{row.jr_req_no}</div>
          <div className="mt-0.5 truncate text-xs font-semibold text-slate-600">
            {row.jr_req_emp_name || "-"} / {row.jr_req_mc_code || "-"}
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-red-600 px-2.5 py-1 text-xs font-bold text-white">
          {toNumber(row.overdue_days)} วัน
        </span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500">
        <span>{row.jr_status_name || row.jr_req_status || "-"}</span>
        <span>ต้องการ: {row.jr_req_need_dt || "-"}</span>
      </div>
    </Link>
  );
}

function CompactRankItem({
  title,
  meta,
  value,
  valueLabel,
}: {
  title: string;
  meta: string;
  value: number;
  valueLabel: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
      <div className="min-w-0">
        <div className="truncate text-sm font-bold text-[#111827]">{title}</div>
        <div className="mt-0.5 truncate text-xs font-semibold text-slate-500">{meta}</div>
      </div>
      <div className="shrink-0 text-right">
        <div className="text-xl font-bold tabular-nums text-[#7f1d1d]">{value}</div>
        <div className="text-[11px] font-semibold text-slate-500">{valueLabel}</div>
      </div>
    </div>
  );
}

function RecentItem({ row }: { row: RecentRow }) {
  return (
    <Link
      href={`/preview-jr?jrId=${encodeURIComponent(row.jr_req_id)}`}
      className="block rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 hover:border-[#7f1d1d]/40 hover:bg-white"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate font-bold text-[#111827]">{row.jr_req_no}</div>
          <div className="mt-0.5 truncate text-xs font-semibold text-slate-500">
            {row.jr_req_emp_name || "-"} / {row.jr_req_work_type || "-"}
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-slate-200 px-2 py-1 text-[11px] font-bold text-slate-700">
          {row.jr_status_name || row.jr_req_status || "-"}
        </span>
      </div>
      <div className="mt-2 text-xs font-semibold text-slate-500">{row.jr_req_upd_dt || "-"}</div>
    </Link>
  );
}

function EmptyMessage({ text }: { text: string }) {
  return (
    <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center text-sm font-semibold text-slate-500">
      {text}
    </div>
  );
}

async function getStatusCounts(range: { startDate: string; endDate: string }, targetUnit: string) {
  return await prisma.$queryRaw<StatusCountRow[]>`
    SELECT
      COALESCE(r.jr_req_status, '-') AS status,
      COALESCE(s.jr_status_name, r.jr_req_status, '-') AS statusName,
      s.jr_status_color AS statusColor,
      COUNT(1) AS total
    FROM dbo.jr_req r
    LEFT JOIN dbo.jr_status s
      ON s.jr_status_code = r.jr_req_status
    WHERE r.jr_req_cr_dt >= ${range.startDate}
      AND r.jr_req_cr_dt < ${range.endDate}
      AND ISNULL(r.jr_req_is_active, 1) = 1
      AND (${targetUnit} = '' OR COALESCE(NULLIF(r.jr_req_target_unit, ''), CASE WHEN ISNULL(r.jr_req_work_type, '') IN (${"UT"}, ${"ENG"}) THEN r.jr_req_work_type ELSE ${"M"} END) = ${targetUnit})
    GROUP BY r.jr_req_status, s.jr_status_name, s.jr_status_color
    ORDER BY
      CASE COALESCE(r.jr_req_status, '-')
        WHEN 'WAIT_APPROVE' THEN 1
        WHEN 'WAIT_ASSIGN' THEN 2
        WHEN 'APPROVED' THEN 3
        WHEN 'WAIT_ACCEPT' THEN 4
        WHEN 'ACCEPTED' THEN 5
        WHEN 'CLOSED' THEN 6
        WHEN 'REVISE' THEN 7
        WHEN 'REJECTED' THEN 8
        ELSE 9
      END,
      COALESCE(r.jr_req_status, '-') ASC
  `;
}

async function getOverdueRows(today: string, targetUnit: string) {
  return await prisma.$queryRaw<OverdueRow[]>`
    SELECT TOP (8)
      CONVERT(varchar(30), r.jr_req_id) AS jr_req_id,
      r.jr_req_no,
      r.jr_req_status,
      COALESCE(s.jr_status_name, r.jr_req_status) AS jr_status_name,
      CONVERT(varchar(10), r.jr_req_need_dt, 23) AS jr_req_need_dt,
      r.jr_req_emp_name,
      r.jr_req_dept,
      r.jr_req_work_type,
      r.jr_req_mc_code,
      DATEDIFF(day, CONVERT(date, r.jr_req_need_dt), CONVERT(date, ${today})) AS overdue_days
    FROM dbo.jr_req r
    LEFT JOIN dbo.jr_status s
      ON s.jr_status_code = r.jr_req_status
    WHERE r.jr_req_need_dt IS NOT NULL
      AND ISNULL(r.jr_req_is_active, 1) = 1
      AND CONVERT(date, r.jr_req_need_dt) < CONVERT(date, ${today})
      AND (${targetUnit} = '' OR COALESCE(NULLIF(r.jr_req_target_unit, ''), CASE WHEN ISNULL(r.jr_req_work_type, '') IN (${"UT"}, ${"ENG"}) THEN r.jr_req_work_type ELSE ${"M"} END) = ${targetUnit})
      AND r.jr_req_status IN (
        ${"WAIT_APPROVE"},
        ${"WAIT_ASSIGN"},
        ${"APPROVED"},
        ${"WAIT_ACCEPT"},
        ${"ASSIGNED"},
        ${"ACCEPTED"},
        ${"IN_PROGRESS"},
        ${"TEC_REJECT"},
        ${"REVISE"}
      )
    ORDER BY overdue_days DESC, r.jr_req_need_dt ASC
  `;
}

async function getApprovalBottlenecks(targetUnit: string) {
  return await prisma.$queryRaw<ApprovalBottleneckRow[]>`
    SELECT TOP (6)
      ap.jr_appr_emp_no AS approverNo,
      COALESCE(
        NULLIF(LTRIM(RTRIM(ap.jr_appr_name)), ''),
        NULLIF(LTRIM(RTRIM(CONCAT(
          COALESCE(emp.emp_th_firstname, emp.emp_en_firstname, ''),
          ' ',
          COALESCE(emp.emp_th_lastname, emp.emp_en_lastname, '')
        ))), ''),
        ap.jr_appr_emp_no
      ) AS approverName,
      COUNT(1) AS pendingCount,
      CONVERT(varchar(10), MIN(r.jr_req_cr_dt), 23) AS oldestDate
    FROM dbo.jr_appr ap
    JOIN dbo.jr_req r
      ON r.jr_req_id = ap.jr_appr_req_id
    LEFT JOIN dbo.emp_mstr emp
      ON emp.emp_person_num = ap.jr_appr_emp_no
      OR emp.emp_scg_emp_id = ap.jr_appr_emp_no
      OR emp.emp_user_id = ap.jr_appr_emp_no
    WHERE r.jr_req_status = ${"WAIT_APPROVE"}
      AND ISNULL(r.jr_req_is_active, 1) = 1
      AND (${targetUnit} = '' OR COALESCE(NULLIF(r.jr_req_target_unit, ''), CASE WHEN ISNULL(r.jr_req_work_type, '') IN (${"UT"}, ${"ENG"}) THEN r.jr_req_work_type ELSE ${"M"} END) = ${targetUnit})
      AND ap.jr_appr_status = ${"WAIT"}
      AND ap.jr_appr_seq = (
        SELECT MIN(next_ap.jr_appr_seq)
        FROM dbo.jr_appr next_ap
        WHERE next_ap.jr_appr_req_id = r.jr_req_id
          AND next_ap.jr_appr_status = ${"WAIT"}
      )
    GROUP BY ap.jr_appr_emp_no, ap.jr_appr_name, emp.emp_th_firstname, emp.emp_en_firstname, emp.emp_th_lastname, emp.emp_en_lastname
    ORDER BY pendingCount DESC, oldestDate ASC
  `;
}

async function getAssignmentWorkload(range: { startDate: string; endDate: string }, targetUnit: string) {
  return await prisma.$queryRaw<WorkloadRow[]>`
    SELECT TOP (6)
      a.jr_asg_unit AS unit,
      a.jr_asg_team_code AS teamCode,
      SUM(CASE WHEN a.jr_asg_status IN (${"ASSIGNED"}, ${"REJECTED"}) THEN 1 ELSE 0 END) AS openCount,
      SUM(CASE WHEN a.jr_asg_status = ${"ACCEPTED"} THEN 1 ELSE 0 END) AS acceptedCount
    FROM dbo.jr_assign a
    JOIN dbo.jr_req r
      ON r.jr_req_id = a.jr_asg_req_id
    WHERE r.jr_req_cr_dt >= ${range.startDate}
      AND r.jr_req_cr_dt < ${range.endDate}
      AND ISNULL(r.jr_req_is_active, 1) = 1
      AND (${targetUnit} = '' OR COALESCE(NULLIF(r.jr_req_target_unit, ''), CASE WHEN ISNULL(r.jr_req_work_type, '') IN (${"UT"}, ${"ENG"}) THEN r.jr_req_work_type ELSE ${"M"} END) = ${targetUnit})
      AND a.jr_asg_status IN (${"ASSIGNED"}, ${"ACCEPTED"}, ${"REJECTED"})
    GROUP BY a.jr_asg_unit, a.jr_asg_team_code
    ORDER BY openCount DESC, acceptedCount DESC
  `;
}

async function getRecentRows(range: { startDate: string; endDate: string }, targetUnit: string) {
  return await prisma.$queryRaw<RecentRow[]>`
    SELECT TOP (8)
      CONVERT(varchar(30), r.jr_req_id) AS jr_req_id,
      r.jr_req_no,
      r.jr_req_status,
      COALESCE(s.jr_status_name, r.jr_req_status) AS jr_status_name,
      r.jr_req_emp_name,
      r.jr_req_work_type,
      CONVERT(varchar(16), r.jr_req_upd_dt, 120) AS jr_req_upd_dt
    FROM dbo.jr_req r
    LEFT JOIN dbo.jr_status s
      ON s.jr_status_code = r.jr_req_status
    WHERE r.jr_req_upd_dt >= ${range.startDate}
      AND r.jr_req_upd_dt < ${range.endDate}
      AND r.jr_req_status <> ${"DRAFT"}
      AND ISNULL(r.jr_req_is_active, 1) = 1
      AND (${targetUnit} = '' OR COALESCE(NULLIF(r.jr_req_target_unit, ''), CASE WHEN ISNULL(r.jr_req_work_type, '') IN (${"UT"}, ${"ENG"}) THEN r.jr_req_work_type ELSE ${"M"} END) = ${targetUnit})
    ORDER BY r.jr_req_upd_dt DESC, r.jr_req_id DESC
  `;
}

async function getDrilldownRows(range: { startDate: string; endDate: string }, targetUnit: string) {
  return await prisma.$queryRaw<DrilldownRow[]>`
    SELECT TOP (120)
      CONVERT(varchar(30), r.jr_req_id) AS jr_req_id,
      r.jr_req_no,
      COALESCE(r.jr_req_status, '-') AS jr_req_status,
      COALESCE(s.jr_status_name, r.jr_req_status, '-') AS jr_status_name,
      r.jr_req_emp_name,
      r.jr_req_work_type,
      r.jr_req_mc_code,
      CONVERT(varchar(16), r.jr_req_cr_dt, 120) AS jr_req_cr_dt,
      current_approval.current_approver,
      current_assignment.assigned_to
    FROM dbo.jr_req r
    LEFT JOIN dbo.jr_status s
      ON s.jr_status_code = r.jr_req_status
    OUTER APPLY (
      SELECT TOP (1)
        COALESCE(
          NULLIF(LTRIM(RTRIM(ap.jr_appr_name)), ''),
          NULLIF(LTRIM(RTRIM(CONCAT(
            COALESCE(emp.emp_th_firstname, emp.emp_en_firstname, ''),
            ' ',
            COALESCE(emp.emp_th_lastname, emp.emp_en_lastname, '')
          ))), ''),
          ap.jr_appr_emp_no
        ) AS current_approver
      FROM dbo.jr_appr ap
      LEFT JOIN dbo.emp_mstr emp
        ON emp.emp_person_num = ap.jr_appr_emp_no
        OR emp.emp_scg_emp_id = ap.jr_appr_emp_no
        OR emp.emp_user_id = ap.jr_appr_emp_no
      WHERE ap.jr_appr_req_id = r.jr_req_id
        AND ap.jr_appr_status = ${"WAIT"}
      ORDER BY ap.jr_appr_seq ASC
    ) current_approval
    OUTER APPLY (
      SELECT
        STRING_AGG(
          COALESCE(
            NULLIF(LTRIM(RTRIM(a.jr_asg_emp_name)), ''),
            NULLIF(LTRIM(RTRIM(a.jr_asg_emp_no)), ''),
            NULLIF(LTRIM(RTRIM(a.jr_asg_unit)), '')
          ),
          ', '
        ) AS assigned_to
      FROM dbo.jr_assign a
      WHERE a.jr_asg_req_id = r.jr_req_id
        AND a.jr_asg_status IN (${"ASSIGNED"}, ${"ACCEPTED"})
    ) current_assignment
    WHERE r.jr_req_cr_dt >= ${range.startDate}
      AND r.jr_req_cr_dt < ${range.endDate}
      AND r.jr_req_status <> ${"DRAFT"}
      AND ISNULL(r.jr_req_is_active, 1) = 1
      AND (${targetUnit} = '' OR COALESCE(NULLIF(r.jr_req_target_unit, ''), CASE WHEN ISNULL(r.jr_req_work_type, '') IN (${"UT"}, ${"ENG"}) THEN r.jr_req_work_type ELSE ${"M"} END) = ${targetUnit})
    ORDER BY
      CASE COALESCE(r.jr_req_status, '-')
        WHEN 'WAIT_APPROVE' THEN 1
        WHEN 'WAIT_ASSIGN' THEN 2
        WHEN 'APPROVED' THEN 3
        WHEN 'WAIT_ACCEPT' THEN 4
        WHEN 'ASSIGNED' THEN 5
        WHEN 'ACCEPTED' THEN 6
        WHEN 'IN_PROGRESS' THEN 7
        WHEN 'CLOSED' THEN 8
        ELSE 9
      END,
      r.jr_req_upd_dt DESC,
      r.jr_req_id DESC
  `;
}

async function getMonthlyTrendRows(year: string, targetUnit: string) {
  return await prisma.$queryRaw<MonthlyTrendRow[]>`
    SELECT
      CONVERT(varchar(7), r.jr_req_cr_dt, 120) AS monthKey,
      COUNT(1) AS total,
      SUM(CASE WHEN r.jr_req_status = ${"WAIT_APPROVE"} THEN 1 ELSE 0 END) AS waitApprove,
      SUM(CASE WHEN r.jr_req_status IN (${"WAIT_ASSIGN"}, ${"APPROVED"}, ${"TEC_REJECT"}) THEN 1 ELSE 0 END) AS waitAssign,
      SUM(CASE WHEN r.jr_req_status IN (${"WAIT_ACCEPT"}, ${"ASSIGNED"}) THEN 1 ELSE 0 END) AS waitAccept,
      SUM(CASE WHEN r.jr_req_status = ${"CLOSED"} THEN 1 ELSE 0 END) AS closed
    FROM dbo.jr_req r
    WHERE r.jr_req_cr_dt >= ${`${year}-01-01`}
      AND r.jr_req_cr_dt < ${`${Number(year) + 1}-01-01`}
      AND r.jr_req_status <> ${"DRAFT"}
      AND ISNULL(r.jr_req_is_active, 1) = 1
      AND (${targetUnit} = '' OR COALESCE(NULLIF(r.jr_req_target_unit, ''), CASE WHEN ISNULL(r.jr_req_work_type, '') IN (${"UT"}, ${"ENG"}) THEN r.jr_req_work_type ELSE ${"M"} END) = ${targetUnit})
    GROUP BY CONVERT(varchar(7), r.jr_req_cr_dt, 120)
    ORDER BY monthKey ASC
  `;
}

function getStatusTotal(rows: Array<{ status: string; total: number }>, statuses: string[]) {
  const allowed = new Set(statuses);
  return rows
    .filter((row) => allowed.has(row.status))
    .reduce((sum, row) => sum + row.total, 0);
}

function getStatusChartItems(
  rows: Array<{
    status: string;
    statusName: string;
    statusColor: string | null;
    total: number;
  }>,
) {
  const byStatus = new Map(rows.map((row) => [row.status, row]));
  const defaultStatuses = [
    { status: "WAIT_APPROVE", label: "รออนุมัติ", color: "amber" },
    { status: "WAIT_ASSIGN", label: "รอมอบหมาย", color: "blue" },
    { status: "WAIT_ACCEPT", label: "รอช่างรับงาน", color: "amber" },
    { status: "ACCEPTED", label: "รับงานแล้ว", color: "green" },
    { status: "CLOSED", label: "ปิดงานแล้ว", color: "green" },
    { status: "REVISE", label: "ส่งกลับแก้ไข", color: "amber" },
    { status: "REJECTED", label: "ไม่อนุมัติ", color: "red" },
  ];

  return defaultStatuses.map((item) => {
    const row = byStatus.get(item.status);

    return {
      status: item.status,
      label: row?.statusName || item.label,
      total: row?.total ?? 0,
      // Dashboard colors communicate workflow meaning and must not change with master-data colors.
      color: item.color,
    };
  });
}

function getStatusClass(color: string | null) {
  switch (color) {
    case "green":
    case "emerald":
      return "bg-green-100 text-green-800";
    case "red":
    case "rose":
      return "bg-red-100 text-red-800";
    case "amber":
    case "orange":
    case "yellow":
      return "bg-amber-100 text-amber-800";
    case "blue":
      return "bg-blue-100 text-blue-800";
    default:
      return "bg-slate-200 text-slate-800";
  }
}

function getResponsibleLabel(row: DrilldownRow) {
  switch (row.jr_req_status) {
    case "WAIT_APPROVE":
      return row.current_approver || "ผู้อนุมัติลำดับถัดไป";
    case "WAIT_ASSIGN":
    case "APPROVED":
    case "TEC_REJECT":
      return "Admin / C_ADMIN";
    case "WAIT_ACCEPT":
    case "ASSIGNED":
      return row.assigned_to || "ช่างที่ได้รับมอบหมาย";
    case "ACCEPTED":
    case "IN_PROGRESS":
      return row.assigned_to || "ช่างผู้รับงาน";
    case "REVISE":
      return row.jr_req_emp_name || "ผู้เปิดรายการ";
    case "CLOSED":
      return "ปิดงานแล้ว";
    case "REJECTED":
    case "REJECT":
      return "สิ้นสุดการอนุมัติ";
    default:
      return row.current_approver || row.assigned_to || "ผู้รับผิดชอบตามสถานะ";
  }
}

function buildYearTrendRows(rows: MonthlyTrendRow[], year: string) {
  const byMonth = new Map(rows.map((row) => [row.monthKey, row]));
  const monthLabels = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];

  return monthLabels.map((monthLabel, index) => {
    const monthKey = `${year}-${pad2(index + 1)}`;
    const row = byMonth.get(monthKey);

    return {
      monthKey,
      monthLabel,
      total: toNumber(row?.total),
      waitApprove: toNumber(row?.waitApprove),
      waitAssign: toNumber(row?.waitAssign),
      waitAccept: toNumber(row?.waitAccept),
      closed: toNumber(row?.closed),
    };
  });
}

function normalizeMonth(value: string) {
  if (/^\d{4}-\d{2}$/.test(value)) {
    return value;
  }

  return getBangkokMonthKey();
}

function normalizeYear(value: string) {
  if (/^\d{4}$/.test(value)) {
    return value;
  }

  return getBangkokMonthKey().slice(0, 4);
}

function getMonthRange(monthKey: string) {
  return {
    startDate: `${monthKey}-01`,
    endDate: `${shiftMonth(monthKey, 1)}-01`,
  };
}

function getYearRange(year: string) {
  return {
    startDate: `${year}-01-01`,
    endDate: `${Number(year) + 1}-01-01`,
  };
}

function shiftMonth(monthKey: string, offset: number) {
  const [yearText, monthText] = monthKey.split("-");
  const date = new Date(Number(yearText), Number(monthText) - 1 + offset, 1);

  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

function getBangkokMonthKey() {
  return getBangkokDateKey().slice(0, 7);
}

function getBangkokDateKey() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const year = parts.find((part) => part.type === "year")?.value ?? "2026";
  const month = parts.find((part) => part.type === "month")?.value ?? "01";
  const day = parts.find((part) => part.type === "day")?.value ?? "01";

  return `${year}-${month}-${day}`;
}

function formatMonth(monthKey: string) {
  const [yearText, monthText] = monthKey.split("-");
  return `${monthText}/${yearText}`;
}

function getValue(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }

  return value ?? "";
}

function getDashboardHref(params: {
  view?: "year";
  month?: string;
  year?: string;
  targetUnit?: string;
}) {
  const searchParams = new URLSearchParams();

  if (params.view) searchParams.set("view", params.view);
  if (params.month) searchParams.set("month", params.month);
  if (params.year) searchParams.set("year", params.year);
  if (params.targetUnit) searchParams.set("unit", params.targetUnit);

  const query = searchParams.toString();
  return query ? `/admin/dashboard?${query}` : "/admin/dashboard";
}

function pad2(value: number) {
  return value.toString().padStart(2, "0");
}

function toNumber(value: unknown) {
  if (typeof value === "bigint") return Number(value);
  if (typeof value === "number") return value;
  if (typeof value === "string") return Number(value) || 0;

  return 0;
}

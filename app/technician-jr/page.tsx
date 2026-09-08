import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  CheckCircle2,
  AlertTriangle,
  Clock3,
  Download,
  Eye,
  ExternalLink,
  FileText,
  Search,
  Wrench,
} from "lucide-react";
import AppSidebar from "@/components/app-sidebar";
import PageSectionNavigator, { type PageSectionNavigatorItem } from "@/components/page-section-navigator";
import RouteMonthPicker from "@/components/route-month-picker";
import SuccessNoticeModal from "@/components/success-notice-modal";
import TechnicianAssignmentActions from "@/components/technician-assignment-actions";
import TechnicianTeamPanel from "@/components/technician-team-panel";
import UserIdentityBlock from "@/components/user-identity-block";
import { prisma } from "@/lib/db";
import {
  ensureJrAssignTable,
  getJrAssignmentTeamMembers,
  type JrAssignmentTeamMember,
} from "@/lib/jr-assignment";
import { Prisma } from "@/generated/prisma/client";
import {
  getUserRoleAccess,
  hasTechnicianRoleCode,
  mapPlantCodeToTeamCode,
} from "@/lib/roles";
import { verifySessionToken, type SessionUser } from "@/lib/session";
import { withAppBasePath } from "@/lib/app-paths";

type TechnicianJrPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

type QueueMode = "open" | "done";

const QUEUE_PAGE_SIZE = 5;

type TechnicianTaskRow = {
  jr_asg_id: string;
  jr_asg_unit: string;
  jr_asg_emp_no: string | null;
  jr_asg_emp_name: string | null;
  jr_asg_status: string | null;
  jr_asg_accept_dt: string | null;
  assigned_by_id: string | null;
  assigned_by_name: string | null;
  jr_req_id: string;
  jr_req_no: string;
  jr_req_status: string | null;
  jr_status_name: string | null;
  jr_status_color: string | null;
  jr_req_emp_no: string | null;
  jr_req_emp_name: string | null;
  jr_req_dept: string | null;
  jr_req_cc: string | null;
  jr_req_work_type: string | null;
  jr_req_mc_code: string | null;
  jr_req_rank: string | null;
  jr_req_detail: string | null;
  jr_req_op_status: string | null;
  jr_req_cr_dt: string;
  attachments_json: string | null;
};

type TaskAttachment = {
  id: string;
  name: string;
  type: string;
  size: string;
};

export default async function TechnicianJrPage({
  searchParams,
}: TechnicianJrPageProps) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) redirect("/login");

  const user = await verifySessionToken(token);
  const { isAdmin, roleCodes } = await getUserRoleAccess(user);

  if (!isAdmin && !hasTechnicianRoleCode(roleCodes)) {
    redirect("/main?accessDenied=technician");
  }

  const technicianTeamCode = mapPlantCodeToTeamCode(user.plantCode);
  const params = (await searchParams) ?? {};
  const accepted = getValue(params.accepted) === "1";
  const cmmsSyncFailed = getValue(params.cmmsSync) === "failed";
  const teamSaved = getValue(params.teamSaved) === "1";
  const rejected = getValue(params.rejected) === "1";
  const error = getValue(params.error);
  const selectedAssignmentId = getValue(params.assignmentId);
  const queueMode = normalizeQueueMode(getValue(params.queue));
  const queuePage = getPositiveInt(getValue(params.page), 1);
  const showAllQueue = getValue(params.all) === "1";
  const searchText = normalizeSearch(getValue(params.q));
  const month = normalizeMonth(getValue(params.month));
  const monthRange = showAllQueue ? null : getMonthRange(month);
  const tasks = await getTechnicianTasks(
    user,
    isAdmin,
    queueMode,
    searchText ? null : monthRange,
    searchText,
  );
  const queuePageInfo = paginate(tasks, queuePage, QUEUE_PAGE_SIZE);
  const teamMembers = await getJrAssignmentTeamMembers(
    queuePageInfo.items.map((task) => task.jr_asg_id),
  );
  const selectedTaskInPage = queuePageInfo.items.find(
    (task) => task.jr_asg_id === selectedAssignmentId,
  );
  const activeTask =
    selectedTaskInPage ??
    queuePageInfo.items[0] ??
    null;
  const assignedCount = tasks.filter(
    (task) => task.jr_asg_status === "ASSIGNED",
  ).length;
  const acceptedCount = tasks.filter(
    (task) => task.jr_asg_status === "ACCEPTED",
  ).length;
  const cmmsUrl = getCmmsUrl();

  return (
    <main className="flex min-h-screen bg-[#0f1115] text-[#111827]">
      <SuccessNoticeModal
        key={accepted ? "technician-accepted-open" : "technician-accepted-closed"}
        open={accepted}
        title="รับงานเรียบร้อยแล้ว"
        message={
          cmmsSyncFailed
            ? "รับงานใน JR Online แล้ว แต่ระบบยังส่งข้อมูลไป CMMS ไม่สำเร็จ กรุณาแจ้ง Admin/IT ตรวจสอบ"
            : "สามารถดูข้อมูลเพิ่มเติมได้ที่ CMMS"
        }
      />
      <SuccessNoticeModal
        key={rejected ? "technician-rejected-open" : "technician-rejected-closed"}
        open={rejected}
        title="Reject ใบงานเรียบร้อยแล้ว"
        message="ระบบได้ทำการแจ้งเตือนผู้แจ้งงานและบันทึกประวัติการ Reject ใบงานเรียบร้อยแล้ว"
      />
      <SuccessNoticeModal
        key={teamSaved ? "technician-team-open" : "technician-team-closed"}
        open={teamSaved}
        title="บันทึกทีมงานเรียบร้อยแล้ว"
        message="ระบบบันทึกข้อมูลทีมงานหรือยืนยันว่าไม่มีทีมงานเพิ่มเติมเรียบร้อยแล้ว"
      />
      <AppSidebar active="technician" />

      <section className="min-w-0 flex-1 bg-[#f4f4f5] px-4 py-4 sm:px-6 sm:py-6 xl:px-8">
        <header className="mb-5 rounded-xl border border-slate-800 bg-[#181b22] p-5 shadow-xl">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-red-300">งานที่มอบหมายถึงคุณ</p>
              <h1 className="mt-1 text-2xl font-bold text-white">งานช่าง</h1>
              <p className="mt-2 text-sm leading-6 text-slate-300">
                ตรวจสอบรายละเอียด เพิ่มทีมร่วมงาน แล้วกดรับงานก่อนเริ่มดำเนินการ
              </p>
            </div>
            <UserIdentityBlock
              name={user.name as string}
              username={user.username as string}
              department={user.department}
              plantCode={user.plantCode}
              role="technician"
            />
          </div>
        </header>

        {accepted ? (
          <div
            className={[
              "mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-semibold",
              cmmsSyncFailed
                ? "border-amber-200 bg-amber-50 text-amber-900"
                : "border-green-200 bg-green-50 text-green-800",
            ].join(" ")}
          >
            <span className="inline-flex items-center gap-2">
              {cmmsSyncFailed ? <AlertTriangle size={18} /> : null}
              {cmmsSyncFailed
                ? "รับงานใน JR Online แล้ว แต่ยังส่งข้อมูลไป CMMS ไม่สำเร็จ กรุณาแจ้ง Admin/IT ตรวจสอบ"
                : "สามารถดูข้อมูลเพิ่มเติมได้ที่ CMMS"}
            </span>
            {cmmsUrl && !cmmsSyncFailed ? (
              <Link
                href={cmmsUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 items-center rounded-md bg-[#111827] px-4 text-xs font-bold text-white hover:bg-black"
              >
                Open CMMS
              </Link>
            ) : null}
          </div>
        ) : null}
        {teamSaved ? (
          <div className="mb-5 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-semibold text-green-800">
            บันทึกทีมช่างร่วมงานเรียบร้อยแล้ว
          </div>
        ) : null}
        {rejected ? (
          <div className="mb-5 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-semibold text-green-800">
            ได้ Reject ใบงานเรียบร้อย
          </div>
        ) : null}
        {error ? (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
            รับงานไม่สำเร็จ: {error}
          </div>
        ) : null}

        <div className="mb-5 grid gap-3 sm:grid-cols-3">
          <SummaryCard label="รอรับงาน" value={assignedCount} />
          <SummaryCard label="รับงานแล้ว" value={acceptedCount} />
          <SummaryCard label="ทั้งหมด" value={tasks.length} dark />
        </div>

        {tasks.length > 0 ? (
          <div className="grid min-w-0 gap-5 xl:grid-cols-[280px_minmax(0,1fr)]">
            <TechnicianTaskQueue
              rows={queuePageInfo.items}
              activeAssignmentId={activeTask?.jr_asg_id ?? ""}
              queueMode={queueMode}
              month={month}
              page={queuePageInfo.page}
              totalPages={queuePageInfo.totalPages}
              total={tasks.length}
              showAll={showAllQueue}
              cmmsUrl={cmmsUrl}
              searchText={searchText}
            />
            <section className="min-w-0">
              {activeTask ? (
                <div className="space-y-5">
                  <PageSectionNavigator
                    title="สถานะหน้างานช่าง"
                    items={getTechnicianNavigatorItems({
                      task: activeTask,
                      teamCount: teamMembers.filter(
                        (member) => member.jr_team_asg_id === activeTask.jr_asg_id,
                      ).length,
                      attachmentCount: parseTaskAttachments(activeTask.attachments_json).length,
                      hasCmmsUrl: Boolean(cmmsUrl),
                    })}
                  />
                  <TaskCard
                    task={activeTask}
                    technicianTeamCode={technicianTeamCode}
                    teamMembers={teamMembers.filter(
                      (member) => member.jr_team_asg_id === activeTask.jr_asg_id,
                    )}
                    cmmsUrl={cmmsUrl}
                    returnHref={`${getQueuePageHref("/technician-jr", queueMode, month, queuePageInfo.page, showAllQueue, searchText)}&assignmentId=${encodeURIComponent(activeTask.jr_asg_id)}`}
                  />
                </div>
              ) : (
                <EmptyState />
              )}
            </section>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <RouteMonthPicker
                basePath="/technician-jr"
                month={month}
                preserve={{ queue: queueMode, q: searchText }}
              />
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 sm:flex-nowrap">
                <div className="min-w-[220px] flex-1">
                  <QueueTabs basePath="/technician-jr" active={queueMode} month={month} searchText={searchText} />
                </div>
                <div className="min-w-[260px] flex-1">
                  <QueueSearchForm
                    basePath="/technician-jr"
                    queueMode={queueMode}
                    month={month}
                    showAll={showAllQueue}
                    searchText={searchText}
                  />
                </div>
                <OpenCmmsButton cmmsUrl={cmmsUrl} />
              </div>
            </div>
            <EmptyState />
          </div>
        )}
      </section>
    </main>
  );
}

function TechnicianTaskQueue({
  rows,
  activeAssignmentId,
  queueMode,
  month,
  page,
  totalPages,
  total,
  showAll,
  cmmsUrl,
  searchText,
}: {
  rows: TechnicianTaskRow[];
  activeAssignmentId: string;
  queueMode: QueueMode;
  month: string;
  page: number;
  totalPages: number;
  total: number;
  showAll: boolean;
  cmmsUrl: string;
  searchText: string;
}) {
  return (
    <aside className="self-start rounded-xl border border-slate-200 bg-white p-4 shadow-sm xl:sticky xl:top-6">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-[#7f1d1d]">
          <Wrench size={16} />
          คิวงานของฉัน
        </div>
        <Link
          href={getQueuePageHref("/technician-jr", queueMode, month, 1, !showAll, searchText)}
          className={[
            "flex min-h-11 items-center rounded-md border px-2.5 py-1 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7f1d1d] focus-visible:ring-offset-2",
            showAll
              ? "border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
              : "border-[#7f1d1d] bg-[#7f1d1d] text-white hover:bg-[#991b1b]",
          ].join(" ")}
        >
          {showAll ? "แสดงทีละ 5" : "เอกสารทั้งหมด"}
        </Link>
      </div>
      <div className="mb-3">
        <RouteMonthPicker
          basePath="/technician-jr"
          month={month}
          preserve={{ queue: queueMode, q: searchText }}
        />
      </div>
      <div className="mb-3 flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <QueueTabs basePath="/technician-jr" active={queueMode} month={month} searchText={searchText} compact />
        </div>
        <OpenCmmsButton cmmsUrl={cmmsUrl} compact />
      </div>
      <QueueSearchForm
        basePath="/technician-jr"
        queueMode={queueMode}
        month={month}
        showAll={showAll}
        searchText={searchText}
      />
      {searchText ? (
        <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
          Search across all months
        </div>
      ) : null}
      <div className="space-y-2">
        {rows.map((row) => {
          const isActive = row.jr_asg_id === activeAssignmentId;
          const isAssigned = row.jr_asg_status === "ASSIGNED";
          const isSelectedDark = isActive;

          return (
            <Link
              key={row.jr_asg_id}
              href={`${getQueuePageHref("/technician-jr", queueMode, month, page, showAll, searchText)}&assignmentId=${encodeURIComponent(row.jr_asg_id)}`}
              className={[
                "block rounded-lg border p-3 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7f1d1d] focus-visible:ring-offset-2",
                isActive
                  ? isAssigned
                    ? "border-amber-800 bg-amber-800 text-white"
                    : "border-green-800 bg-green-800 text-white"
                  : isAssigned
                    ? "border-amber-200 bg-amber-50 hover:border-amber-400 hover:bg-amber-100"
                    : "border-green-200 bg-green-50 hover:border-green-400 hover:bg-green-100",
              ].join(" ")}
            >
              <div className="flex items-center justify-between gap-2">
                <div className={`truncate font-bold ${isSelectedDark ? "text-white" : "text-[#111827]"}`}>
                  {row.jr_req_no}
                </div>
                <span className="rounded-full bg-[#111827] px-2 py-0.5 text-[11px] font-bold text-white">
                  {row.jr_asg_unit}
                </span>
              </div>
              <div className={`mt-1 truncate text-xs ${isSelectedDark ? "text-white/80" : "text-slate-500"}`}>
                {row.jr_req_work_type || "-"}
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span
                  title={row.jr_req_emp_name || "-"}
                  className={`min-w-0 flex-1 truncate whitespace-nowrap text-xs ${isSelectedDark ? "text-white/85" : "text-slate-500"}`}
                >
                  {row.jr_req_emp_name || "-"}
                </span>
                <span
                  title={formatPersonDisplay(row.jr_asg_emp_name, row.jr_asg_emp_no)}
                  className={[
                    "inline-flex max-w-[54%] items-center rounded-full px-2 py-0.5 text-[11px] font-bold",
                    isAssigned
                      ? "bg-amber-100 text-amber-800"
                      : "bg-green-100 text-green-800",
                  ].join(" ")}
                >
                  <span className="truncate whitespace-nowrap">
                    {formatPersonDisplay(row.jr_asg_emp_name, row.jr_asg_emp_no)}
                  </span>
                </span>
              </div>
            </Link>
          );
        })}
      </div>
      <QueuePager
        basePath="/technician-jr"
        queueMode={queueMode}
        month={month}
        page={page}
        totalPages={totalPages}
        total={total}
        showAll={showAll}
        searchText={searchText}
      />
    </aside>
  );
}

function TaskCard({
  task,
  technicianTeamCode,
  teamMembers,
  cmmsUrl,
  returnHref,
}: {
  task: TechnicianTaskRow;
  technicianTeamCode: string;
  teamMembers: JrAssignmentTeamMember[];
  cmmsUrl: string;
  returnHref: string;
}) {
  const isClosedByRequest =
    task.jr_req_status === "CLOSED" || task.jr_req_status === "IN_PROGRESS";
  const isAccepted = task.jr_asg_status === "ACCEPTED" || isClosedByRequest;
  const isAssigned = task.jr_asg_status === "ASSIGNED" && !isAccepted;

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Wrench size={18} className="text-[#7f1d1d]" />
            <h2 className="text-xl font-bold text-[#111827]">
              {task.jr_req_no}
            </h2>
            <span className="rounded-full bg-[#111827] px-2.5 py-1 text-xs font-bold text-white">
              {task.jr_asg_unit}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {task.jr_req_work_type || "-"} / เครื่องจักร:{" "}
            {task.jr_req_mc_code || "-"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={[
              "inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold",
              isAssigned
                ? "bg-amber-100 text-amber-800"
                : "bg-green-100 text-green-800",
            ].join(" ")}
          >
            {isAssigned ? <Clock3 size={13} /> : <CheckCircle2 size={13} />}
            {formatAssignmentStatus(task.jr_asg_status)}
          </span>
          {task.jr_asg_accept_dt ? (
            <span className="text-xs font-semibold text-slate-500">
              {task.jr_asg_accept_dt}
            </span>
          ) : null}
        </div>
      </div>

      <div id="technician-section-detail" className="scroll-mt-28">
      <div className="mt-4 grid gap-x-6 gap-y-3 text-sm md:grid-cols-2">
        <InfoLine
          label="ผู้แจ้งงาน"
          value={`${formatPersonDisplay(task.jr_req_emp_name, task.jr_req_emp_no)}`.trim()}
        />
        <InfoLine label="แผนก/หน่วยงาน" value={task.jr_req_dept || "-"} />
        <InfoLine label="Cost Center" value={task.jr_req_cc || "-"} />
        <InfoLine label="ระดับความเร่งด่วน" value={formatRanking(task.jr_req_rank)} />
        <InfoLine
          label="สถานะการดำเนินงาน"
          value={task.jr_req_op_status || "-"}
        />
        <InfoLine label="วันที่สร้าง" value={task.jr_req_cr_dt || "-"} />
      </div>

      <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 p-4">
        <div className="mb-1 text-sm font-semibold text-[#111827]">
          รายละเอียดงาน
        </div>
        <p className="whitespace-pre-wrap text-sm leading-6 text-[#7f1d1d]">
          {task.jr_req_detail || "-"}
        </p>
      </div>
      </div>

      <div id="technician-section-files" className="scroll-mt-28">
      <AttachmentList
        attachments={parseTaskAttachments(task.attachments_json)}
      />

      <div id="technician-section-open-jr" className="mt-4 flex scroll-mt-28 flex-wrap justify-end gap-3">
        <Link
          href={`/preview-jr?jrId=${encodeURIComponent(task.jr_req_id)}&from=technician&returnTo=${encodeURIComponent(returnHref)}`}
          className="flex h-10 items-center gap-2 rounded-md border border-slate-300 bg-white px-4 text-sm font-bold text-[#111827] hover:bg-slate-100"
        >
          <Eye size={16} />
          ดูใบงาน JR
        </Link>
      </div>

      <div className="mt-4">
        {isAccepted && cmmsUrl ? (
          <a
            href={cmmsUrl}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between gap-4 rounded-xl border border-slate-300 bg-[#111827] p-4 text-white shadow-sm transition hover:bg-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7f1d1d] focus-visible:ring-offset-2"
          >
            <div className="min-w-0">
              <div className="text-sm font-extrabold">Open CMMS</div>
              <div className="mt-1 text-xs font-semibold leading-5 text-slate-300">
                เปิดระบบ CMMS เพื่อตรวจสอบหรือดำเนินการใบงานที่รับแล้ว
              </div>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/10">
              <ExternalLink size={20} />
            </div>
          </a>
        ) : (
          <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-100 p-4 text-slate-500">
            <div className="min-w-0">
              <div className="text-sm font-extrabold">Open CMMS</div>
              <div className="mt-1 text-xs font-semibold leading-5">
                {cmmsUrl
                  ? "กรุณากดรับงานก่อน ระบบจึงจะแสดงปุ่มเปิด CMMS"
                  : "ยังไม่ได้ตั้งค่า URL ของ CMMS"}
              </div>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white">
              <ExternalLink size={20} />
            </div>
          </div>
        )}
      </div>
      </div>

      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <div
          className={[
            "rounded-md px-3 py-2 text-right text-xs font-bold",
            isAccepted
              ? "border border-green-800/50 bg-green-950 text-green-100"
              : "border border-amber-300 bg-amber-50 text-amber-950",
          ].join(" ")}
        >
          <div className="text-[11px] font-semibold opacity-75">ช่างผู้รับผิดชอบ</div>
          <div>{formatPersonDisplay(task.jr_asg_emp_name, task.jr_asg_emp_no)}</div>
        </div>
        <div
          className={[
            "max-w-full rounded-md px-3 py-2 text-right text-xs font-bold",
            isAccepted
              ? "border border-green-800/50 bg-green-950 text-green-100"
              : "border border-amber-300 bg-amber-50 text-amber-950",
          ].join(" ")}
        >
          <div className="text-[11px] font-semibold opacity-75">จ่ายงานโดย</div>
          <div className="max-w-52 truncate" title={formatPersonDisplay(task.assigned_by_name, task.assigned_by_id)}>
            {formatPersonDisplay(task.assigned_by_name, task.assigned_by_id)}
          </div>
        </div>
      </div>

      <div id="technician-section-team" className="scroll-mt-28">
      <TechnicianTeamPanel
        assignmentId={task.jr_asg_id}
        technicianRoleCode={getTechnicianRoleCode(task.jr_asg_unit, technicianTeamCode)}
        readOnly={isAccepted}
        acceptOnSubmit={isAssigned}
        footerActions={
          isAssigned ? (
            <TechnicianAssignmentActions
              assignmentId={task.jr_asg_id}
              showAccept={false}
            />
          ) : null
        }
        initialMembers={teamMembers
          .filter((member) => member.jr_team_asg_id === task.jr_asg_id)
          .map((member) => ({
            teamId: member.jr_team_id,
            id: member.jr_team_emp_no || "",
            username: null,
            name: member.jr_team_emp_name || "",
            department: member.jr_team_dept,
            costCenter: member.jr_team_cc,
            email: member.jr_team_email,
          }))}
      />
      </div>

    </article>
  );
}

function getTechnicianNavigatorItems({
  task,
  teamCount,
  attachmentCount,
  hasCmmsUrl,
}: {
  task: TechnicianTaskRow;
  teamCount: number;
  attachmentCount: number;
  hasCmmsUrl: boolean;
}): PageSectionNavigatorItem[] {
  const isClosedByRequest =
    task.jr_req_status === "CLOSED" || task.jr_req_status === "IN_PROGRESS";
  const isAccepted = task.jr_asg_status === "ACCEPTED" || isClosedByRequest;
  const isAssigned = task.jr_asg_status === "ASSIGNED" && !isAccepted;

  return [
    {
      id: "technician-section-detail",
      label: "รายละเอียดงาน",
      status: task.jr_req_detail ? "ready" : "attention",
      hint: "ข้อมูล JR และรายละเอียดงาน",
    },
    {
      id: "technician-section-open-jr",
      label: "ดูใบงาน",
      status: "ready",
      hint: `เปิดใบงาน JR, ไฟล์แนบ ${attachmentCount} ไฟล์`,
    },
    {
      id: "technician-section-team",
      label: "ทีมช่างร่วมงาน",
      status: teamCount > 0 || !isAssigned ? "ready" : "pending",
      hint: teamCount > 0 ? `มีทีมร่วมงาน ${teamCount} คน` : "เพิ่มทีมร่วมงานหรือยืนยันว่าไม่มีทีมเพิ่ม",
    },
    {
      id: "technician-section-team",
      label: "รับงาน",
      status: isAssigned ? "pending" : "ready",
      hint: isAssigned ? "ตรวจทีมร่วมงานแล้วกดรับงาน" : hasCmmsUrl ? "รับงานแล้ว สามารถเปิด CMMS ได้" : "รับงานแล้ว",
    },
  ];
}

function AttachmentList({ attachments }: { attachments: TaskAttachment[] }) {
  return (
    <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 p-4">
      <div className="mb-2 text-sm font-semibold text-[#111827]">ไฟล์แนบ</div>
      {attachments.length > 0 ? (
        <div className="space-y-2">
          {attachments.map((attachment) => (
            <div
              key={attachment.id}
              className="grid gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm sm:grid-cols-[1fr_74px_74px]"
            >
              <div className="min-w-0">
                <div className="truncate font-semibold text-[#111827]">
                  {attachment.name || "-"}
                </div>
                <div className="mt-0.5 text-xs text-slate-500">
                  {attachment.type || "application/octet-stream"} /{" "}
                  {formatFileSize(attachment.size)}
                </div>
              </div>
              <a
                href={`${withAppBasePath("/api/attachments")}/${attachment.id}`}
                target="_blank"
                rel="noreferrer"
                className="flex h-8 items-center justify-center gap-1 rounded-md bg-[#111827] text-xs font-semibold text-white hover:bg-black"
              >
                <Eye size={14} />
                ดู
              </a>
              <a
                href={`${withAppBasePath("/api/attachments")}/${attachment.id}?download=1`}
                className="flex h-8 items-center justify-center gap-1 rounded-md bg-[#7f1d1d] text-xs font-semibold text-white hover:bg-[#991b1b]"
              >
                <Download size={14} />
                โหลด
              </a>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-sm font-semibold text-[#7f1d1d]">-</div>
      )}
    </div>
  );
}

function InfoLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-b border-slate-200 pb-2">
      <div className="text-xs font-semibold text-slate-500">{label}</div>
      <div className="mt-1 font-semibold text-[#111827]">{value || "-"}</div>
    </div>
  );
}

function formatAssignmentStatus(status: string | null) {
  if (status === "ASSIGNED") return "รอรับงาน";
  if (status === "ACCEPTED") return "รับงานแล้ว";
  if (status === "REJECTED") return "ไม่รับงาน";
  return status || "-";
}

function formatRanking(value: string | null) {
  const labels: Record<string, string> = {
    P1: "ภายใน 15 วัน (P1)",
    P2: "ภายใน 30 วัน (P2)",
    P3: "ภายใน 90 วัน (P3)",
    E1: "ภายใน 120 วัน (E1)",
    E2: "ภายใน 180 วัน (E2)",
  };

  return value ? (labels[value] ?? value) : "-";
}

function SummaryCard({
  label,
  value,
  dark = false,
}: {
  label: string;
  value: number;
  dark?: boolean;
}) {
  return (
    <div
      className={[
        "rounded-xl border px-4 py-3 shadow-sm",
        dark
          ? "border-[#181b22] bg-[#181b22] text-white"
          : "border-slate-200 bg-white text-[#111827]",
      ].join(" ")}
    >
      <div
        className={dark ? "text-xs text-slate-400" : "text-xs text-slate-500"}
      >
        {label}
      </div>
      <div className="mt-1 text-2xl font-bold">{value}</div>
    </div>
  );
}

function OpenCmmsButton({
  cmmsUrl,
  compact = false,
}: {
  cmmsUrl: string;
  compact?: boolean;
}) {
  return (
    <a
      href={cmmsUrl}
      target="_blank"
      rel="noreferrer"
      className={[
        "ml-auto inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[#111827] font-bold text-white shadow-sm transition hover:bg-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7f1d1d] focus-visible:ring-offset-2",
        compact ? "h-12 w-12 px-0" : "h-12 px-4 text-sm",
      ].join(" ")}
      title="Open CMMS"
    >
      <ExternalLink size={compact ? 19 : 17} />
      {compact ? null : <span>Open CMMS</span>}
    </a>
  );
}

function QueueTabs({
  basePath,
  active,
  month,
  searchText = "",
  compact = false,
}: {
  basePath: string;
  active: QueueMode;
  month: string;
  searchText?: string;
  compact?: boolean;
}) {
  const tabs: Array<{ value: QueueMode; label: string; hint: string }> = [
    { value: "open", label: "รอรับงาน", hint: "งานที่ต้องกดรับ" },
    { value: "done", label: "รับงานแล้ว", hint: "ดำเนินงานแล้ว / ปิดงานแล้ว" },
  ];

  return (
    <div
      className={[
        "grid gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1",
        compact ? "grid-cols-2" : "grid-cols-2",
      ].join(" ")}
    >
      {tabs.map((tab) => {
        const isActive = active === tab.value;

        return (
          <Link
            key={tab.value}
            href={getQueuePageHref(basePath, tab.value, month, 1, false, searchText)}
            className={[
              "min-h-14 rounded-lg px-3 py-2 text-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7f1d1d] focus-visible:ring-offset-2",
              isActive
                ? tab.value === "open"
                  ? "bg-blue-900 text-white shadow-sm"
                  : "bg-green-800 text-white shadow-sm"
                : tab.value === "open"
                  ? "bg-blue-100 text-blue-900 hover:bg-blue-200"
                  : "bg-green-100 text-green-900 hover:bg-green-200",
            ].join(" ")}
          >
            <div className="text-sm font-bold">{tab.label}</div>
            <div
              className={
                isActive
                  ? tab.value === "open"
                    ? "text-[11px] text-blue-100"
                    : "text-[11px] text-green-100"
                  : tab.value === "open"
                    ? "text-[11px] text-blue-700"
                    : "text-[11px] text-green-700"
              }
            >
              {tab.hint}
            </div>
          </Link>
        );
      })}
    </div>
  );
}

function QueueSearchForm({
  basePath,
  queueMode,
  month,
  showAll,
  searchText,
}: {
  basePath: string;
  queueMode: QueueMode;
  month: string;
  showAll: boolean;
  searchText: string;
}) {
  const clearHref = getQueuePageHref(basePath, queueMode, month, 1, showAll);

  return (
    <form action={withAppBasePath(basePath)} className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-2">
      <input type="hidden" name="queue" value={queueMode} />
      <input type="hidden" name="month" value={month} />
      <input type="hidden" name="page" value="1" />
      {showAll ? <input type="hidden" name="all" value="1" /> : null}
      <label className="mb-1 block text-[11px] font-bold text-slate-500">
        Search JR
      </label>
      <div className="flex min-w-0 gap-2">
        <input
          name="q"
          defaultValue={searchText}
          placeholder="JR No, machine, requester"
          className="h-11 min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-[#111827] outline-none placeholder:text-slate-500 focus:border-[#7f1d1d]"
        />
        <button
          type="submit"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-[#7f1d1d] text-white hover:bg-[#991b1b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7f1d1d] focus-visible:ring-offset-2"
          title="Search JR"
        >
          <Search size={17} />
        </button>
      </div>
      {searchText ? (
        <Link
          href={clearHref}
          className="mt-2 inline-flex h-11 items-center rounded-md border border-slate-300 bg-white px-3 text-xs font-bold text-slate-600 hover:bg-slate-100"
        >
          Clear search
        </Link>
      ) : null}
    </form>
  );
}

function QueuePager({
  basePath,
  queueMode,
  month,
  page,
  totalPages,
  total,
  showAll,
  searchText,
}: {
  basePath: string;
  queueMode: QueueMode;
  month: string;
  page: number;
  totalPages: number;
  total: number;
  showAll: boolean;
  searchText: string;
}) {
  const safeTotalPages = Math.max(1, totalPages);
  const pages = getVisiblePages(page, safeTotalPages);

  if (total <= QUEUE_PAGE_SIZE) return null;

  return (
    <div className="mt-3 border-t border-slate-200 pt-3 text-xs font-semibold text-slate-600">
      <div className="mb-2 flex items-center justify-between gap-3">
        <div className="whitespace-nowrap">
          Page {page} / {safeTotalPages}
        </div>
        <div className="whitespace-nowrap text-[11px] text-slate-400">
          {total} items
        </div>
      </div>
      <div className="flex max-w-full items-center gap-1 overflow-x-auto pb-1">
        <QueuePageLink
          href={getQueuePageHref(basePath, queueMode, month, 1, showAll, searchText)}
          disabled={page <= 1}
        >
          {"<<"}
        </QueuePageLink>
        <QueuePageLink
          href={getQueuePageHref(basePath, queueMode, month, page - 1, showAll, searchText)}
          disabled={page <= 1}
        >
          {"<"}
        </QueuePageLink>
        {pages.map((item, index) =>
          item === "dots" ? (
            <span key={`dots-${index}`} className="px-1 text-slate-400">
              ...
            </span>
          ) : (
            <QueuePageLink
              key={item}
              href={getQueuePageHref(basePath, queueMode, month, item, showAll, searchText)}
              active={item === page}
            >
              {item}
            </QueuePageLink>
          ),
        )}
        <QueuePageLink
          href={getQueuePageHref(basePath, queueMode, month, page + 1, showAll, searchText)}
          disabled={page >= safeTotalPages}
        >
          {">"}
        </QueuePageLink>
        <QueuePageLink
          href={getQueuePageHref(basePath, queueMode, month, safeTotalPages, showAll, searchText)}
          disabled={page >= safeTotalPages}
        >
          {">>"}
        </QueuePageLink>
      </div>
    </div>
  );
}

function QueuePageLink({
  href,
  active = false,
  disabled = false,
  children,
}: {
  href: string;
  active?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  if (disabled) {
    return (
      <span className="flex h-8 min-w-8 shrink-0 cursor-not-allowed items-center justify-center rounded-md border border-slate-300 bg-white px-2 text-xs font-bold text-slate-400 opacity-50">
        {children}
      </span>
    );
  }

  return (
    <Link
      href={href}
      className={[
        "flex h-8 min-w-8 shrink-0 items-center justify-center rounded-md border px-2 text-xs font-bold",
        active
          ? "border-[#7f1d1d] bg-[#7f1d1d] text-white"
          : "border-slate-300 bg-white text-[#111827] hover:bg-red-50",
      ].join(" ")}
    >
      {children}
    </Link>
  );
}

function EmptyState() {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-14 text-center">
      <FileText className="mx-auto mb-3 text-slate-400" size={38} />
      <div className="font-semibold text-[#111827]">
        ยังไม่มีงานช่างที่มอบหมายถึงคุณ
      </div>
      <p className="mt-1 text-sm text-slate-500">
        เมื่อมีการมอบหมายงานจากหน้า Assign รายการจะมาแสดงที่นี่
      </p>
    </div>
  );
}

async function getTechnicianTasks(
  user: SessionUser,
  isAdmin: boolean,
  queueMode: QueueMode,
  monthRange: { startDate: string; endDate: string } | null,
  searchText: string,
) {
  await ensureJrAssignTable();

  const startDate = monthRange?.startDate ?? "1900-01-01";
  const endDate = monthRange?.endDate ?? "9999-12-31";
  const searchLike = `%${searchText}%`;
  const userIdentityValues = getUserIdentityValues(user);
  const safeIdentityValues =
    userIdentityValues.length > 0
      ? userIdentityValues
      : ["__NO_MATCHING_USER_IDENTITY__"];

  const query = Prisma.sql`
    SELECT TOP (100)
      CONVERT(varchar(30), a.jr_asg_id) AS jr_asg_id,
      a.jr_asg_unit,
      a.jr_asg_emp_no,
      a.jr_asg_emp_name,
      a.jr_asg_status,
      CONVERT(varchar(16), a.jr_asg_accept_dt, 120) AS jr_asg_accept_dt,
      assignment_log.assigned_by_id,
      assignment_log.assigned_by_name,
      CONVERT(varchar(30), r.jr_req_id) AS jr_req_id,
      r.jr_req_no,
      r.jr_req_status,
      COALESCE(s.jr_status_name, r.jr_req_status) AS jr_status_name,
      s.jr_status_color,
      r.jr_req_emp_no,
      r.jr_req_emp_name,
      r.jr_req_dept,
      r.jr_req_cc,
      r.jr_req_work_type,
      r.jr_req_mc_code,
      r.jr_req_rank,
      r.jr_req_detail,
      r.jr_req_op_status,
      CONVERT(varchar(16), r.jr_req_cr_dt, 120) AS jr_req_cr_dt,
      COALESCE((
        SELECT
          CONVERT(varchar(30), att.jr_attach_id) AS id,
          att.jr_attach_org_name AS name,
          att.jr_attach_type AS type,
          CONVERT(varchar(30), att.jr_attach_size) AS size
        FROM dbo.jr_attach att
        WHERE att.jr_attach_req_id = r.jr_req_id
        ORDER BY att.jr_attach_id ASC
        FOR JSON PATH
      ), '[]') AS attachments_json
    FROM dbo.jr_assign a
    JOIN dbo.jr_req r
      ON r.jr_req_id = a.jr_asg_req_id
    LEFT JOIN dbo.jr_status s
      ON s.jr_status_code = r.jr_req_status
    OUTER APPLY (
      SELECT TOP (1)
        COALESCE(l.jr_log_by, a.jr_asg_cr_by) AS assigned_by_id,
        NULLIF(LTRIM(RTRIM(CONCAT(
          COALESCE(dispatcher.emp_th_firstname, dispatcher.emp_en_firstname, ''),
          ' ',
          COALESCE(dispatcher.emp_th_lastname, dispatcher.emp_en_lastname, '')
        ))), '') AS assigned_by_name
      FROM dbo.jr_log l
      LEFT JOIN dbo.emp_mstr dispatcher
        ON dispatcher.emp_person_num = l.jr_log_by
        OR dispatcher.emp_scg_emp_id = l.jr_log_by
        OR dispatcher.emp_user_id = l.jr_log_by
        OR dispatcher.emp_email_bus = l.jr_log_by
      WHERE l.jr_log_req_id = a.jr_asg_req_id
        AND l.jr_log_action = ${"ASSIGN"}
        AND l.jr_log_remark LIKE CONCAT(${"%"}, a.jr_asg_unit, ${":"}, a.jr_asg_emp_no, ${"%"})
      ORDER BY l.jr_log_dt DESC, l.jr_log_id DESC
    ) assignment_log
    WHERE (
      ${isAdmin ? 1 : 0} = 1
      OR a.jr_asg_emp_no IN (${Prisma.join(safeIdentityValues)})
      OR REPLACE(a.jr_asg_emp_no, '-', '') IN (${Prisma.join(safeIdentityValues)})
      OR a.jr_asg_email IN (${Prisma.join(safeIdentityValues)})
      OR EXISTS (
        SELECT 1
        FROM dbo.emp_mstr emp
        WHERE (
          emp.emp_person_num = a.jr_asg_emp_no
          OR emp.emp_scg_emp_id = a.jr_asg_emp_no
          OR emp.emp_user_id = a.jr_asg_emp_no
          OR emp.emp_email_bus = a.jr_asg_email
        )
        AND (
          emp.emp_person_num IN (${Prisma.join(safeIdentityValues)})
          OR emp.emp_scg_emp_id IN (${Prisma.join(safeIdentityValues)})
          OR emp.emp_user_id IN (${Prisma.join(safeIdentityValues)})
          OR emp.emp_email_bus IN (${Prisma.join(safeIdentityValues)})
          OR REPLACE(emp.emp_person_num, '-', '') IN (${Prisma.join(safeIdentityValues)})
          OR REPLACE(emp.emp_scg_emp_id, '-', '') IN (${Prisma.join(safeIdentityValues)})
        )
      )
    )
    AND ISNULL(r.jr_req_is_active, 1) = 1
    AND (
      ${monthRange ? 1 : 0} = 0
      OR (
        r.jr_req_cr_dt >= ${startDate}
        AND r.jr_req_cr_dt < ${endDate}
      )
    )
    AND (
      (
        ${queueMode === "open" ? 1 : 0} = 1
        AND a.jr_asg_status = ${"ASSIGNED"}
      )
      OR (
        ${queueMode === "done" ? 1 : 0} = 1
        AND (
          a.jr_asg_status = ${"ACCEPTED"}
          OR r.jr_req_status IN (${"IN_PROGRESS"}, ${"CLOSED"})
        )
      )
    )
    AND (
      ${searchText ? 1 : 0} = 0
      OR r.jr_req_no LIKE ${searchLike}
      OR r.jr_req_mc_code LIKE ${searchLike}
      OR r.jr_req_emp_name LIKE ${searchLike}
      OR r.jr_req_emp_no LIKE ${searchLike}
      OR r.jr_req_detail LIKE ${searchLike}
      OR a.jr_asg_unit LIKE ${searchLike}
    )
    ORDER BY
      CASE a.jr_asg_status WHEN 'ASSIGNED' THEN 1 ELSE 2 END,
      a.jr_asg_upd_dt DESC,
      a.jr_asg_id DESC
  `;

  return prisma.$queryRaw<TechnicianTaskRow[]>(query);
}

function getUserIdentityValues(user: SessionUser) {
  return Array.from(
    new Set(
      [user.id, user.username, user.email]
        .flatMap((value) => {
          const trimmed = value?.trim();
          if (!trimmed) return [];
          const normalizedEmployeeNo = trimmed.replace(/-/g, "");
          return [trimmed, trimmed.toUpperCase(), normalizedEmployeeNo];
        })
        .filter(Boolean),
    ),
  );
}

function parseTaskAttachments(value: string | null) {
  if (!value) return [];

  try {
    return JSON.parse(value) as TaskAttachment[];
  } catch {
    return [];
  }
}

function formatFileSize(size: string) {
  const value = Number(size);

  if (!Number.isFinite(value) || value <= 0) {
    return "-";
  }

  if (value < 1024 * 1024) {
    return `${(value / 1024).toFixed(1)} KB`;
  }

  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}

function getValue(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }

  return value ?? "";
}

function getPositiveInt(value: string, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function normalizeQueueMode(value: string): QueueMode {
  return value === "done" ? "done" : "open";
}

function normalizeMonth(value: string) {
  if (/^\d{4}-\d{2}$/.test(value)) {
    return value;
  }

  return getBangkokMonthKey();
}

function normalizeSearch(value: string) {
  return value.replace(/\s+/g, " ").trim().slice(0, 100);
}

function getMonthRange(monthKey: string) {
  return {
    startDate: `${monthKey}-01`,
    endDate: `${shiftMonth(monthKey, 1)}-01`,
  };
}

function shiftMonth(monthKey: string, offset: number) {
  const [yearText, monthText] = monthKey.split("-");
  const date = new Date(Number(yearText), Number(monthText) - 1 + offset, 1);

  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

function getBangkokMonthKey() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const year = parts.find((part) => part.type === "year")?.value ?? "2026";
  const month = parts.find((part) => part.type === "month")?.value ?? "01";

  return `${year}-${month}`;
}

function pad2(value: number) {
  return value.toString().padStart(2, "0");
}

function paginate<T>(items: T[], requestedPage: number, pageSize: number) {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(Math.max(requestedPage, 1), totalPages);
  const start = (page - 1) * pageSize;

  return {
    page,
    totalPages,
    items: items.slice(start, start + pageSize),
  };
}

function getQueuePageHref(
  basePath: string,
  queueMode: QueueMode,
  month: string,
  page: number,
  showAll = false,
  searchText = "",
) {
  const params = new URLSearchParams({
    queue: queueMode,
    month,
    page: page.toString(),
  });

  if (showAll) {
    params.set("all", "1");
  }

  if (searchText) {
    params.set("q", searchText);
  }

  return `${basePath}?${params.toString()}`;
}

function getTechnicianRoleCode(unitCode: string, teamCode: string) {
  if (!teamCode) return "";
  const prefix = unitCode === "M" ? "MTN" : unitCode;

  return `${prefix}_${teamCode}`;
}

function getCmmsUrl() {
  return (
    process.env.CMMS_BASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_CMMS_BASE_URL?.trim() ||
    "https://smartappce03.scgceramics.com/cmmsadmin2025/"
  );
}

function formatPersonDisplay(
  name: string | null | undefined,
  fallback: string | null | undefined = "",
) {
  const cleanName = name?.trim();
  if (cleanName) return cleanName;

  return fallback?.trim() || "-";
}

function getVisiblePages(page: number, totalPages: number) {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const pages = new Set<number>([1, totalPages]);
  const start = Math.max(2, page - 1);
  const end = Math.min(totalPages - 1, page + 1);

  for (let item = start; item <= end; item += 1) {
    pages.add(item);
  }

  const sortedPages = Array.from(pages).sort((a, b) => a - b);
  const result: Array<number | "dots"> = [];

  for (const item of sortedPages) {
    const previous = result[result.length - 1];

    if (typeof previous === "number" && item - previous > 1) {
      result.push("dots");
    }

    result.push(item);
  }

  return result;
}

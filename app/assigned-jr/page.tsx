import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  BadgeCheck,
  CheckCircle2,
  Clock3,
  Download,
  Eye,
  FileText,
  RotateCcw,
  Search,
  XCircle,
} from "lucide-react";
import AppSidebar from "@/components/app-sidebar";
import AssignmentDetailEditor from "@/components/assignment-detail-editor";
import AssignmentProblemCodeEditor from "@/components/assignment-problem-code-editor";
import AssignmentDecisionActions from "@/components/assignment-decision-actions";
import AssignmentPanel from "@/components/assignment-panel";
import CenterTransferForm from "@/components/center-transfer-form";
import PageSectionNavigator, { type PageSectionNavigatorItem } from "@/components/page-section-navigator";
import RouteMonthPicker from "@/components/route-month-picker";
import UserIdentityBlock from "@/components/user-identity-block";
import { prisma } from "@/lib/db";
import { sendOverdueCenterAdminNotifications } from "@/lib/jr-email";
import { ensureJrCenterTransferTable } from "@/lib/jr-center-transfer";
import { ensureJrAssignTable, getJrAssignments } from "@/lib/jr-assignment";
import {
  getCenterPlantCodeFromRoles,
  getCenterTeamCodeFromRoles,
  getCenterUnitCodeFromRoles,
  getUserRoleAccess,
  hasGlobalCenterUnitRole,
  hasDispatcherRoleCode,
} from "@/lib/roles";
import { verifySessionToken, type SessionUser } from "@/lib/session";
import { withAppBasePath } from "@/lib/app-paths";

type AssignedJrPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

type QueueMode = "open" | "done";

const QUEUE_PAGE_SIZE = 5;

type JrAssignListRow = {
  jr_req_id: string;
  jr_req_no: string;
  jr_req_status: string | null;
  jr_status_name: string | null;
  jr_status_color: string | null;
  jr_req_work_type: string | null;
  jr_req_mc_code: string | null;
  jr_req_emp_name: string | null;
  jr_req_cr_dt: string;
  assigned_technicians: string | null;
  rejected_units: string | null;
  rejected_remark: string | null;
  center_transfer_unit: string | null;
};

type JrAssignDetailRow = JrAssignListRow & {
  jr_req_need_dt: string | null;
  jr_req_emp_no: string | null;
  jr_req_emp_email: string | null;
  jr_req_dept: string | null;
  jr_req_cc: string | null;
  jr_req_rank: string | null;
  jr_req_pbm_code: string | null;
  jr_req_pbm_detail: string | null;
  jr_req_detail: string | null;
  jr_req_op_status: string | null;
};

type JrApproverStampRow = {
  jr_appr_seq: number;
  jr_appr_emp_no: string | null;
  jr_appr_name: string | null;
  jr_appr_status: string | null;
  jr_appr_dt: string | null;
};

type AttachmentRow = {
  jr_attach_id: string;
  jr_attach_org_name: string | null;
  jr_attach_type: string | null;
  jr_attach_size: string;
};

export default async function AssignedJrPage({
  searchParams,
}: AssignedJrPageProps) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) redirect("/login");

  const user = await verifySessionToken(token);
  const { isAdmin, roleCodes: userRoleCodes } = await getUserRoleAccess(user);

  if (!isAdmin && !hasDispatcherRoleCode(userRoleCodes)) {
    redirect("/main?accessDenied=assignment");
  }

  const defaultAssignmentTeam = getCenterTeamCodeFromRoles(userRoleCodes, user.plantCode);
  const centerPlantCode = getCenterPlantCodeFromRoles(userRoleCodes, user.plantCode);
  const centerUnitCode = getCenterUnitCodeFromRoles(userRoleCodes);
  const hasGlobalCenterUnit = centerUnitCode
    ? hasGlobalCenterUnitRole(userRoleCodes, centerUnitCode)
    : false;
  const params = (await searchParams) ?? {};
  const selectedJrId = getValue(params.jrId);
  const assigned = getValue(params.assigned) === "1";
  const recalled = getValue(params.recalled) === "1";
  const revised = getValue(params.revised) === "1";
  const rejected = getValue(params.rejected) === "1";
  const error = getValue(params.error);
  const queueMode = normalizeQueueMode(getValue(params.queue));
  const queuePage = getPositiveInt(getValue(params.page), 1);
  const showAllQueue = getValue(params.all) === "1";
  const searchText = normalizeSearch(getValue(params.q));
  const month = normalizeMonth(getValue(params.month));
  const monthRange = showAllQueue ? null : getMonthRange(month);
  await sendOverdueCenterAdminNotifications().catch((error) => {
    console.error("[mail] overdue Center admin notification failed", error);
  });
  await ensureJrCenterTransferTable();
  const jrRows = await getAssignableJrRows(
    user,
    isAdmin,
    centerPlantCode,
    centerUnitCode,
    hasGlobalCenterUnit,
    queueMode,
    searchText ? null : monthRange,
    searchText,
  );
  const queuePageInfo = paginate(jrRows, queuePage, QUEUE_PAGE_SIZE);
  const selectedRowInPage = queuePageInfo.items.find(
    (row) => row.jr_req_id === selectedJrId,
  );
  const activeJrId =
    selectedRowInPage?.jr_req_id || queuePageInfo.items[0]?.jr_req_id || "";
  const detailData = activeJrId
    ? await Promise.all([
        getJrDetail(activeJrId, isAdmin, centerPlantCode, centerUnitCode, hasGlobalCenterUnit),
        getApproverStamps(activeJrId),
        getAttachments(activeJrId),
        getJrAssignments(activeJrId),
      ])
    : null;
  const detail = detailData?.[0] ?? null;
  const approvers = detailData?.[1] ?? [];
  const attachments = detailData?.[2] ?? [];
  const assignments = detailData?.[3] ?? [];
  const rejectedAssignments = assignments.filter(
    (assignment) => assignment.jr_asg_status === "REJECTED",
  );
  const nonRecalledAssignments = assignments.filter(
    (assignment) => assignment.jr_asg_status !== "RECALLED",
  );
  const visibleAssignments = rejectedAssignments.length > 0
    ? nonRecalledAssignments
    : nonRecalledAssignments.filter((assignment) => assignment.jr_asg_status !== "REJECTED");
  const waitAssignCount = jrRows.filter((row) =>
    ["WAIT_ASSIGN", "APPROVED", "TEC_REJECT"].includes(row.jr_req_status || ""),
  ).length;
  const assignedCount = jrRows.filter((row) =>
    ["WAIT_ACCEPT", "ASSIGNED", "ACCEPTED", "IN_PROGRESS", "CLOSED"].includes(
      row.jr_req_status || "",
    ),
  ).length;

  return (
    <main className="flex min-h-screen bg-[#0f1115] text-[#111827]">
      <AppSidebar active="assigned" />

      <section className="min-w-0 flex-1 bg-[#f4f4f5] px-4 py-4 sm:px-6 sm:py-6 xl:px-8">
        <header className="mb-5 rounded-xl border border-slate-800 bg-[#181b22] p-5 shadow-xl">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-red-300">งานสำหรับผู้จ่ายงาน</p>
              <h1 className="mt-1 text-2xl font-bold text-white">มอบหมายงาน</h1>
              <p className="mt-2 text-sm leading-6 text-slate-300">
                ตรวจสอบ JR ที่อนุมัติแล้ว เลือกหน่วยงาน ทีม และพนักงานผู้รับผิดชอบ
              </p>
            </div>
            <UserIdentityBlock
              name={user.name as string}
              username={user.username as string}
              department={user.department}
              plantCode={user.plantCode}
              role="dispatcher"
            />
          </div>
        </header>

        {assigned ? (
          <div className="mb-5 flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-semibold text-green-800">
            <CheckCircle2 size={18} />
            มอบหมายงานเรียบร้อยแล้ว และส่งเมลแจ้งผู้รับผิดชอบตามที่เลือก
          </div>
        ) : null}
        {recalled ? (
          <div className="mb-5 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
            <RotateCcw size={18} />
            ดึงงานกลับเรียบร้อยแล้ว กรุณาเลือกช่างและมอบหมายงานใหม่
          </div>
        ) : null}
        {revised || rejected ? (
          <div className="mb-5 flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-semibold text-green-800">
            <CheckCircle2 size={18} />
            {revised
              ? "ส่ง JR กลับให้ User แก้ไขเรียบร้อยแล้ว และส่งอีเมลแจ้งผู้แจ้งงานแล้ว"
              : "Reject JR เรียบร้อยแล้ว และส่งอีเมลแจ้งผู้แจ้งงานแล้ว"}
          </div>
        ) : null}
        {error ? (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
            มอบหมายงานไม่สำเร็จ: {error}
          </div>
        ) : null}

        <div className="mb-5 grid gap-3 sm:grid-cols-3">
          <SummaryCard label="รอมอบหมาย" value={waitAssignCount} />
          <SummaryCard label="มอบหมายแล้ว" value={assignedCount} />
          <SummaryCard label="ทั้งหมด" value={jrRows.length} dark />
        </div>

        {jrRows.length === 0 ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <RouteMonthPicker
                basePath="/assigned-jr"
                month={month}
                preserve={{ queue: queueMode, q: searchText }}
              />
              <QueueTabs basePath="/assigned-jr" active={queueMode} month={month} searchText={searchText} />
              <QueueSearchForm
                basePath="/assigned-jr"
                queueMode={queueMode}
                month={month}
                showAll={showAllQueue}
                searchText={searchText}
              />
            </div>
            <EmptyState />
          </div>
        ) : (
          <div className="grid min-w-0 gap-5 xl:grid-cols-[280px_minmax(0,1fr)] 2xl:grid-cols-[280px_minmax(0,1fr)_320px]">
            <JrQueueList
              rows={queuePageInfo.items}
              activeJrId={activeJrId}
              queueMode={queueMode}
              month={month}
              page={queuePageInfo.page}
              totalPages={queuePageInfo.totalPages}
              total={jrRows.length}
              showAll={showAllQueue}
              searchText={searchText}
            />

            <section className="min-w-0 space-y-5">
              {detail ? (
                <>
                  <PageSectionNavigator
                    title="สถานะหน้า Center"
                    items={getCenterNavigatorItems({
                      status: detail.jr_req_status,
                      attachmentCount: attachments.length,
                      approverCount: approvers.length,
                      assignmentCount: visibleAssignments.length,
                      hasRejectedTechnician: rejectedAssignments.length > 0,
                    })}
                  />
                  {rejectedAssignments.length > 0 ? (
                    <TechnicianRejectNotice assignments={rejectedAssignments} />
                  ) : null}
                  <JrPreviewCard detail={detail} attachments={attachments} assignments={visibleAssignments} />
                  <div id="center-section-decision" className="scroll-mt-28">
                    <AssignmentDecisionActions
                      jrId={detail.jr_req_id}
                      status={detail.jr_req_status}
                    />
                  </div>
                  <div id="center-section-assignment" className="scroll-mt-28">
                    {(isAdmin || centerUnitCode) ? (
                      <CenterTransferForm action={withAppBasePath("/api/jr-center-transfers")} jrId={detail.jr_req_id} sourcePlantCode={detail.jr_req_no.split("-")[0] || user.plantCode || "NKIE"} currentUnit={isAdmin ? null : centerUnitCode} />
                    ) : null}
                    <AssignmentPanel
                      key={getAssignmentPanelKey(detail.jr_req_id, visibleAssignments)}
                      jrId={detail.jr_req_id}
                      defaultTeamCode={defaultAssignmentTeam}
                      allowAllTeams={isAdmin || hasGlobalCenterUnit}
                      allowedUnits={isAdmin ? undefined : centerUnitCode ? [centerUnitCode] : []}
                      initialAssignments={visibleAssignments.map((assignment) => ({
                        id: assignment.jr_asg_id,
                        unit: assignment.jr_asg_unit,
                        teamCode: assignment.jr_asg_team_code,
                        empNo: assignment.jr_asg_emp_no,
                        empName: assignment.jr_asg_emp_name,
                        dept: assignment.jr_asg_dept,
                        costCenter: assignment.jr_asg_cc,
                        email: assignment.jr_asg_email,
                        status: assignment.jr_asg_status,
                        remark: assignment.jr_asg_remark,
                      }))}
                    />
                  </div>
                </>
              ) : (
                <EmptyState />
              )}
            </section>

            <aside className="space-y-5 xl:col-start-2 2xl:col-start-auto">
              <div id="center-section-approval" className="scroll-mt-28">
                <ApprovalTimeline stamps={approvers} />
              </div>
            </aside>
          </div>
        )}
      </section>
    </main>
  );
}

function JrQueueList({
  rows,
  activeJrId,
  queueMode,
  month,
  page,
  totalPages,
  total,
  showAll,
  searchText,
}: {
  rows: JrAssignListRow[];
  activeJrId: string;
  queueMode: QueueMode;
  month: string;
  page: number;
  totalPages: number;
  total: number;
  showAll: boolean;
  searchText: string;
}) {
  return (
    <aside className="self-start rounded-xl border border-slate-200 bg-white p-4 shadow-sm xl:sticky xl:top-6">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="text-sm font-bold text-[#7f1d1d]">
          คิวงานที่อนุมัติแล้ว
        </div>
        <Link
          href={getQueuePageHref("/assigned-jr", queueMode, month, 1, !showAll, searchText)}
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
          basePath="/assigned-jr"
          month={month}
          preserve={{ queue: queueMode, q: searchText }}
        />
      </div>
      <QueueTabs basePath="/assigned-jr" active={queueMode} month={month} searchText={searchText} compact />
      <QueueSearchForm
        basePath="/assigned-jr"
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
        {rows.map((row) => (
          <JrQueueItem
            key={row.jr_req_id}
            row={row}
            activeJrId={activeJrId}
            queueMode={queueMode}
            month={month}
            page={page}
            showAll={showAll}
            searchText={searchText}
          />
        ))}
      </div>
      <QueuePager
        basePath="/assigned-jr"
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

function JrQueueItem({
  row,
  activeJrId,
  queueMode,
  month,
  page,
  showAll,
  searchText,
}: {
  row: JrAssignListRow;
  activeJrId: string;
  queueMode: QueueMode;
  month: string;
  page: number;
  showAll: boolean;
  searchText: string;
}) {
  const statusView = getAssignmentStatusView(row.jr_req_status, row.jr_status_name);
  const hasRejectedTechnician = Boolean(row.rejected_units);
  const hasPendingCenterTransfer = Boolean(row.center_transfer_unit);
  const isWaitingForTechnician = row.jr_req_status === "WAIT_ACCEPT" || row.jr_req_status === "ASSIGNED";
  const isTechnicianAccepted = ["ACCEPTED", "IN_PROGRESS", "CLOSED"].includes(row.jr_req_status || "");
  const technicianNames = row.assigned_technicians?.split(", ").filter(Boolean) ?? [];
  const technicianBadgeLabel = technicianNames[0]
    ? `${technicianNames[0]}${technicianNames.length > 1 ? ` +${technicianNames.length - 1}` : ""}`
    : statusView.label;
  const isSelectedDark =
    row.jr_req_id === activeJrId &&
    !hasRejectedTechnician;

  return (
    <Link
      href={`${getQueuePageHref("/assigned-jr", queueMode, month, page, showAll, searchText)}&jrId=${encodeURIComponent(row.jr_req_id)}`}
      className={[
        "block rounded-lg border p-3 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7f1d1d] focus-visible:ring-offset-2",
        row.jr_req_id === activeJrId
          ? hasRejectedTechnician
            ? "border-red-400 bg-red-50"
            : row.jr_req_status === "WAIT_ASSIGN" || row.jr_req_status === "APPROVED" || row.jr_req_status === "TEC_REJECT"
              ? "border-blue-800 bg-blue-800 text-white"
              : isWaitingForTechnician
                ? "border-amber-800 bg-amber-800 text-white"
                : isTechnicianAccepted
                  ? "border-green-800 bg-green-800 text-white"
              : "border-[#7f1d1d] bg-red-50"
          : hasRejectedTechnician
          ? "border-red-200 bg-red-50/80 hover:border-red-400 hover:bg-red-50"
          : hasPendingCenterTransfer
          ? "border-amber-300 bg-amber-50 hover:border-amber-500 hover:bg-amber-100"
          : row.jr_req_status === "WAIT_ASSIGN" || row.jr_req_status === "APPROVED" || row.jr_req_status === "TEC_REJECT"
          ? "border-blue-200 bg-blue-50 hover:border-blue-400 hover:bg-blue-100"
          : isWaitingForTechnician
            ? "border-amber-200 bg-amber-50 hover:border-amber-400 hover:bg-amber-100"
            : isTechnicianAccepted
              ? "border-green-200 bg-green-50 hover:border-green-400 hover:bg-green-100"
          : "border-slate-200 bg-slate-50 hover:border-[#7f1d1d]/50 hover:bg-white",
      ].join(" ")}
    >
      {hasPendingCenterTransfer ? (
        <div className="mb-2 flex items-center gap-2 rounded-md border border-amber-200 bg-white/80 px-2 py-1.5 text-[11px] font-bold text-amber-900">
          <Clock3 size={14} className="shrink-0" />
          ส่งมอบให้ {row.center_transfer_unit} แล้ว · รอดำเนินการ
        </div>
      ) : null}
      {hasRejectedTechnician ? (
        <div className="mb-2 flex items-start gap-2 rounded-md border border-red-200 bg-white/80 px-2 py-1.5 text-[11px] font-bold text-[#7f1d1d]">
          <XCircle size={14} className="mt-0.5 shrink-0" />
          <span className="min-w-0">
            ช่างไม่รับงาน {row.rejected_units}
            {row.rejected_remark ? (
              <span className="block truncate text-red-800">
                เหตุผล: {row.rejected_remark}
              </span>
            ) : null}
          </span>
        </div>
      ) : null}
      <div className={`font-bold ${isSelectedDark ? "text-white" : "text-[#111827]"}`}>{row.jr_req_no}</div>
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
          title={row.assigned_technicians || statusView.label}
          className={`max-w-[54%] shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${statusView.badgeClass}`}
        >
          <span className="block truncate whitespace-nowrap">{technicianBadgeLabel}</span>
        </span>
      </div>
    </Link>
  );
}

function TechnicianRejectNotice({
  assignments,
}: {
  assignments: Array<{
    jr_asg_unit: string;
    jr_asg_emp_no: string | null;
    jr_asg_emp_name: string | null;
    jr_asg_remark: string | null;
  }>;
}) {
  return (
    <section className="rounded-xl border-2 border-red-300 bg-red-50 p-4 shadow-sm">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-100 text-[#7f1d1d]">
          <XCircle size={22} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-extrabold text-[#7f1d1d]">
            ช่าง Reject งานกลับมา ต้องตรวจสอบและมอบหมายใหม่
          </div>
          <div className="mt-1 text-xs font-semibold leading-5 text-red-900">
            งานนี้มีหน่วยงานที่ช่างไม่รับงาน กรุณาตรวจสอบเหตุผลด้านล่างก่อนเลือกช่างใหม่
          </div>
          <div className="mt-3 grid gap-2">
            {assignments.map((assignment) => (
              <div
                key={`${assignment.jr_asg_unit}-${assignment.jr_asg_emp_no || assignment.jr_asg_emp_name || "reject"}`}
                className="rounded-lg border border-red-200 bg-white px-3 py-2 text-sm"
              >
                <div className="font-bold text-[#111827]">
                  {assignment.jr_asg_unit} · {formatPersonDisplay(assignment.jr_asg_emp_name, assignment.jr_asg_emp_no)}
                </div>
                <div className="mt-1 text-xs font-semibold text-red-800">
                  เหตุผล: {assignment.jr_asg_remark || "-"}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function getCenterNavigatorItems({
  status,
  attachmentCount,
  approverCount,
  assignmentCount,
  hasRejectedTechnician,
}: {
  status: string | null;
  attachmentCount: number;
  approverCount: number;
  assignmentCount: number;
  hasRejectedTechnician: boolean;
}): PageSectionNavigatorItem[] {
  const canDecide = status === "WAIT_ASSIGN" || status === "APPROVED" || status === "TEC_REJECT";
  const needsAssignment = status === "WAIT_ASSIGN" || status === "APPROVED" || status === "TEC_REJECT";

  return [
    {
      id: "center-section-detail",
      label: "รายละเอียด JR",
      status: "ready",
      hint: "ข้อมูลใบงานและไฟล์แนบ",
    },
    {
      id: "center-section-decision",
      label: "ส่งกลับ/Reject",
      status: canDecide ? "pending" : "ready",
      hint: canDecide ? "ยังสามารถส่งกลับแก้ไขหรือ Reject ได้" : "จ่ายงานแล้ว ต้องดึงกลับก่อนหากต้องแก้ไข",
    },
    {
      id: "center-section-assignment",
      label: "มอบหมายงาน",
      status: hasRejectedTechnician || (needsAssignment && assignmentCount === 0) ? "attention" : "ready",
      hint: hasRejectedTechnician ? "ช่าง Reject กลับมา ต้องมอบหมายใหม่" : "เลือกทีมและช่างผู้รับผิดชอบ",
    },
    {
      id: "center-section-approval",
      label: "ผู้อนุมัติ",
      status: approverCount > 0 ? "ready" : "pending",
      hint: `${approverCount} รายการอนุมัติ, ไฟล์แนบ ${attachmentCount} ไฟล์`,
    },
  ];
}

function JrPreviewCard({
  detail,
  attachments,
  assignments,
}: {
  detail: JrAssignDetailRow;
  attachments: AttachmentRow[];
  assignments: Awaited<ReturnType<typeof getJrAssignments>>;
}) {
  const statusView = getAssignmentStatusView(detail.jr_req_status, detail.jr_status_name);
  const activeAssignment = assignments.find((assignment) =>
    assignment.jr_asg_status === "ACCEPTED" || assignment.jr_asg_status === "ASSIGNED",
  );

  return (
    <section id="center-section-detail" className="scroll-mt-28 rounded-xl border border-slate-300 bg-white p-4 shadow-sm sm:p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b-2 border-[#111827] pb-4">
        <div>
          <p className="text-xs font-semibold text-[#7f1d1d]">รายละเอียดใบงาน</p>
          <h2 className="text-2xl font-bold text-[#111827]">
            {detail.jr_req_no}
          </h2>
        </div>
        <div className={`rounded-md px-4 py-2 text-right text-xs ${statusView.detailClass}`}>
          <div className="text-slate-400">{activeAssignment ? "ช่างผู้รับผิดชอบ" : "สถานะ"}</div>
          <div className="font-semibold">
            {activeAssignment
              ? formatPersonDisplay(activeAssignment.jr_asg_emp_name, activeAssignment.jr_asg_emp_no)
              : statusView.label}
          </div>
        </div>
      </div>

      <div className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
        <PreviewItem
          label="ชื่อผู้แจ้งงาน"
          value={`${formatPersonDisplay(detail.jr_req_emp_name, detail.jr_req_emp_no)}`.trim()}
        />
        <PreviewItem
          label="รหัสเครื่องจักร"
          value={detail.jr_req_mc_code || "-"}
        />
        <PreviewItem label="แผนก/หน่วยงาน" value={detail.jr_req_dept || "-"} />
        <PreviewItem label="Cost Center" value={detail.jr_req_cc || "-"} />
        <PreviewItem label="หน่วยงานผู้รับผิดชอบ" value={detail.jr_req_work_type || "-"} />
        <PreviewItem
          label="ระดับความเร่งด่วน"
          value={formatRanking(detail.jr_req_rank)}
        />
        <PreviewItem
          label="สถานะการดำเนินงาน"
          value={detail.jr_req_op_status || "-"}
        />
      </div>

      <AttachmentList attachments={attachments} />

      <div className="mt-4 flex justify-end">
        <Link
          href={`/preview-jr?jrId=${encodeURIComponent(detail.jr_req_id)}&from=center`}
          className="flex h-10 items-center gap-2 rounded-md border border-slate-300 bg-white px-4 text-sm font-bold text-[#111827] hover:bg-slate-100"
        >
          <Eye size={16} />
          ดูใบงาน JR
        </Link>
      </div>

      <AssignmentDetailEditor
        key={detail.jr_req_id}
        jrId={detail.jr_req_id}
        initialDetail={detail.jr_req_detail || ""}
        canEdit={canEditAssignmentDetail(detail.jr_req_status)}
      />
      <AssignmentProblemCodeEditor
        key={`${detail.jr_req_id}-${detail.jr_req_pbm_code || "empty"}`}
        jrId={detail.jr_req_id}
        initialCode={detail.jr_req_pbm_code || ""}
        initialDetail={detail.jr_req_pbm_detail || ""}
        canEdit={canEditAssignmentDetail(detail.jr_req_status)}
      />
    </section>
  );
}

function AttachmentList({ attachments }: { attachments: AttachmentRow[] }) {
  return (
    <div className="mt-5 rounded-md border border-slate-200 bg-slate-50 p-4">
      <div className="mb-2 text-sm font-semibold text-[#111827]">ไฟล์แนบ</div>
      {attachments.length > 0 ? (
        <div className="space-y-2">
          {attachments.map((attachment) => (
            <div
              key={attachment.jr_attach_id}
              className="grid gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm sm:grid-cols-[1fr_74px_74px]"
            >
              <div className="min-w-0">
                <div className="truncate font-semibold text-[#111827]">
                  {attachment.jr_attach_org_name || "-"}
                </div>
                <div className="mt-0.5 text-xs text-slate-500">
                  {attachment.jr_attach_type || "application/octet-stream"} /{" "}
                  {formatFileSize(attachment.jr_attach_size)}
                </div>
              </div>
              <a
                href={`${withAppBasePath("/api/attachments")}/${attachment.jr_attach_id}`}
                target="_blank"
                rel="noreferrer"
                className="flex h-8 items-center justify-center gap-1 rounded-md bg-[#111827] text-xs font-semibold text-white hover:bg-black"
              >
                <Eye size={14} />
                ดู
              </a>
              <a
                href={`${withAppBasePath("/api/attachments")}/${attachment.jr_attach_id}?download=1`}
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

function PreviewItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-b border-slate-200 pb-2">
      <div className="text-xs font-semibold text-slate-500">{label}</div>
      <div className="mt-1 font-semibold text-[#7f1d1d]">{value || "-"}</div>
    </div>
  );
}

function formatRanking(value: string | null) {
  const labels: Record<string, string> = {
    B1: "ภายในวันที่แจ้ง (B1)",
    B2: "ภายใน 7 วัน (B2)",
    P1: "ภายใน 15 วัน (P1)",
    P2: "ภายใน 30 วัน (P2)",
    P3: "ภายใน 90 วัน (P3)",
    E1: "ภายใน 120 วัน (E1)",
    E2: "ภายใน 180 วัน (E2)",
  };

  return value ? (labels[value] ?? value) : "-";
}

function canEditAssignmentDetail(status: string | null) {
  return status === "WAIT_ASSIGN" || status === "APPROVED" || status === "TEC_REJECT";
}

function ApprovalTimeline({ stamps }: { stamps: JrApproverStampRow[] }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-4 flex items-center gap-2">
        <BadgeCheck size={20} className="text-[#7f1d1d]" />
        <h2 className="text-sm font-bold text-[#111827]">
          ผู้อนุมัติที่ Stamp แล้ว
        </h2>
      </div>

      <div className="space-y-3">
        {stamps.map((stamp) => (
          <div
            key={stamp.jr_appr_seq}
            className="rounded-lg border border-green-200 bg-green-50/60 p-3"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={17} className="text-green-600" />
                <span className="text-xs font-bold text-green-700">
                  {stamp.jr_appr_status || "-"}
                </span>
              </div>
              <div className="flex items-center gap-1 text-[11px] text-slate-500">
                <Clock3 size={13} />
                {stamp.jr_appr_dt || "-"}
              </div>
            </div>
            <div className="mt-2 text-sm font-semibold text-[#111827]">
              {stamp.jr_appr_seq}. {formatPersonDisplay(stamp.jr_appr_name, stamp.jr_appr_emp_no)}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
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
    { value: "open", label: "รอมอบหมาย", hint: "งานที่ Center ต้องเลือกช่าง" },
    { value: "done", label: "มอบหมายแล้ว", hint: "รอช่างรับงาน หรือช่างรับงานแล้ว" },
  ];

  return (
    <div
      className={[
        "grid gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1",
        compact ? "mb-3 grid-cols-2" : "grid-cols-2",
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
        ยังไม่มี JR ที่พร้อมมอบหมายงาน
      </div>
      <p className="mt-1 text-sm text-slate-500">
        เมื่อ JR อนุมัติครบ สถานะ APPROVED จะมาแสดงในหน้านี้
      </p>
    </div>
  );
}

function getAssignmentStatusView(status: string | null, statusName: string | null) {
  if (status === "REJECTED") {
    return {
      label: "Reject",
      badgeClass: "bg-red-100 text-red-700",
      detailClass: "border border-red-800/50 bg-red-950 text-red-100",
    };
  }

  if (status === "WAIT_ACCEPT" || status === "ASSIGNED" || status === "ACCEPTED") {
    const technicianAccepted = status === "ACCEPTED";
    return {
      label: technicianAccepted ? "ช่างรับงานแล้ว" : "รอช่างรับงาน",
      badgeClass: technicianAccepted ? "bg-green-200 text-green-900" : "bg-amber-100 text-amber-900",
      detailClass: technicianAccepted
        ? "border border-green-800/50 bg-green-950 text-green-100"
        : "border border-amber-300 bg-amber-50 text-amber-950",
    };
  }

  if (status === "WAIT_ASSIGN" || status === "APPROVED" || status === "TEC_REJECT") {
    return {
      label: status === "TEC_REJECT" ? "Technician rejected" : "รอมอบหมายงาน",
      badgeClass: "bg-blue-100 text-blue-700",
      detailClass: "border border-blue-800/50 bg-blue-950 text-blue-100",
    };
  }

  return {
    label: statusName || status || "-",
    badgeClass: "bg-slate-100 text-slate-700",
    detailClass: "border border-slate-700 bg-[#111827] text-white",
  };
}

function getAssignmentPanelKey(jrId: string, assignments: Awaited<ReturnType<typeof getJrAssignments>>) {
  const assignmentKey = assignments
    .map((assignment) => [
      assignment.jr_asg_id,
      assignment.jr_asg_unit,
      assignment.jr_asg_team_code || "",
      assignment.jr_asg_emp_no || "",
      assignment.jr_asg_status || "",
    ].join(":"))
    .join("|");

  return `${jrId}:${assignmentKey}`;
}

async function getAssignableJrRows(
  user: SessionUser,
  isAdmin: boolean,
  centerPlantCode: string | null,
  centerUnitCode: string | null,
  hasGlobalCenterUnit: boolean,
  queueMode: QueueMode,
  monthRange: { startDate: string; endDate: string } | null,
  searchText: string,
) {
  await ensureJrAssignTable();
  const startDate = monthRange?.startDate ?? "1900-01-01";
  const endDate = monthRange?.endDate ?? "9999-12-31";
  const searchLike = `%${searchText}%`;
  const centerJrPrefix = centerPlantCode ? `${centerPlantCode}-%` : "__NO_CENTER_QUEUE__";

  return await prisma.$queryRaw<JrAssignListRow[]>`
    SELECT TOP (50)
      CONVERT(varchar(30), r.jr_req_id) AS jr_req_id,
      r.jr_req_no,
      r.jr_req_status,
      COALESCE(s.jr_status_name, r.jr_req_status) AS jr_status_name,
      s.jr_status_color,
      r.jr_req_work_type,
      r.jr_req_mc_code,
      r.jr_req_emp_name,
      CONVERT(varchar(16), r.jr_req_cr_dt, 120) AS jr_req_cr_dt,
      assignment_info.assigned_technicians,
      reject_info.rejected_units,
      reject_info.rejected_remark,
      center_transfer.jr_ctr_to_unit AS center_transfer_unit
    FROM dbo.jr_req r
    LEFT JOIN dbo.jr_status s
      ON s.jr_status_code = r.jr_req_status
    OUTER APPLY (
      SELECT NULLIF(
        STRING_AGG(COALESCE(NULLIF(a.jr_asg_emp_name, ''), a.jr_asg_emp_no), ', '),
        ''
      ) AS assigned_technicians
      FROM dbo.jr_assign a
      WHERE a.jr_asg_req_id = r.jr_req_id
        AND a.jr_asg_status IN (${"ASSIGNED"}, ${"ACCEPTED"})
    ) assignment_info
    OUTER APPLY (
      SELECT
        STRING_AGG(a.jr_asg_unit, ', ') AS rejected_units,
        (
          SELECT TOP (1) recent.jr_asg_remark
          FROM dbo.jr_assign recent
          WHERE recent.jr_asg_req_id = r.jr_req_id
            AND recent.jr_asg_status = ${"REJECTED"}
          ORDER BY recent.jr_asg_upd_dt DESC, recent.jr_asg_id DESC
        ) AS rejected_remark
      FROM dbo.jr_assign a
      WHERE a.jr_asg_req_id = r.jr_req_id
        AND a.jr_asg_status = ${"REJECTED"}
    ) reject_info
    OUTER APPLY (
      SELECT TOP (1) jr_ctr_to_unit
      FROM dbo.jr_center_transfer
      WHERE jr_ctr_req_id = r.jr_req_id
        AND jr_ctr_status = ${"PENDING"}
      ORDER BY jr_ctr_cr_dt DESC, jr_ctr_id DESC
    ) center_transfer
    WHERE (
      (
        ${queueMode === "open" ? 1 : 0} = 1
        AND r.jr_req_status IN (${"WAIT_ASSIGN"}, ${"APPROVED"}, ${"TEC_REJECT"})
      )
      OR (
        ${queueMode === "done" ? 1 : 0} = 1
        AND r.jr_req_status IN (${"WAIT_ACCEPT"}, ${"ASSIGNED"}, ${"ACCEPTED"}, ${"IN_PROGRESS"}, ${"CLOSED"})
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
        ${isAdmin ? 1 : 0} = 1
        OR (${centerUnitCode === "M" ? 1 : 0} = 1
          AND (${hasGlobalCenterUnit ? 1 : 0} = 1 OR r.jr_req_no LIKE ${centerJrPrefix})
          AND (
            COALESCE(NULLIF(r.jr_req_target_unit, ''), CASE WHEN ISNULL(r.jr_req_work_type, '') IN (${"UT"}, ${"ENG"}) THEN r.jr_req_work_type ELSE ${"M"} END) = ${"M"}
            OR EXISTS (
              SELECT 1 FROM dbo.jr_center_transfer ctr
              WHERE ctr.jr_ctr_req_id = r.jr_req_id
                AND ctr.jr_ctr_status = ${"RETURNED"}
            )
          ))
        OR (
          ${["UT", "ENG"].includes(centerUnitCode ?? "") ? 1 : 0} = 1
          AND (${hasGlobalCenterUnit ? 1 : 0} = 1 OR r.jr_req_no LIKE ${centerJrPrefix})
          AND (
            EXISTS (
              SELECT 1 FROM dbo.jr_center_transfer ctr
              WHERE ctr.jr_ctr_req_id = r.jr_req_id
                AND ctr.jr_ctr_status = ${"PENDING"}
                AND (${hasGlobalCenterUnit ? 1 : 0} = 1 OR ctr.jr_ctr_team_code = ${centerPlantCode || "__NO_CENTER_QUEUE__"})
                AND ctr.jr_ctr_to_unit = ${centerUnitCode || "__NO_CENTER_QUEUE__"}
            )
            OR r.jr_req_target_unit = ${centerUnitCode || "__NO_CENTER_QUEUE__"}
            OR r.jr_req_work_type = ${centerUnitCode || "__NO_CENTER_QUEUE__"}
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
      )
    ORDER BY
      CASE r.jr_req_status
        WHEN 'WAIT_ASSIGN' THEN 1
        WHEN 'TEC_REJECT' THEN 1
        WHEN 'APPROVED' THEN 2
        WHEN 'WAIT_ACCEPT' THEN 3
        WHEN 'ASSIGNED' THEN 3
        WHEN 'ACCEPTED' THEN 4
        WHEN 'IN_PROGRESS' THEN 5
        WHEN 'CLOSED' THEN 6
        ELSE 9
      END,
      r.jr_req_upd_dt DESC,
      r.jr_req_id DESC
  `;
}

async function getJrDetail(jrId: string, isAdmin: boolean, centerPlantCode: string | null, centerUnitCode: string | null, hasGlobalCenterUnit: boolean) {
  const centerJrPrefix = centerPlantCode ? `${centerPlantCode}-%` : "__NO_CENTER_QUEUE__";

  const rows = await prisma.$queryRaw<JrAssignDetailRow[]>`
    SELECT TOP (1)
      CONVERT(varchar(30), r.jr_req_id) AS jr_req_id,
      r.jr_req_no,
      r.jr_req_status,
      COALESCE(s.jr_status_name, r.jr_req_status) AS jr_status_name,
      s.jr_status_color,
      r.jr_req_work_type,
      r.jr_req_mc_code,
      r.jr_req_emp_name,
      r.jr_req_emp_no,
      requester.emp_email_bus AS jr_req_emp_email,
      r.jr_req_dept,
      r.jr_req_cc,
      r.jr_req_rank,
      r.jr_req_pbm_code,
      r.jr_req_pbm_detail,
      r.jr_req_detail,
      r.jr_req_op_status,
      CONVERT(varchar(10), r.jr_req_need_dt, 23) AS jr_req_need_dt,
      CONVERT(varchar(16), r.jr_req_cr_dt, 120) AS jr_req_cr_dt
    FROM dbo.jr_req r
    LEFT JOIN dbo.jr_status s
      ON s.jr_status_code = r.jr_req_status
    LEFT JOIN dbo.emp_mstr requester
      ON requester.emp_person_num = r.jr_req_emp_no
      OR requester.emp_user_id = r.jr_req_emp_no
    WHERE r.jr_req_id = ${jrId}
      AND ISNULL(r.jr_req_is_active, 1) = 1
      AND r.jr_req_status IN (
        ${"WAIT_ASSIGN"},
        ${"WAIT_ACCEPT"},
        ${"APPROVED"},
        ${"ASSIGNED"},
        ${"ACCEPTED"},
        ${"TEC_REJECT"},
        ${"IN_PROGRESS"},
        ${"CLOSED"}
      )
      AND (
        ${isAdmin ? 1 : 0} = 1
        OR (${centerUnitCode === "M" ? 1 : 0} = 1
          AND (${hasGlobalCenterUnit ? 1 : 0} = 1 OR r.jr_req_no LIKE ${centerJrPrefix})
          AND (
            COALESCE(NULLIF(r.jr_req_target_unit, ''), CASE WHEN ISNULL(r.jr_req_work_type, '') IN (${"UT"}, ${"ENG"}) THEN r.jr_req_work_type ELSE ${"M"} END) = ${"M"}
            OR EXISTS (
              SELECT 1 FROM dbo.jr_center_transfer ctr
              WHERE ctr.jr_ctr_req_id = r.jr_req_id
                AND ctr.jr_ctr_status = ${"RETURNED"}
            )
          ))
        OR (
          ${["UT", "ENG"].includes(centerUnitCode ?? "") ? 1 : 0} = 1
          AND (${hasGlobalCenterUnit ? 1 : 0} = 1 OR r.jr_req_no LIKE ${centerJrPrefix})
          AND (
            EXISTS (
              SELECT 1 FROM dbo.jr_center_transfer ctr
              WHERE ctr.jr_ctr_req_id = r.jr_req_id
                AND ctr.jr_ctr_status = ${"PENDING"}
                AND (${hasGlobalCenterUnit ? 1 : 0} = 1 OR ctr.jr_ctr_team_code = ${centerPlantCode || "__NO_CENTER_QUEUE__"})
                AND ctr.jr_ctr_to_unit = ${centerUnitCode || "__NO_CENTER_QUEUE__"}
            )
            OR r.jr_req_target_unit = ${centerUnitCode || "__NO_CENTER_QUEUE__"}
            OR r.jr_req_work_type = ${centerUnitCode || "__NO_CENTER_QUEUE__"}
          )
        )
      )
  `;

  return rows[0] ?? null;
}

async function getApproverStamps(jrId: string) {
  return await prisma.$queryRaw<JrApproverStampRow[]>`
    SELECT
      jr_appr_seq,
      jr_appr_emp_no,
      jr_appr_name,
      jr_appr_status,
      CONVERT(varchar(16), jr_appr_dt, 120) AS jr_appr_dt
    FROM dbo.jr_appr
    WHERE jr_appr_req_id = ${jrId}
    ORDER BY jr_appr_seq ASC
  `;
}

async function getAttachments(jrId: string) {
  return await prisma.$queryRaw<AttachmentRow[]>`
    SELECT
      CONVERT(varchar(30), jr_attach_id) AS jr_attach_id,
      jr_attach_org_name,
      jr_attach_type,
      CONVERT(varchar(30), jr_attach_size) AS jr_attach_size
    FROM dbo.jr_attach
    WHERE jr_attach_req_id = ${jrId}
    ORDER BY jr_attach_id ASC
  `;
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

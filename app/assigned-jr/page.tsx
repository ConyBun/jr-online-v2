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
} from "lucide-react";
import AppSidebar from "@/components/app-sidebar";
import AssignmentDecisionActions from "@/components/assignment-decision-actions";
import AssignmentPanel from "@/components/assignment-panel";
import { prisma } from "@/lib/db";
import { ensureJrAssignTable, getJrAssignments } from "@/lib/jr-assignment";
import { isAdminUser } from "@/lib/roles";
import { verifySessionToken, type SessionUser } from "@/lib/session";

type AssignedJrPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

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
};

type JrAssignDetailRow = JrAssignListRow & {
  jr_req_need_dt: string | null;
  jr_req_emp_no: string | null;
  jr_req_emp_email: string | null;
  jr_req_dept: string | null;
  jr_req_cc: string | null;
  jr_req_rank: string | null;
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
  const isAdmin = await isAdminUser(user);
  const params = (await searchParams) ?? {};
  const selectedJrId = getValue(params.jrId);
  const assigned = getValue(params.assigned) === "1";
  const revised = getValue(params.revised) === "1";
  const rejected = getValue(params.rejected) === "1";
  const error = getValue(params.error);
  const jrRows = await getAssignableJrRows(user, isAdmin);
  const activeJrId = selectedJrId || jrRows[0]?.jr_req_id || "";
  const detailData = activeJrId
    ? await Promise.all([
        getJrDetail(activeJrId, user, isAdmin),
        getApproverStamps(activeJrId),
        getAttachments(activeJrId),
        getJrAssignments(activeJrId),
      ])
    : null;
  const detail = detailData?.[0] ?? null;
  const approvers = detailData?.[1] ?? [];
  const attachments = detailData?.[2] ?? [];
  const assignments = detailData?.[3] ?? [];

  return (
    <main className="flex min-h-screen bg-[#0f1115] text-[#111827]">
      <AppSidebar active="assigned" />

      <section className="flex-1 bg-[#f4f4f5] px-8 py-6">
        <header className="mb-5 rounded-xl border border-slate-800 bg-[#181b22] p-5 shadow-xl">
          <div className="flex items-start justify-between gap-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-red-300">
                JR Assignment
              </p>
              <h1 className="mt-1 text-2xl font-bold text-white">มอบหมายงาน</h1>
              <p className="mt-1 text-sm text-slate-400">
                ตรวจสอบ JR ที่อนุมัติครบแล้ว แล้วมอบหมายให้ M / UT / ENG
                พร้อมเลือกพนักงานรับผิดชอบ
              </p>
            </div>
            <div className="rounded-lg border border-red-900/40 bg-[#7f1d1d]/20 px-4 py-3 text-right text-sm">
              <div className="font-semibold text-red-200">Dispatcher</div>
              <div className="mt-1 text-white">{user.name}</div>
            </div>
          </div>
        </header>

        {assigned ? (
          <div className="mb-5 flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-semibold text-green-800">
            <CheckCircle2 size={18} />
            มอบหมายงานเรียบร้อยแล้ว และส่งเมลแจ้งผู้รับผิดชอบตามที่เลือก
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

        {jrRows.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="grid grid-cols-[280px_1fr_360px] gap-5">
            <JrQueueList rows={jrRows} activeJrId={activeJrId} />

            <section className="space-y-5">
              {detail ? (
                <>
                  <JrPreviewCard detail={detail} attachments={attachments} />
                  <AssignmentDecisionActions
                    jrId={detail.jr_req_id}
                    status={detail.jr_req_status}
                  />
                  <AssignmentPanel
                    jrId={detail.jr_req_id}
                    initialAssignments={assignments.map((assignment) => ({
                      unit: assignment.jr_asg_unit,
                      empNo: assignment.jr_asg_emp_no,
                      empName: assignment.jr_asg_emp_name,
                      dept: assignment.jr_asg_dept,
                      costCenter: assignment.jr_asg_cc,
                      email: assignment.jr_asg_email,
                      status: assignment.jr_asg_status,
                      remark: assignment.jr_asg_remark,
                    }))}
                  />
                </>
              ) : (
                <EmptyState />
              )}
            </section>

            <aside className="space-y-5">
              <ApprovalTimeline stamps={approvers} />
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
}: {
  rows: JrAssignListRow[];
  activeJrId: string;
}) {
  return (
    <aside className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-[#7f1d1d]">
        Approved Queue
      </div>
      <div className="space-y-2">
        {rows.map((row) => (
          <JrQueueItem key={row.jr_req_id} row={row} activeJrId={activeJrId} />
        ))}
      </div>
    </aside>
  );
}

function JrQueueItem({
  row,
  activeJrId,
}: {
  row: JrAssignListRow;
  activeJrId: string;
}) {
  const statusView = getAssignmentStatusView(row.jr_req_status, row.jr_status_name);

  return (
    <Link
      href={`/assigned-jr?jrId=${encodeURIComponent(row.jr_req_id)}`}
      className={[
        "block rounded-lg border p-3 text-sm transition",
        row.jr_req_id === activeJrId
          ? "border-[#7f1d1d] bg-red-50"
          : "border-slate-200 bg-slate-50 hover:border-[#7f1d1d]/50 hover:bg-white",
      ].join(" ")}
    >
      <div className="font-bold text-[#111827]">{row.jr_req_no}</div>
      <div className="mt-1 truncate text-xs text-slate-500">
        {row.jr_req_work_type || "-"}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="truncate text-xs text-slate-500">
          {row.jr_req_emp_name || "-"}
        </span>
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${statusView.badgeClass}`}>
          {statusView.label}
        </span>
      </div>
    </Link>
  );
}

function JrPreviewCard({
  detail,
  attachments,
}: {
  detail: JrAssignDetailRow;
  attachments: AttachmentRow[];
}) {
  const statusView = getAssignmentStatusView(detail.jr_req_status, detail.jr_status_name);

  return (
    <section className="rounded-xl border border-slate-300 bg-white p-6 shadow-sm">
      <div className="mb-5 flex items-center justify-between border-b-2 border-[#111827] pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#7f1d1d]">
            Preview JR
          </p>
          <h2 className="text-2xl font-bold text-[#111827]">
            {detail.jr_req_no}
          </h2>
        </div>
        <div className={`rounded-md px-4 py-2 text-right text-xs ${statusView.detailClass}`}>
          <div className="text-slate-400">Status</div>
          <div className="font-semibold">
            {statusView.label}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
        <PreviewItem
          label="ชื่อผู้แจ้งงาน"
          value={`${detail.jr_req_emp_no || "-"} ${detail.jr_req_emp_name || ""}`.trim()}
        />
        <PreviewItem
          label="รหัสเครื่องจักร"
          value={detail.jr_req_mc_code || "-"}
        />
        <PreviewItem label="แผนก/หน่วยงาน" value={detail.jr_req_dept || "-"} />
        <PreviewItem label="Cost Center" value={detail.jr_req_cc || "-"} />
        <PreviewItem label="ประเภทงาน" value={detail.jr_req_work_type || "-"} />
        <PreviewItem
          label="Ranking"
          value={formatRanking(detail.jr_req_rank)}
        />
        <PreviewItem
          label="Operation status"
          value={detail.jr_req_op_status || "-"}
        />
      </div>

      <AttachmentList attachments={attachments} />

      <div className="mt-5 rounded-md border border-slate-200 bg-slate-50 p-4">
        <div className="mb-1 text-sm font-semibold text-[#111827]">
          รายละเอียดงาน
        </div>
        <p className="whitespace-pre-wrap text-sm leading-6 text-[#7f1d1d]">
          {detail.jr_req_detail || "-"}
        </p>
      </div>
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
                href={`/api/attachments/${attachment.jr_attach_id}`}
                target="_blank"
                rel="noreferrer"
                className="flex h-8 items-center justify-center gap-1 rounded-md bg-[#111827] text-xs font-semibold text-white hover:bg-black"
              >
                <Eye size={14} />
                ดู
              </a>
              <a
                href={`/api/attachments/${attachment.jr_attach_id}?download=1`}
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
              {stamp.jr_appr_seq}. {stamp.jr_appr_emp_no || "-"}{" "}
              {stamp.jr_appr_name || ""}
            </div>
          </div>
        ))}
      </div>
    </section>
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
    return {
      label: "มอบหมายงานแล้ว",
      badgeClass: "bg-green-100 text-green-700",
      detailClass: "border border-green-800/50 bg-green-950 text-green-100",
    };
  }

  if (status === "WAIT_ASSIGN" || status === "APPROVED" || status === "TEC_REJECT") {
    return {
      label: status === "TEC_REJECT" ? "Technician rejected" : "รอมอบหมาย",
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

async function getAssignableJrRows(user: SessionUser, isAdmin: boolean) {
  await ensureJrAssignTable();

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
      CONVERT(varchar(16), r.jr_req_cr_dt, 120) AS jr_req_cr_dt
    FROM dbo.jr_req r
    LEFT JOIN dbo.jr_status s
      ON s.jr_status_code = r.jr_req_status
    WHERE r.jr_req_status IN (
    ${"WAIT_ASSIGN"},
    ${"WAIT_ACCEPT"},
    ${"APPROVED"},
    ${"ASSIGNED"},
    ${"TEC_REJECT"}
  )
      AND (
        ${isAdmin ? 1 : 0} = 1
        OR r.jr_req_com_code = ${user.companyCode}
        OR r.jr_req_emp_no = ${user.id}
      )
    ORDER BY
      CASE r.jr_req_status
        WHEN 'WAIT_ASSIGN' THEN 1
        WHEN 'TEC_REJECT' THEN 1
        WHEN 'APPROVED' THEN 2
        WHEN 'WAIT_ACCEPT' THEN 3
        WHEN 'ASSIGNED' THEN 3
        ELSE 9
      END,
      r.jr_req_upd_dt DESC,
      r.jr_req_id DESC
  `;
}

async function getJrDetail(jrId: string, user: SessionUser, isAdmin: boolean) {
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
      AND r.jr_req_status IN (${"WAIT_ASSIGN"}, ${"WAIT_ACCEPT"}, ${"APPROVED"}, ${"ASSIGNED"}, ${"TEC_REJECT"})
      AND (
        ${isAdmin ? 1 : 0} = 1
        OR r.jr_req_com_code = ${user.companyCode}
        OR r.jr_req_emp_no = ${user.id}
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

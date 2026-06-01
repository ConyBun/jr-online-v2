import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  CheckCircle2,
  Clock3,
  Download,
  Eye,
  FileText,
  Wrench,
} from "lucide-react";
import AppSidebar from "@/components/app-sidebar";
import SuccessNoticeModal from "@/components/success-notice-modal";
import TechnicianAssignmentActions from "@/components/technician-assignment-actions";
import TechnicianTeamPanel from "@/components/technician-team-panel";
import { prisma } from "@/lib/db";
import {
  ensureJrAssignTable,
  getJrAssignmentTeamMembers,
  type JrAssignmentTeamMember,
} from "@/lib/jr-assignment";
import { isAdminUser } from "@/lib/roles";
import { verifySessionToken, type SessionUser } from "@/lib/session";

type TechnicianJrPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

type TechnicianTaskRow = {
  jr_asg_id: string;
  jr_asg_unit: string;
  jr_asg_status: string | null;
  jr_asg_accept_dt: string | null;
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
  const isAdmin = await isAdminUser(user);
  const params = (await searchParams) ?? {};
  const accepted = getValue(params.accepted) === "1";
  const teamSaved = getValue(params.teamSaved) === "1";
  const rejected = getValue(params.rejected) === "1";
  const error = getValue(params.error);
  const selectedAssignmentId = getValue(params.assignmentId);
  const tasks = await getTechnicianTasks(user, isAdmin);
  const teamMembers = await getJrAssignmentTeamMembers(
    tasks.map((task) => task.jr_asg_id),
  );
  const activeTask =
    tasks.find((task) => task.jr_asg_id === selectedAssignmentId) ??
    tasks[0] ??
    null;
  const assignedCount = tasks.filter(
    (task) => task.jr_asg_status === "ASSIGNED",
  ).length;
  const acceptedCount = tasks.filter(
    (task) => task.jr_asg_status === "ACCEPTED",
  ).length;

  return (
    <main className="flex min-h-screen bg-[#0f1115] text-[#111827]">
      <SuccessNoticeModal
        open={accepted}
        title="รับงานเรียบร้อยแล้ว"
        message="สามารถดูข้อมูลเพิ่มเติมได้ที่ CMMS"
      />
      <SuccessNoticeModal
        open={rejected}
        title="Reject ใบงานเรียบร้อยแล้ว"
        message="ระบบได้ทำการแจ้งเตือนผู้แจ้งงานและบันทึกประวัติการ Reject ใบงานเรียบร้อยแล้ว"
      />
      <SuccessNoticeModal
        open={teamSaved}
        title="บันทึกทีมงานเรียบร้อยแล้ว"
        message="ระบบบันทึกข้อมูลทีมงานหรือยืนยันว่าไม่มีทีมงานเพิ่มเติมเรียบร้อยแล้ว"
      />
      <AppSidebar active="technician" />

      <section className="flex-1 bg-[#f4f4f5] px-8 py-6">
        <header className="mb-5 rounded-xl border border-slate-800 bg-[#181b22] p-5 shadow-xl">
          <div className="flex items-start justify-between gap-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-red-300">
                Technician Task
              </p>
              <h1 className="mt-1 text-2xl font-bold text-white">งานช่าง</h1>
              <p className="mt-1 text-sm text-slate-400">
                รายการ JR ที่ถูกมอบหมายให้คุณ
                ตรวจสอบรายละเอียดและกดรับงานก่อนดำเนินการ
              </p>
            </div>
            <div className="rounded-lg border border-red-900/40 bg-[#7f1d1d]/20 px-4 py-3 text-right text-sm">
              <div className="font-semibold text-red-200">Technician</div>
              <div className="mt-1 text-white">{user.name}</div>
            </div>
          </div>
        </header>

        {accepted ? (
          <div className="mb-5 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-semibold text-green-800">
            สามารถดูข้อมูลเพิ่มเติมได้ที่ CMMS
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
          <SummaryCard label="Assigned" value={assignedCount} />
          <SummaryCard label="Accepted" value={acceptedCount} />
          <SummaryCard label="Total" value={tasks.length} dark />
        </div>

        {tasks.length > 0 ? (
          <div className="grid grid-cols-[280px_1fr] gap-5">
            <TechnicianTaskQueue
              rows={tasks}
              activeAssignmentId={activeTask?.jr_asg_id ?? ""}
            />
            <section>
              {activeTask ? (
                <TaskCard
                  task={activeTask}
                  teamMembers={teamMembers.filter(
                    (member) => member.jr_team_asg_id === activeTask.jr_asg_id,
                  )}
                />
              ) : (
                <EmptyState />
              )}
            </section>
          </div>
        ) : (
          <EmptyState />
        )}
      </section>
    </main>
  );
}

function TechnicianTaskQueue({
  rows,
  activeAssignmentId,
}: {
  rows: TechnicianTaskRow[];
  activeAssignmentId: string;
}) {
  return (
    <aside className="self-start rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#7f1d1d]">
        <Wrench size={16} />
        Technician Queue
      </div>
      <div className="space-y-2">
        {rows.map((row) => {
          const isActive = row.jr_asg_id === activeAssignmentId;
          const isAssigned = row.jr_asg_status === "ASSIGNED";

          return (
            <Link
              key={row.jr_asg_id}
              href={`/technician-jr?assignmentId=${encodeURIComponent(row.jr_asg_id)}`}
              className={[
                "block rounded-lg border p-3 text-sm transition",
                isActive
                  ? "border-[#7f1d1d] bg-red-50"
                  : "border-slate-200 bg-slate-50 hover:border-[#7f1d1d]/50 hover:bg-white",
              ].join(" ")}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="truncate font-bold text-[#111827]">
                  {row.jr_req_no}
                </div>
                <span className="rounded-full bg-[#111827] px-2 py-0.5 text-[11px] font-bold text-white">
                  {row.jr_asg_unit}
                </span>
              </div>
              <div className="mt-1 truncate text-xs text-slate-500">
                {row.jr_req_work_type || "-"}
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="truncate text-xs text-slate-500">
                  {row.jr_req_emp_name || "-"}
                </span>
                <span
                  className={[
                    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold",
                    isAssigned
                      ? "bg-amber-100 text-amber-800"
                      : "bg-green-100 text-green-800",
                  ].join(" ")}
                >
                  {isAssigned ? (
                    <Clock3 size={12} />
                  ) : (
                    <CheckCircle2 size={12} />
                  )}
                  {row.jr_asg_status || "-"}
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </aside>
  );
}

function TaskCard({
  task,
  teamMembers,
}: {
  task: TechnicianTaskRow;
  teamMembers: JrAssignmentTeamMember[];
}) {
  const isAssigned = task.jr_asg_status === "ASSIGNED";
  const isAccepted = task.jr_asg_status === "ACCEPTED";

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2">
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
            {task.jr_asg_status || "-"}
          </span>
          {task.jr_asg_accept_dt ? (
            <span className="text-xs font-semibold text-slate-500">
              {task.jr_asg_accept_dt}
            </span>
          ) : null}
        </div>
      </div>

      <div className="mt-4 grid gap-x-6 gap-y-3 text-sm md:grid-cols-2">
        <InfoLine
          label="ผู้แจ้งงาน"
          value={`${task.jr_req_emp_no || "-"} ${task.jr_req_emp_name || ""}`.trim()}
        />
        <InfoLine label="แผนก/หน่วยงาน" value={task.jr_req_dept || "-"} />
        <InfoLine label="Cost Center" value={task.jr_req_cc || "-"} />
        <InfoLine label="Ranking" value={formatRanking(task.jr_req_rank)} />
        <InfoLine
          label="Operation status"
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

      <AttachmentList
        attachments={parseTaskAttachments(task.attachments_json)}
      />

      <TechnicianTeamPanel
        assignmentId={task.jr_asg_id}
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

      <div className="mt-4 flex flex-wrap justify-end gap-3">
        <Link
          href={`/preview-jr?jrId=${encodeURIComponent(task.jr_req_id)}`}
          className="flex h-10 items-center gap-2 rounded-md border border-slate-300 bg-white px-4 text-sm font-bold text-[#111827] hover:bg-slate-100"
        >
          <Eye size={16} />
          View JR
        </Link>
      </div>
    </article>
  );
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
                href={`/api/attachments/${attachment.id}`}
                target="_blank"
                rel="noreferrer"
                className="flex h-8 items-center justify-center gap-1 rounded-md bg-[#111827] text-xs font-semibold text-white hover:bg-black"
              >
                <Eye size={14} />
                ดู
              </a>
              <a
                href={`/api/attachments/${attachment.id}?download=1`}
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

async function getTechnicianTasks(user: SessionUser, isAdmin: boolean) {
  await ensureJrAssignTable();

  return await prisma.$queryRaw<TechnicianTaskRow[]>`
    SELECT TOP (100)
      CONVERT(varchar(30), a.jr_asg_id) AS jr_asg_id,
      a.jr_asg_unit,
      a.jr_asg_status,
      CONVERT(varchar(16), a.jr_asg_accept_dt, 120) AS jr_asg_accept_dt,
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
    WHERE (
      a.jr_asg_emp_no = ${user.id}
      OR ${isAdmin ? 1 : 0} = 1
    )
      AND a.jr_asg_status IN (${"ASSIGNED"}, ${"ACCEPTED"})
    ORDER BY
      CASE a.jr_asg_status WHEN 'ASSIGNED' THEN 1 ELSE 2 END,
      a.jr_asg_upd_dt DESC,
      a.jr_asg_id DESC
  `;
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

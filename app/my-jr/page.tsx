import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import AppSidebar from "@/components/app-sidebar";
import SubmitConfirmButton from "@/components/submit-confirm-button";
import SuccessNoticeModal from "@/components/success-notice-modal";
import UserAvatar from "@/components/user-avatar";
import { prisma } from "@/lib/db";
import { emptyJrDraftData, type JrDraftData } from "@/lib/jr-draft";
import { validateJrRequestInput } from "@/lib/jr-request";
import { verifySessionToken } from "@/lib/session";
import {
  CheckCircle2,
  Clock3,
  Edit3,
  Eye,
  FileText,
  LogOut,
  Send,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";

type MyJrPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

type DraftListRow = {
  jr_draft_id: string;
  jr_draft_data: string;
  jr_draft_status: string;
  jr_draft_upd_dt: string;
};

type JrListRow = {
  jr_req_id: string;
  jr_req_no: string;
  jr_req_date: string;
  jr_req_status: string;
  jr_status_name: string;
  jr_status_color: string | null;
  jr_req_work_type: string | null;
  jr_req_mc_code: string | null;
  jr_req_emp_name: string | null;
};

export default async function MyJrPage({ searchParams }: MyJrPageProps) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) redirect("/login");

  const user = await verifySessionToken(token);
  const params = (await searchParams) ?? {};
  const month = normalizeMonth(getValue(params.month));
  const scope = normalizeScope(getValue(params.scope));
  const monthRange = getMonthRange(month);
  const [draftRows, jrRows] = await Promise.all([
    getDraftRows(user.id, monthRange.startDate, monthRange.endDate),
    getJrRows(user.id, scope, monthRange.startDate, monthRange.endDate),
  ]);
  const drafts = draftRows.map((row) => ({
    ...row,
    data: parseDraftData(row.jr_draft_data),
  }));
  const saved = getValue(params.saved) === "1";
  const deleted = getValue(params.deleted) === "1";
  const submittedJrNo = getValue(params.submittedJrNo);

  return (
    <main className="flex min-h-screen bg-[#0f1115] text-[#111827]">
      <SuccessNoticeModal
        open={saved}
        title="บันทึก Draft เรียบร้อยแล้ว"
        message="บันทึกข้อมูลเอกสารเรียบร้อย โปรดช่วยเช็คเอกสารที่หน้า Draft อีกครั้ง แล้วค่อยกด Submit เอกสารครับ"
      />
      <AppSidebar active="list" />

      <section className="flex-1 bg-[#f4f4f5] p-8">
        <header className="mb-6 flex items-center justify-between rounded-xl border border-slate-200 bg-[#181b22] p-5 shadow-xl">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-red-300">
              JR Online
            </p>
            <h1 className="mt-1 text-2xl font-bold text-white">My JR</h1>
            <p className="text-sm text-slate-400">
              รวม Draft และเอกสาร JR ที่เกี่ยวข้องกับคุณ
            </p>
          </div>

          <div className="flex items-center gap-4">
            <UserAvatar
              name={user.name as string}
              username={user.username as string}
            />
            <div className="text-right text-sm">
              <p className="font-semibold text-white">
                {user.username as string}
              </p>
              <p className="text-xs text-slate-400">{user.name as string}</p>
            </div>
            <form action="/api/logout" method="post">
              <button className="flex items-center gap-2 rounded-md bg-[#7f1d1d] px-4 py-2 text-sm text-white shadow-md hover:bg-[#991b1b]">
                <LogOut size={16} />
                Logout
              </button>
            </form>
          </div>
        </header>

        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <SummaryCard label="Draft" value={drafts.length} />
            <SummaryCard label="Submitted" value={jrRows.length} />
            <SummaryCard label="Total" value={drafts.length + jrRows.length} dark />
          </div>

          <Link
            href="/create-jr"
            className="rounded-md bg-[#7f1d1d] px-5 py-2.5 text-sm font-bold text-white shadow-md hover:bg-[#991b1b]"
          >
            Create Request
          </Link>
        </div>

        <form
          action="/my-jr"
          className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#7f1d1d]">
            <SlidersHorizontal size={16} />
            ตัวกรองเอกสาร
          </div>
          <div className="grid gap-4 md:grid-cols-[220px_260px_auto]">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-500">
                เดือน
              </span>
              <input
                type="month"
                name="month"
                defaultValue={month}
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-[#111827] outline-none focus:border-[#7f1d1d]"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-500">
                งาน
              </span>
              <select
                name="scope"
                defaultValue={scope}
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-[#111827] outline-none focus:border-[#7f1d1d]"
              >
                <option value="mine">ของฉัน</option>
                <option value="related">เกี่ยวข้องกับฉัน</option>
              </select>
            </label>

            <div className="flex items-end gap-2">
              <button className="h-10 rounded-md bg-[#7f1d1d] px-5 text-sm font-bold text-white shadow-md hover:bg-[#991b1b]">
                ค้นหา
              </button>
              <Link
                href="/my-jr"
                className="flex h-10 items-center rounded-md border border-slate-300 bg-white px-4 text-sm font-bold text-[#111827] hover:bg-slate-100"
              >
                ล้าง
              </Link>
            </div>
          </div>
        </form>

        {saved || deleted || submittedJrNo ? (
          <div className="mb-6 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-semibold text-green-800">
            {saved ? "บันทึก Draft เรียบร้อยแล้ว" : null}
            {deleted ? "ลบ Draft เรียบร้อยแล้ว" : null}
            {submittedJrNo ? `ส่ง JR เรียบร้อยแล้ว เลขที่เอกสาร: ${submittedJrNo}` : null}
          </div>
        ) : null}

        <section className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#7f1d1d]">
                  <Clock3 size={16} />
                  Draft
                </div>
                <h2 className="mt-1 text-xl font-bold text-[#111827]">
                  เอกสารที่บันทึกไว้ แต่ยังไม่ได้ Submit
                </h2>
              </div>
            </div>

            {drafts.length > 0 ? (
              <div className="overflow-hidden rounded-xl border border-slate-200">
                <div className="grid grid-cols-[1.2fr_1fr_150px_380px] bg-[#181b22] px-4 py-3 text-xs font-bold text-white">
                  <div>รายการ</div>
                  <div>ผู้แจ้ง / หน่วยงาน</div>
                  <div>อัปเดตล่าสุด</div>
                  <div className="text-center">จัดการ</div>
                </div>
                {drafts.map((draft) => {
                  const missingFields = validateJrRequestInput(draft.data);
                  const canSubmit = missingFields.length === 0;
                  const submitTitle = canSubmit
                    ? "Submit JR"
                    : `กรอกข้อมูลไม่ครบ: ${missingFields.join(", ")}`;

                  return (
                    <article
                      key={draft.jr_draft_id}
                      className="grid grid-cols-[1.2fr_1fr_150px_380px] items-center border-t border-slate-200 px-4 py-3 text-sm"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#111827]">
                          Draft JR
                        </div>
                        <div className="mt-1 truncate text-slate-500">
                          {draft.data.workType || "ยังไม่เลือกประเภทงาน"} /{" "}
                          {draft.data.machineCode || "ยังไม่ระบุเครื่องจักร"}
                        </div>
                        {!canSubmit ? (
                          <div className="mt-1 text-xs font-semibold text-[#7f1d1d]">
                            กรอกข้อมูลเพิ่มก่อน Submit: {missingFields.slice(0, 3).join(", ")}
                            {missingFields.length > 3 ? "..." : ""}
                          </div>
                        ) : null}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate font-semibold">
                          {draft.data.requesterName || user.name}
                        </div>
                        <div className="truncate text-xs text-slate-500">
                          {draft.data.requesterDepartment || "-"}
                        </div>
                      </div>
                      <div className="text-xs text-slate-500">
                        {draft.jr_draft_upd_dt}
                      </div>
                      <div className="flex justify-end gap-2">
                        <Link
                          href={`/preview-jr?draftId=${encodeURIComponent(draft.jr_draft_id)}`}
                          className="flex h-9 items-center gap-1 rounded-md border border-slate-300 bg-white px-3 text-xs font-bold text-[#111827] hover:bg-slate-100"
                        >
                          <Eye size={14} />
                          Preview
                        </Link>
                        <Link
                          href={`/create-jr?draftId=${encodeURIComponent(draft.jr_draft_id)}`}
                          className="flex h-9 items-center gap-1 rounded-md border border-slate-300 bg-white px-3 text-xs font-bold text-[#111827] hover:bg-slate-100"
                        >
                          <Edit3 size={14} />
                          Edit
                        </Link>
                        <form action="/api/jr-drafts/delete" method="post">
                          <input
                            type="hidden"
                            name="draftId"
                            value={draft.jr_draft_id}
                          />
                          <button className="flex h-9 items-center gap-1 rounded-md bg-[#3f3f46] px-3 text-xs font-bold text-white hover:bg-[#27272a]">
                            <Trash2 size={14} />
                            Delete
                          </button>
                        </form>
                        <form action="/api/jr-requests" method="post">
                          <input
                            type="hidden"
                            name="draftId"
                            value={draft.jr_draft_id}
                          />
                          <span title={submitTitle}>
                            <SubmitConfirmButton
                              title="ยืนยันการ Submit"
                              message="ต้องการ Submit JR และส่งเมลไปหาผู้อนุมัติเลยหรือไม่?"
                              confirmLabel="Submit"
                              disabled={!canSubmit}
                              icon={<Send size={14} />}
                              className="flex h-9 items-center gap-1 rounded-md bg-[#7f1d1d] px-3 text-xs font-bold text-white hover:bg-[#991b1b] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
                            >
                              Submit
                            </SubmitConfirmButton>
                          </span>
                        </form>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <EmptyState text="ยังไม่มี Draft ที่บันทึกไว้" />
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#7f1d1d]">
              <FileText size={16} />
              Submitted JR
            </div>

            {jrRows.length > 0 ? (
              <div className="overflow-hidden rounded-xl border border-slate-200">
                <div className="grid grid-cols-[170px_1fr_150px_150px_130px_170px] bg-[#181b22] px-4 py-3 text-xs font-bold text-white">
                  <div>JR No.</div>
                  <div>รายการ</div>
                  <div>วันที่สร้าง</div>
                  <div>ผู้แจ้ง</div>
                  <div className="text-center">Status</div>
                  <div className="text-center">จัดการ</div>
                </div>
                {jrRows.map((jr) => (
                  <article
                    key={jr.jr_req_id}
                    className="grid grid-cols-[170px_1fr_150px_150px_130px_170px] items-center border-t border-slate-200 px-4 py-3 text-sm"
                  >
                    <div className="font-bold text-[#111827]">{jr.jr_req_no}</div>
                    <div className="min-w-0">
                      <div className="truncate font-semibold">
                        {jr.jr_req_work_type || "-"}
                      </div>
                      <div className="truncate text-xs text-slate-500">
                        เครื่องจักร: {jr.jr_req_mc_code || "-"}
                      </div>
                    </div>
                    <div className="text-xs text-slate-500">{jr.jr_req_date}</div>
                    <div className="truncate text-xs text-slate-600">
                      {jr.jr_req_emp_name || "-"}
                    </div>
                    <div className="text-center">
                      <span
                        className={[
                          "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold",
                          getStatusClass(jr.jr_status_color),
                        ].join(" ")}
                      >
                        <CheckCircle2 size={13} />
                        {jr.jr_status_name}
                      </span>
                    </div>
                    <div className="flex justify-center gap-2">
                      <Link
                        href={`/preview-jr?jrId=${encodeURIComponent(jr.jr_req_id)}`}
                        className="flex h-9 items-center gap-1 rounded-md border border-slate-300 bg-white px-3 text-xs font-bold text-[#111827] hover:bg-slate-100"
                      >
                        <Eye size={14} />
                        View
                      </Link>
                      {jr.jr_req_status === "REVISE" ? (
                        <Link
                          href={`/create-jr?jrId=${encodeURIComponent(jr.jr_req_id)}`}
                          className="flex h-9 items-center gap-1 rounded-md bg-[#7f1d1d] px-3 text-xs font-bold text-white hover:bg-[#991b1b]"
                        >
                          <Edit3 size={14} />
                          Edit
                        </Link>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <EmptyState text="ยังไม่มี JR ที่ส่งเข้าระบบ" />
            )}
          </div>
        </section>
      </section>
    </main>
  );
}

async function getDraftRows(userId: string, startDate: string, endDate: string) {
  return await prisma.$queryRaw<DraftListRow[]>`
    SELECT
      jr_draft_id,
      jr_draft_data,
      jr_draft_status,
      CONVERT(varchar(16), jr_draft_upd_dt, 120) AS jr_draft_upd_dt
    FROM dbo.jr_draft
    WHERE jr_draft_status = ${"ACTIVE"}
      AND jr_draft_upd_dt >= ${startDate}
      AND jr_draft_upd_dt < ${endDate}
      AND (
        jr_draft_emp_no = ${userId}
        OR ${userId} = 'LOCAL-ADMIN'
      )
    ORDER BY jr_draft_upd_dt DESC
  `;
}

async function getJrRows(
  userId: string,
  scope: "mine" | "related",
  startDate: string,
  endDate: string,
) {
  return await prisma.$queryRaw<JrListRow[]>`
    SELECT
      CONVERT(varchar(30), r.jr_req_id) AS jr_req_id,
      r.jr_req_no,
      CONVERT(varchar(16), r.jr_req_cr_dt, 120) AS jr_req_date,
      r.jr_req_status,
      COALESCE(s.jr_status_name, r.jr_req_status) AS jr_status_name,
      s.jr_status_color,
      r.jr_req_work_type,
      r.jr_req_mc_code,
      r.jr_req_emp_name
    FROM dbo.jr_req r
    LEFT JOIN dbo.jr_status s
      ON s.jr_status_code = r.jr_req_status
    WHERE r.jr_req_cr_dt >= ${startDate}
      AND r.jr_req_cr_dt < ${endDate}
      AND (
        ${userId} = 'LOCAL-ADMIN'
        OR r.jr_req_emp_no = ${userId}
        OR (
          ${scope} = 'related'
          AND EXISTS (
            SELECT 1
            FROM dbo.jr_appr ap
            WHERE ap.jr_appr_req_id = r.jr_req_id
              AND ap.jr_appr_emp_no = ${userId}
          )
        )
      )
    ORDER BY r.jr_req_cr_dt DESC, r.jr_req_id DESC
  `;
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
        "min-w-36 rounded-xl border px-4 py-3 shadow-sm",
        dark
          ? "border-[#181b22] bg-[#181b22] text-white"
          : "border-slate-200 bg-white text-[#111827]",
      ].join(" ")}
    >
      <div className={dark ? "text-xs text-slate-400" : "text-xs text-slate-500"}>
        {label}
      </div>
      <div className="mt-1 text-2xl font-bold">{value}</div>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
      <FileText className="mx-auto mb-3 text-slate-400" size={34} />
      <div className="font-semibold text-[#111827]">{text}</div>
    </div>
  );
}

function parseDraftData(value: string): JrDraftData {
  try {
    return {
      ...emptyJrDraftData(),
      ...(JSON.parse(value) as Partial<JrDraftData>),
    };
  } catch {
    return emptyJrDraftData();
  }
}

function getStatusClass(color: string | null) {
  switch (color) {
    case "green":
      return "bg-green-100 text-green-800";
    case "red":
      return "bg-red-100 text-red-800";
    case "blue":
      return "bg-blue-100 text-blue-800";
    case "amber":
    case "yellow":
      return "bg-amber-100 text-amber-800";
    case "purple":
      return "bg-purple-100 text-purple-800";
    default:
      return "bg-slate-200 text-slate-800";
  }
}

function getValue(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }

  return value ?? "";
}

function normalizeMonth(value: string) {
  if (/^\d{4}-\d{2}$/.test(value)) {
    return value;
  }

  return getBangkokMonthKey();
}

function normalizeScope(value: string): "mine" | "related" {
  return value === "related" ? "related" : "mine";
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

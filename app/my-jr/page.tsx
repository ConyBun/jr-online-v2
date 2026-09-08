import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { FileClock, Files, ListChecks, Plus } from "lucide-react";
import { Prisma } from "@/generated/prisma/client";
import AppSidebar from "@/components/app-sidebar";
import MyJrLists, { type MyJrDraftItem, type MyJrSubmittedItem } from "@/components/my-jr-lists";
import SuccessNoticeModal from "@/components/success-notice-modal";
import UserIdentityBlock from "@/components/user-identity-block";
import { withFreshDb } from "@/lib/db-fresh";
import { emptyJrDraftData, type JrDraftData } from "@/lib/jr-draft";
import { validateJrRequestInput } from "@/lib/jr-request";
import { isAdminUser } from "@/lib/roles";
import { verifySessionToken, type SessionUser } from "@/lib/session";

type MyJrPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

type DraftListRow = {
  jr_req_id: string;
  jr_req_draft_data: string | null;
  jr_req_no: string | null;
  jr_req_status: string;
  jr_status_name: string | null;
  jr_status_color: string | null;
  jr_req_need_dt: string | null;
  jr_req_emp_no: string | null;
  jr_req_emp_name: string | null;
  jr_req_dept: string | null;
  jr_req_cc: string | null;
  jr_req_mc_code: string | null;
  jr_req_cost_type: string | null;
  jr_req_work_type: string | null;
  jr_req_rank: string | null;
  jr_req_budget_no: string | null;
  jr_req_ac_code: string | null;
  jr_req_ac_name: string | null;
  jr_req_detail: string | null;
  jr_req_op_status: string | null;
  jr_req_upd_dt: string;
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
  is_creator: number;
  is_requester: number;
  is_approver: number;
  is_technician: number;
  is_team: number;
};

export default async function MyJrPage({ searchParams }: MyJrPageProps) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) redirect("/login");

  const user = await verifySessionToken(token);
  const isAdmin = await isAdminUser(user);
  const params = (await searchParams) ?? {};
  const month = normalizeMonth(getValue(params.month));
  const showAllMonths = getValue(params.all) === "1";
  const activeView = getValue(params.view) === "action" ? "action" : "all";
  const draftPage = getPositiveInt(getValue(params.draftPage), 1);
  const submittedPage = getPositiveInt(getValue(params.submittedPage), 1);
  const monthRange = showAllMonths ? null : getMonthRange(month);
  const identityValues = await getUserIdentityValues(user);
  const [draftRows, jrRows] = await Promise.all([
    getDraftRows(identityValues, isAdmin, monthRange),
    getJrRows(identityValues, isAdmin, monthRange),
  ]);
  const drafts = draftRows.map((row) => ({
    ...row,
    data: parseDraftRowData(row),
  }));
  const draftItems: MyJrDraftItem[] = drafts.map((draft) => ({
    id: draft.jr_req_id,
    jrNo: draft.jr_req_no,
    status: draft.jr_req_status,
    statusName: draft.jr_status_name || draft.jr_req_status,
    statusColor: draft.jr_status_color,
    workType: draft.data.workType,
    machineCode: draft.data.machineCode,
    requesterName: draft.data.requesterName,
    requesterDepartment: draft.data.requesterDepartment,
    updatedAt: draft.jr_req_upd_dt,
    missingFields: validateJrRequestInput(draft.data),
  }));
  const submittedItems: MyJrSubmittedItem[] = jrRows
    .filter((jr) => jr.jr_req_status !== "REVISE")
    .map((jr) => ({
      id: jr.jr_req_id,
      jrNo: jr.jr_req_no,
      createdAt: jr.jr_req_date,
      status: jr.jr_req_status,
      statusName: jr.jr_status_name,
      statusColor: jr.jr_status_color,
      workType: jr.jr_req_work_type,
      machineCode: jr.jr_req_mc_code,
      requesterName: jr.jr_req_emp_name,
      relationLabels: getRelationLabels(jr, isAdmin),
    }));
  const openItemCount =
    draftItems.length +
    submittedItems.filter((item) => !["CLOSED", "REJECTED", "REJECT"].includes(item.status)).length;
  const saved = getValue(params.saved) === "1";
  const deleted = getValue(params.deleted) === "1";
  const submittedJrNo = getValue(params.submittedJrNo);

  return (
    <main className="flex min-h-screen bg-[#0f1115] text-[#111827]">
      <SuccessNoticeModal
        key={saved ? "my-jr-saved-open" : "my-jr-closed"}
        open={saved}
        title="บันทึก Draft เรียบร้อยแล้ว"
        message="บันทึกข้อมูลเอกสารเรียบร้อย โปรดช่วยเช็คเอกสารที่หน้า Draft อีกครั้ง แล้วค่อยกด Submit เอกสารครับ"
      />
      <AppSidebar active="list" />

      <section className="min-w-0 flex-1 bg-[#f4f4f5] px-4 py-5 sm:px-6 lg:p-8">
        <header className="mb-5 flex flex-col gap-5 rounded-xl bg-[#181b22] p-5 shadow-lg sm:p-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="mb-2 flex items-center gap-2 text-xs font-bold text-red-200">
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[#7f1d1d] text-white">
                <Files size={15} aria-hidden="true" />
              </span>
              พื้นที่เอกสารของฉัน
            </div>
            <h1 className="text-2xl font-bold text-white sm:text-3xl">My JR</h1>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-300">
              รวม Draft และเอกสาร JR ที่เกี่ยวข้องกับคุณ
            </p>
          </div>

          <UserIdentityBlock
            name={user.name as string}
            username={user.username as string}
            department={user.department}
            plantCode={user.plantCode}
            role="my-jr"
          />
        </header>

        <div className="mb-5 flex flex-col gap-3 xl:flex-row xl:items-stretch">
          <div className="grid flex-1 grid-cols-1 overflow-hidden rounded-xl bg-white shadow-sm sm:grid-cols-3 sm:divide-x sm:divide-slate-200">
            <SummaryCard label="งานที่ต้องทำต่อ" value={draftItems.length} icon={<FileClock size={18} />} />
            <SummaryCard label="เอกสารที่เกี่ยวข้อง" value={submittedItems.length} icon={<Files size={18} />} />
            <SummaryCard label="งานที่ยังไม่ปิด" value={openItemCount} icon={<ListChecks size={18} />} dark />
          </div>

          <Link
            href="/create-jr"
            className="flex min-h-14 items-center justify-center gap-2 rounded-md bg-[#7f1d1d] px-6 text-sm font-bold text-white shadow-md transition-colors hover:bg-[#991b1b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7f1d1d] focus-visible:ring-offset-2 xl:min-w-52"
          >
            <Plus size={18} aria-hidden="true" />
            สร้างเอกสาร JR ใหม่
          </Link>
        </div>

        {saved || deleted || submittedJrNo ? (
          <div className="mb-6 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-semibold text-green-800">
            {saved ? "บันทึก Draft เรียบร้อยแล้ว" : null}
            {deleted ? "ลบ Draft เรียบร้อยแล้ว" : null}
            {submittedJrNo ? `ส่ง JR เรียบร้อยแล้ว เลขที่เอกสาร: ${submittedJrNo}` : null}
          </div>
        ) : null}

        <MyJrLists
          drafts={draftItems}
          submitted={submittedItems}
          fallbackUserName={(user.name as string) || (user.username as string)}
          month={month}
          showAllMonths={showAllMonths}
          activeView={activeView}
          initialDraftPage={draftPage}
          initialSubmittedPage={submittedPage}
        />
      </section>
    </main>
  );
}

async function getDraftRows(
  identityValues: string[],
  isAdmin: boolean,
  monthRange: { startDate: string; endDate: string } | null,
) {
  const startDate = monthRange?.startDate ?? "1900-01-01";
  const endDate = monthRange?.endDate ?? "9999-12-31";

  return await withFreshDb((db) =>
    db.$queryRaw<DraftListRow[]>`
      SELECT
        CONVERT(varchar(30), jr_req_id) AS jr_req_id,
        jr_req_draft_data,
        jr_req_no,
        jr_req_status,
        COALESCE(s.jr_status_name, jr_req_status) AS jr_status_name,
        s.jr_status_color,
        CONVERT(varchar(10), jr_req_need_dt, 23) AS jr_req_need_dt,
        jr_req_emp_no,
        jr_req_emp_name,
        jr_req_dept,
        jr_req_cc,
        jr_req_mc_code,
        jr_req_cost_type,
        jr_req_work_type,
        jr_req_rank,
        jr_req_budget_no,
        jr_req_ac_code,
        jr_req_ac_name,
        jr_req_detail,
        jr_req_op_status,
        CONVERT(varchar(16), jr_req_upd_dt, 120) AS jr_req_upd_dt
      FROM dbo.jr_req r
      LEFT JOIN dbo.jr_status s
        ON s.jr_status_code = r.jr_req_status
      WHERE ISNULL(r.jr_req_is_active, 1) = 1
        AND jr_req_status IN (${"DRAFT"}, ${"REVISE"})
        AND (
          ${monthRange ? 1 : 0} = 0
          OR (
            jr_req_upd_dt >= ${startDate}
            AND jr_req_upd_dt < ${endDate}
          )
        )
        AND (
          jr_req_emp_no IN (${Prisma.join(identityValues)})
          OR jr_req_cr_by IN (${Prisma.join(identityValues)})
          OR ${isAdmin ? 1 : 0} = 1
        )
      ORDER BY jr_req_upd_dt DESC
    `,
  );
}

async function getJrRows(
  identityValues: string[],
  isAdmin: boolean,
  monthRange: { startDate: string; endDate: string } | null,
) {
  const normalizedIdentityValues = getNormalizedIdentityValues(identityValues);
  const startDate = monthRange?.startDate ?? "1900-01-01";
  const endDate = monthRange?.endDate ?? "9999-12-31";

  return await withFreshDb((db) =>
    db.$queryRaw<JrListRow[]>`
      SELECT
        CONVERT(varchar(30), r.jr_req_id) AS jr_req_id,
        r.jr_req_no,
        CONVERT(varchar(16), r.jr_req_upd_dt, 120) AS jr_req_date,
        r.jr_req_status,
        COALESCE(s.jr_status_name, r.jr_req_status) AS jr_status_name,
        s.jr_status_color,
        r.jr_req_work_type,
        r.jr_req_mc_code,
        r.jr_req_emp_name,
        CASE WHEN r.jr_req_cr_by IN (${Prisma.join(identityValues)}) THEN 1 ELSE 0 END AS is_creator,
        CASE WHEN r.jr_req_emp_no IN (${Prisma.join(identityValues)}) THEN 1 ELSE 0 END AS is_requester,
        CASE WHEN EXISTS (
          SELECT 1
          FROM dbo.jr_appr ap_role
          WHERE ap_role.jr_appr_req_id = r.jr_req_id
            AND ap_role.jr_appr_emp_no IN (${Prisma.join(identityValues)})
        ) THEN 1 ELSE 0 END AS is_approver,
        CASE WHEN EXISTS (
          SELECT 1
          FROM dbo.jr_assign a_role
          WHERE a_role.jr_asg_req_id = r.jr_req_id
            AND a_role.jr_asg_emp_no IN (${Prisma.join(identityValues)})
            AND a_role.jr_asg_status IN (${"ASSIGNED"}, ${"ACCEPTED"})
        ) THEN 1 ELSE 0 END AS is_technician,
        CASE WHEN EXISTS (
          SELECT 1
          FROM dbo.jr_assign_team t_role
          WHERE t_role.jr_team_req_id = r.jr_req_id
            AND t_role.jr_team_emp_no IN (${Prisma.join(identityValues)})
            AND t_role.jr_team_status = ${"ACTIVE"}
        ) THEN 1 ELSE 0 END AS is_team
      FROM dbo.jr_req r
      LEFT JOIN dbo.jr_status s
        ON s.jr_status_code = r.jr_req_status
      WHERE (
          ${monthRange ? 1 : 0} = 0
          OR (
            r.jr_req_upd_dt >= ${startDate}
            AND r.jr_req_upd_dt < ${endDate}
          )
        )
        AND r.jr_req_status <> ${"DRAFT"}
        AND ISNULL(r.jr_req_is_active, 1) = 1
        AND (
          ${isAdmin ? 1 : 0} = 1
          OR r.jr_req_cr_by IN (${Prisma.join(identityValues)})
          OR r.jr_req_emp_no IN (${Prisma.join(identityValues)})
          OR EXISTS (
            SELECT 1
            FROM dbo.jr_appr ap
            WHERE ap.jr_appr_req_id = r.jr_req_id
              AND ap.jr_appr_emp_no IN (${Prisma.join(identityValues)})
          )
          OR EXISTS (
            SELECT 1
            FROM dbo.jr_assign a
            WHERE a.jr_asg_req_id = r.jr_req_id
              AND a.jr_asg_emp_no IN (${Prisma.join(identityValues)})
              AND a.jr_asg_status IN (${"ASSIGNED"}, ${"ACCEPTED"})
          )
          OR EXISTS (
            SELECT 1
            FROM dbo.jr_assign_team t
            WHERE t.jr_team_req_id = r.jr_req_id
              AND t.jr_team_emp_no IN (${Prisma.join(identityValues)})
              AND t.jr_team_status = ${"ACTIVE"}
          )
          OR EXISTS (
            SELECT 1
            FROM STRING_SPLIT(COALESCE(r.jr_req_whoCanRead, ''), ',') reader
            WHERE UPPER(LTRIM(RTRIM(reader.value))) IN (${Prisma.join(normalizedIdentityValues)})
          )
        )
      ORDER BY r.jr_req_upd_dt DESC, r.jr_req_id DESC
    `,
  );
}

function getRelationLabels(row: JrListRow, isAdmin: boolean) {
  const labels: string[] = [];

  if (row.is_creator === 1) labels.push("ผู้สร้าง");
  if (row.is_requester === 1) labels.push("ผู้แจ้ง");
  if (row.is_approver === 1) labels.push("ผู้อนุมัติ");
  if (row.is_technician === 1) labels.push("ช่างรับงาน");
  if (row.is_team === 1) labels.push("ทีมช่าง");
  if (isAdmin && labels.length === 0) labels.push("Admin");

  return labels;
}

async function getUserIdentityValues(user: SessionUser) {
  const baseValues = [user.id, user.username, user.email].filter(isNonEmptyString);

  if (baseValues.length === 0) {
    return ["__unknown_user__"];
  }

  let employeeRows: Array<{
    emp_person_num: string | null;
    emp_scg_emp_id: string | null;
    emp_user_id: string | null;
    emp_email_bus: string | null;
  }> = [];

  try {
    employeeRows = await withFreshDb((db) =>
      db.$queryRaw<
        Array<{
          emp_person_num: string | null;
          emp_scg_emp_id: string | null;
          emp_user_id: string | null;
          emp_email_bus: string | null;
        }>
      >`
        SELECT TOP (1)
          emp_person_num,
          emp_scg_emp_id,
          emp_user_id,
          emp_email_bus
        FROM dbo.emp_mstr
        WHERE emp_person_num IN (${Prisma.join(baseValues)})
          OR emp_scg_emp_id IN (${Prisma.join(baseValues)})
          OR emp_user_id IN (${Prisma.join(baseValues)})
          OR emp_email_bus IN (${Prisma.join(baseValues)})
      `,
    );
  } catch (error) {
    console.warn("[my-jr] identity lookup failed, using session identity fallback", error);
  }

  const employee = employeeRows[0];

  return Array.from(
    new Set(
      [
        ...baseValues,
        employee?.emp_person_num,
        employee?.emp_scg_emp_id,
        employee?.emp_user_id,
        employee?.emp_email_bus,
      ]
        .filter(isNonEmptyString)
        .map((value) => value.trim()),
    ),
  );
}

function getNormalizedIdentityValues(values: string[]) {
  const normalizedValues = values
    .filter(isNonEmptyString)
    .flatMap((value) => {
      const trimmed = value.trim();

      return [trimmed, trimmed.toUpperCase(), trimmed.toLowerCase()];
    });

  return Array.from(new Set(normalizedValues)).filter(isNonEmptyString);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function SummaryCard({
  label,
  value,
  icon,
  dark = false,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
  dark?: boolean;
}) {
  return (
    <div
      className={[
        "flex min-h-20 items-center gap-3 px-4 py-3 sm:px-5",
        dark
          ? "bg-[#181b22] text-white"
          : "bg-white text-[#111827]",
      ].join(" ")}
    >
      <div className={[
        "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg",
        dark ? "bg-white/10 text-red-200" : "bg-red-50 text-[#7f1d1d]",
      ].join(" ")}>
        {icon}
      </div>
      <div className="min-w-0">
        <div className={dark ? "text-xs font-semibold text-slate-300" : "text-xs font-semibold text-slate-500"}>
          {label}
        </div>
        <div className="mt-0.5 text-2xl font-bold tabular-nums">{value}</div>
      </div>
    </div>
  );
}

function parseDraftData(value: string | null): JrDraftData {
  try {
    return {
      ...emptyJrDraftData(),
      ...(value ? (JSON.parse(value) as Partial<JrDraftData>) : {}),
    };
  } catch {
    return emptyJrDraftData();
  }
}

function parseDraftRowData(row: DraftListRow): JrDraftData {
  const draftData = parseDraftData(row.jr_req_draft_data);
  const parsedWorkDetail = parseStoredWorkDetail(row.jr_req_detail || "");

  return {
    ...draftData,
    jrNo: row.jr_req_no || "",
    requesterId: row.jr_req_emp_no || "",
    requesterName: row.jr_req_emp_name || "",
    requesterDepartment: row.jr_req_dept || "",
    requesterCostCenter: row.jr_req_cc || "",
    machineCode: row.jr_req_mc_code || "",
    requestDate: row.jr_req_need_dt || "",
    accountingCostType: row.jr_req_cost_type || "",
    budgetNo: row.jr_req_budget_no || "",
    costElement: row.jr_req_ac_code || "",
    costElementName: row.jr_req_ac_name || "",
    workType: row.jr_req_work_type || "",
    ranking: row.jr_req_rank || "",
    problemCode: parsedWorkDetail.problemCode,
    problemDetail: parsedWorkDetail.problemDetail,
    workDetail: parsedWorkDetail.workDetail,
    operationStatus: row.jr_req_op_status || "",
    approvers: draftData.approvers,
    attachmentTempIds: draftData.attachmentTempIds,
    attachmentNames: draftData.attachmentNames,
    attachmentCount: draftData.attachmentCount,
    attachmentMeta: draftData.attachmentMeta,
  };
}

function parseStoredWorkDetail(value: string) {
  const lines = value.split(/\r?\n/);
  const firstLine = lines[0]?.trim() ?? "";
  const problemPrefix = "ปัญหา:";
  const isProblemLine =
    firstLine.startsWith(problemPrefix) ||
    firstLine.toLowerCase().startsWith("problem:");

  if (!isProblemLine) {
    return { problemCode: "", problemDetail: "", workDetail: value };
  }

  const problemText = firstLine.replace(problemPrefix, "").replace(/^problem:/i, "").trim();
  const [problemCode = "", ...detailParts] = problemText.split(/\s+-\s+/);

  return {
    problemCode: problemCode.trim(),
    problemDetail: detailParts.join(" - ").trim(),
    workDetail: lines.slice(1).join("\n").trim(),
  };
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

function normalizeMonth(value: string) {
  if (/^\d{4}-\d{2}$/.test(value)) {
    return value;
  }

  return getBangkokMonthKey();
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

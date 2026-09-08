import Link from "next/link";
import { cookies } from "next/headers";
import { unstable_noStore as noStore } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import AppSidebar from "@/components/app-sidebar";
import FormSpeechSearchField from "@/components/form-speech-search-field";
import RouteMonthPicker from "@/components/route-month-picker";
import SubmitConfirmButton from "@/components/submit-confirm-button";
import UserIdentityBlock from "@/components/user-identity-block";
import { withFreshDb } from "@/lib/db-fresh";
import {
  type CompletedApprovalRow,
  getCompletedApprovalsForViewer,
  getPendingApprovalsForViewer,
  type PendingApprovalRow,
} from "@/lib/jr-approval";
import { verifySessionToken } from "@/lib/session";
import { ArrowDown, ArrowUp, CheckCircle2, Eye, RotateCcw, Stamp, XCircle } from "lucide-react";
import { withAppBasePath } from "@/lib/app-paths";

type ApprovalJrPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

type ApprovalView = "pending" | "done";
type ApprovalSortKey = "jrNo" | "date" | "requester" | "workType" | "step";
type SortDirection = "asc" | "desc";

const PAGE_SIZE = 10;

export const dynamic = "force-dynamic";

export default async function ApprovalJrPage({ searchParams }: ApprovalJrPageProps) {
  noStore();
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) redirect("/login");

  const user = await verifySessionToken(token);
  const params = (await searchParams) ?? {};
  const activeView: ApprovalView = getValue(params.view) === "done" ? "done" : "pending";
  const page = getPositiveInt(getValue(params.page), 1);
  const month = normalizeMonth(getValue(params.month));
  const requestedShowAllMonths = getValue(params.all) !== "0";
  const query = getValue(params.q).trim();
  const sortKey = normalizeSortKey(getValue(params.sort));
  const sortDirection = getValue(params.dir) === "asc" ? "asc" : "desc";
  const monthRange = requestedShowAllMonths ? undefined : getMonthRange(month);
  const [approvals, completedApprovals] = await Promise.all([
    getPendingApprovalsForViewer(user, monthRange),
    getCompletedApprovalsForViewer(user, monthRange),
  ]);
  const showAllMonths = requestedShowAllMonths;

  const filteredApprovals = filterApprovalRows(approvals, query);
  const filteredCompletedApprovals = filterApprovalRows(completedApprovals, query);
  const sortedApprovals = sortApprovalRows(filteredApprovals, sortKey, sortDirection);
  const sortedCompletedApprovals = sortApprovalRows(filteredCompletedApprovals, sortKey, sortDirection);
  const visibleCount =
    activeView === "pending" ? filteredApprovals.length : filteredCompletedApprovals.length;
  const pendingPageInfo = paginate(
    sortedApprovals,
    activeView === "pending" ? page : 1,
    PAGE_SIZE,
  );
  const donePageInfo = paginate(
    sortedCompletedApprovals,
    activeView === "done" ? page : 1,
    PAGE_SIZE,
  );

  return (
    <main className="flex min-h-screen bg-[#0f1115] text-[#111827]">
      <AppSidebar active="approval" />

      <section className="flex-1 bg-[#f4f4f5] p-8">
        <header className="mb-6 flex flex-col gap-5 rounded-xl border border-slate-200 bg-[#181b22] p-5 shadow-xl lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-red-300">
              Approval
            </p>
            <h1 className="mt-1 text-2xl font-bold text-white">รออนุมัติ</h1>
            <p className="text-sm text-slate-400">
              เอกสาร JR ที่ถึงลำดับอนุมัติของคุณแล้ว
            </p>
          </div>

          <UserIdentityBlock
            name={user.name as string}
            username={user.username as string}
            department={user.department}
            plantCode={user.plantCode}
            role="approval"
          />
        </header>

        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <div className="mb-5 flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#7f1d1d] text-white">
                <Stamp size={22} />
              </div>
              <div>
                <h2 className="text-xl font-bold text-[#111827]">
                  {activeView === "pending" ? "รายการที่ต้องอนุมัติ" : "รายการที่ดำเนินการแล้ว"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  ทั้งหมด {visibleCount} รายการ
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 xl:justify-end">
              <RouteMonthPicker
                basePath="/approval-jr"
                month={month}
                preserve={{
                  view: activeView === "done" ? "done" : undefined,
                  q: query || undefined,
                  all: "0",
                  sort: sortKey,
                  dir: sortDirection,
                }}
              />
              <Link
                href={getApprovalPageHref(activeView, 1, month, query, !showAllMonths, sortKey, sortDirection)}
                className={[
                  "flex h-11 items-center rounded-full border px-4 text-xs font-bold transition",
                  showAllMonths
                    ? "border-[#7f1d1d] bg-[#7f1d1d] text-white hover:bg-[#991b1b]"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100",
                ].join(" ")}
              >
                {showAllMonths ? "กลับมาเลือกเดือน" : "เอกสารทั้งหมด"}
              </Link>
              <div className="flex rounded-full border border-slate-200 bg-slate-50 p-1">
                <ApprovalTab
                  href={getApprovalPageHref("pending", 1, month, query, showAllMonths, sortKey, sortDirection)}
                  active={activeView === "pending"}
                  label="รออนุมัติ"
                  count={filteredApprovals.length}
                />
                <ApprovalTab
                  href={getApprovalPageHref("done", 1, month, query, showAllMonths, sortKey, sortDirection)}
                  active={activeView === "done"}
                  label="ดำเนินการแล้ว"
                  count={filteredCompletedApprovals.length}
                />
              </div>
            </div>
          </div>

          <form
            action={withAppBasePath("/approval-jr")}
            className="mb-5 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 md:grid-cols-[minmax(0,1fr)_auto]"
          >
            <input type="hidden" name="month" value={month} />
            {showAllMonths ? <input type="hidden" name="all" value="1" /> : null}
            {activeView === "done" ? <input type="hidden" name="view" value="done" /> : null}
            <input type="hidden" name="sort" value={sortKey} />
            <input type="hidden" name="dir" value={sortDirection} />
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-slate-500">ค้นหาเอกสาร</span>
              <FormSpeechSearchField
                name="q"
                defaultValue={query}
                placeholder="ค้นหา JR No., ชื่อผู้แจ้ง, แผนก, ประเภทงาน, รหัสเครื่องจักร..."
              />
            </label>
            {query ? (
              <Link
                href={getApprovalPageHref(activeView, 1, month, "", showAllMonths, sortKey, sortDirection)}
                className="flex h-10 items-center justify-center self-end rounded-md border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 hover:bg-slate-100"
              >
                ล้างคำค้น
              </Link>
            ) : null}
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <div className="grid min-w-[885px] grid-cols-[150px_145px_1fr_130px_90px_270px] bg-[#181b22] px-4 py-3 text-xs font-bold text-white">
              <ApprovalSortHeader label="JR No." sortKey="jrNo" activeSortKey={sortKey} direction={sortDirection} activeView={activeView} month={month} query={query} showAllMonths={showAllMonths} />
              <ApprovalSortHeader label="วันที่สร้าง" sortKey="date" activeSortKey={sortKey} direction={sortDirection} activeView={activeView} month={month} query={query} showAllMonths={showAllMonths} />
              <ApprovalSortHeader label="ผู้แจ้งงาน" sortKey="requester" activeSortKey={sortKey} direction={sortDirection} activeView={activeView} month={month} query={query} showAllMonths={showAllMonths} />
              <ApprovalSortHeader label="ประเภทงาน" sortKey="workType" activeSortKey={sortKey} direction={sortDirection} activeView={activeView} month={month} query={query} showAllMonths={showAllMonths} />
              <ApprovalSortHeader label="Step" sortKey="step" activeSortKey={sortKey} direction={sortDirection} activeView={activeView} month={month} query={query} showAllMonths={showAllMonths} />
              <div className="text-center">Action</div>
            </div>

            {activeView === "pending" && filteredApprovals.length > 0 ? (
              pendingPageInfo.items.map((approval) => (
                <article
                  key={`${approval.jr_req_id}-${approval.jr_appr_seq}`}
                  className="grid min-w-[885px] grid-cols-[150px_145px_1fr_130px_90px_270px] items-center border-t border-slate-200 px-4 py-3 text-sm"
                >
                  <div className="font-bold text-[#7f1d1d]">{approval.jr_req_no}</div>
                  <div className="font-semibold text-slate-600">{approval.jr_req_date}</div>
                  <div className="min-w-0">
                    <div className="truncate font-bold text-[#111827]">
                      {formatPersonDisplay(approval.jr_req_emp_name, approval.jr_req_emp_no)}
                    </div>
                    <div className="truncate text-xs text-slate-500">
                      {approval.jr_req_dept || "-"} / {approval.jr_req_mc_code || "-"}
                    </div>
                  </div>
                  <div className="truncate font-semibold text-slate-700">
                    {approval.jr_req_work_type || "-"}
                  </div>
                  <div>
                    <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                      Step {approval.jr_appr_seq}
                    </span>
                  </div>
                  <div className="flex flex-col gap-2">
                    <Link
                      href={`/preview-jr?jrId=${encodeURIComponent(approval.jr_req_id)}`}
                      className="flex h-8 w-full items-center justify-center gap-1 rounded-md border border-slate-300 bg-slate-50 px-2.5 text-xs font-bold text-[#111827] shadow-sm hover:bg-white"
                      title="ดูเอกสาร"
                      aria-label="ดูเอกสาร"
                    >
                      <Eye size={14} />
                      View
                    </Link>
                    <div className="grid grid-cols-3 gap-1.5">
                      <ApprovalTokenButton
                        jrId={approval.jr_req_id}
                        action="APPROVED"
                        label="Approve"
                        title="ยืนยันการอนุมัติ"
                        buttonTitle="อนุมัติ"
                        message="ต้องการเปิดหน้า Approve เพื่อกรอกความคิดเห็นก่อนยืนยันอนุมัติใช่หรือไม่?"
                        icon={<CheckCircle2 size={14} />}
                        className="flex h-8 w-full min-w-0 items-center justify-center gap-1 rounded-md bg-green-600 px-1.5 text-[11px] font-bold text-white shadow-sm hover:bg-green-700"
                      />
                      <ApprovalTokenButton
                        jrId={approval.jr_req_id}
                        action="REVISE"
                        label="Revise"
                        title="ยืนยันการส่งกลับแก้ไข"
                        buttonTitle="ส่งกลับแก้ไข"
                        message="ต้องการเปิดหน้า Revise เพื่อกรอกเหตุผลส่งกลับแก้ไขใช่หรือไม่?"
                        icon={<RotateCcw size={14} />}
                        className="flex h-8 w-full min-w-0 items-center justify-center gap-1 rounded-md bg-amber-500 px-1.5 text-[11px] font-bold text-white shadow-sm hover:bg-amber-600"
                      />
                      <ApprovalTokenButton
                        jrId={approval.jr_req_id}
                        action="REJECTED"
                        label="Reject"
                        title="ยืนยันการไม่อนุมัติ"
                        buttonTitle="ไม่อนุมัติ"
                        message="ต้องการเปิดหน้า Reject เพื่อกรอกเหตุผลไม่อนุมัติใช่หรือไม่?"
                        icon={<XCircle size={14} />}
                        className="flex h-8 w-full min-w-0 items-center justify-center gap-1 rounded-md bg-[#111827] px-1.5 text-[11px] font-bold text-white shadow-sm hover:bg-black"
                      />
                    </div>
                  </div>
                </article>
              ))
            ) : activeView === "done" && filteredCompletedApprovals.length > 0 ? (
              donePageInfo.items.map((approval) => (
                <article
                  key={`${approval.jr_req_id}-${approval.jr_appr_seq}-${approval.jr_appr_status}`}
                  className="grid min-w-[885px] grid-cols-[150px_145px_1fr_130px_90px_270px] items-center border-t border-slate-200 px-4 py-3 text-sm"
                >
                  <div className="font-bold text-[#7f1d1d]">{approval.jr_req_no}</div>
                  <div className="font-semibold text-slate-600">
                    {approval.jr_appr_dt || approval.jr_req_date}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate font-bold text-[#111827]">
                      {formatPersonDisplay(approval.jr_req_emp_name, approval.jr_req_emp_no)}
                    </div>
                    <div className="truncate text-xs text-slate-500">
                      {approval.jr_appr_remark || approval.jr_req_dept || "-"}
                    </div>
                  </div>
                  <div className="truncate font-semibold text-slate-700">
                    {approval.jr_req_work_type || "-"}
                  </div>
                  <div>
                    <span className={getCompletedStatusClass(approval.jr_appr_status)}>
                      {getCompletedStatusLabel(approval.jr_appr_status)}
                    </span>
                  </div>
                  <div className="flex justify-center">
                    <Link
                      href={`/preview-jr?jrId=${encodeURIComponent(approval.jr_req_id)}`}
                      className="flex h-9 items-center gap-2 rounded-md bg-[#111827] px-3 text-xs font-bold text-white shadow-sm hover:bg-black"
                    >
                      <Eye size={14} />
                      View
                    </Link>
                  </div>
                </article>
              ))
            ) : (
              <div className="border-t border-slate-200 px-4 py-10 text-center text-sm font-semibold text-slate-500">
                {activeView === "pending"
                  ? "ยังไม่มีเอกสารที่ถึงลำดับอนุมัติของคุณ"
                  : "ยังไม่มีรายการที่ดำเนินการแล้ว"}
              </div>
            )}
          </div>
          <ApprovalPager
            activeView={activeView}
            month={month}
            query={query}
            showAllMonths={showAllMonths}
            page={activeView === "pending" ? pendingPageInfo.page : donePageInfo.page}
            totalPages={
              activeView === "pending" ? pendingPageInfo.totalPages : donePageInfo.totalPages
            }
            total={visibleCount}
            sortKey={sortKey}
            sortDirection={sortDirection}
          />
        </section>
      </section>
    </main>
  );
}

function ApprovalTab({
  href,
  active,
  label,
  count,
}: {
  href: string;
  active: boolean;
  label: string;
  count: number;
}) {
  return (
    <Link
      href={href}
      className={[
        "flex h-9 items-center gap-2 rounded-full px-4 text-xs font-bold transition",
        active ? "bg-[#111827] text-white shadow-sm" : "text-slate-600 hover:bg-white",
      ].join(" ")}
    >
      {label}
      <span
        className={[
          "rounded-full px-2 py-0.5 text-[11px]",
          active ? "bg-white text-[#111827]" : "bg-white text-slate-500",
        ].join(" ")}
      >
        {count}
      </span>
    </Link>
  );
}

function ApprovalPager({
  activeView,
  month,
  query,
  showAllMonths,
  page,
  totalPages,
  total,
  sortKey,
  sortDirection,
}: {
  activeView: ApprovalView;
  month: string;
  query: string;
  showAllMonths: boolean;
  page: number;
  totalPages: number;
  total: number;
  sortKey: ApprovalSortKey;
  sortDirection: SortDirection;
}) {
  const safeTotalPages = Math.max(1, totalPages);
  const pages = getVisiblePages(page, safeTotalPages);

  if (total <= PAGE_SIZE) return null;

  return (
    <div className="mt-4 flex min-h-9 items-center justify-between gap-3 overflow-x-auto text-xs font-semibold text-slate-600">
      <span className="shrink-0 whitespace-nowrap">
        Page {page} / {safeTotalPages} ({total} items)
      </span>
      <div className="flex shrink-0 flex-nowrap items-center gap-1 whitespace-nowrap">
        <ApprovalPageLink
          href={getApprovalPageHref(activeView, 1, month, query, showAllMonths, sortKey, sortDirection)}
          disabled={page <= 1}
        >
          {"<<"}
        </ApprovalPageLink>
        <ApprovalPageLink
          href={getApprovalPageHref(activeView, page - 1, month, query, showAllMonths, sortKey, sortDirection)}
          disabled={page <= 1}
        >
          {"<"}
        </ApprovalPageLink>
        {pages.map((item, index) =>
          item === "dots" ? (
            <span key={`dots-${index}`} className="px-1 text-slate-400">
              ...
            </span>
          ) : (
            <ApprovalPageLink
              key={item}
              href={getApprovalPageHref(activeView, item, month, query, showAllMonths, sortKey, sortDirection)}
              active={item === page}
            >
              {item}
            </ApprovalPageLink>
          ),
        )}
        <ApprovalPageLink
          href={getApprovalPageHref(activeView, page + 1, month, query, showAllMonths, sortKey, sortDirection)}
          disabled={page >= safeTotalPages}
        >
          {">"}
        </ApprovalPageLink>
        <ApprovalPageLink
          href={getApprovalPageHref(activeView, safeTotalPages, month, query, showAllMonths, sortKey, sortDirection)}
          disabled={page >= safeTotalPages}
        >
          {">>"}
        </ApprovalPageLink>
      </div>
    </div>
  );
}

function ApprovalPageLink({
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
      <span className="flex h-8 min-w-8 cursor-not-allowed items-center justify-center rounded-md border border-slate-300 bg-white px-2 text-xs font-bold text-slate-400 opacity-50">
        {children}
      </span>
    );
  }

  return (
    <Link
      href={href}
      className={[
        "flex h-8 min-w-8 items-center justify-center rounded-md border px-2 text-xs font-bold",
        active
          ? "border-[#7f1d1d] bg-[#7f1d1d] text-white"
          : "border-slate-300 bg-white text-[#111827] hover:bg-red-50",
      ].join(" ")}
    >
      {children}
    </Link>
  );
}

function ApprovalTokenButton({
  jrId,
  action,
  label,
  title,
  buttonTitle,
  message,
  icon,
  className,
}: {
  jrId: string;
  action: "APPROVED" | "REVISE" | "REJECTED";
  label: string;
  title: string;
  buttonTitle: string;
  message: string;
  icon: React.ReactNode;
  className: string;
}) {
  return (
    <form action={withAppBasePath("/api/jr-approval-link")} method="post">
      <input type="hidden" name="jrId" value={jrId} />
      <input type="hidden" name="action" value={action} />
      <SubmitConfirmButton
        title={title}
        message={message}
        confirmLabel={label}
        icon={icon}
        className={className}
        buttonTitle={buttonTitle}
      >
        <span>{label}</span>
      </SubmitConfirmButton>
    </form>
  );
}

function getCompletedStatusLabel(status: string | null) {
  switch (status) {
    case "APPROVED":
      return "Approved";
    case "REVISE":
      return "Revise";
    case "REJECTED":
      return "Reject";
    default:
      return status || "-";
  }
}

function getCompletedStatusClass(status: string | null) {
  const base = "rounded-full px-3 py-1 text-xs font-bold";

  switch (status) {
    case "APPROVED":
      return `${base} bg-green-100 text-green-700`;
    case "REVISE":
      return `${base} bg-amber-100 text-amber-800`;
    case "REJECTED":
      return `${base} bg-red-100 text-red-700`;
    default:
      return `${base} bg-slate-100 text-slate-600`;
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

function getPositiveInt(value: string, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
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

function getApprovalPageHref(
  activeView: ApprovalView,
  page: number,
  month: string,
  query = "",
  showAllMonths = false,
  sortKey: ApprovalSortKey = "date",
  sortDirection: SortDirection = "desc",
) {
  const params = new URLSearchParams();

  if (activeView === "done") {
    params.set("view", "done");
  }

  params.set("month", month);
  params.set("page", page.toString());
  params.set("all", showAllMonths ? "1" : "0");
  if (query.trim()) {
    params.set("q", query.trim());
  }
  params.set("sort", sortKey);
  params.set("dir", sortDirection);

  return `/approval-jr?${params.toString()}`;
}

function ApprovalSortHeader({
  label,
  sortKey,
  activeSortKey,
  direction,
  activeView,
  month,
  query,
  showAllMonths,
}: {
  label: string;
  sortKey: ApprovalSortKey;
  activeSortKey: ApprovalSortKey;
  direction: SortDirection;
  activeView: ApprovalView;
  month: string;
  query: string;
  showAllMonths: boolean;
}) {
  const isActive = activeSortKey === sortKey;
  const nextDirection: SortDirection = isActive && direction === "asc" ? "desc" : "asc";
  const Icon = direction === "asc" ? ArrowUp : ArrowDown;

  return (
    <Link
      href={getApprovalPageHref(activeView, 1, month, query, showAllMonths, sortKey, nextDirection)}
      className="flex items-center gap-1 text-left text-white transition hover:text-red-200 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-red-300"
      aria-label={`เรียง ${label} ${nextDirection === "asc" ? "จากน้อยไปมาก" : "จากมากไปน้อย"}`}
    >
      <span>{label}</span>
      {isActive ? <Icon size={14} aria-hidden="true" /> : null}
    </Link>
  );
}

function normalizeSortKey(value: string): ApprovalSortKey {
  return ["jrNo", "date", "requester", "workType", "step"].includes(value)
    ? value as ApprovalSortKey
    : "date";
}

function sortApprovalRows<T extends PendingApprovalRow | CompletedApprovalRow>(
  rows: T[],
  sortKey: ApprovalSortKey,
  direction: SortDirection,
) {
  const collator = new Intl.Collator("th", { numeric: true, sensitivity: "base" });

  return [...rows].sort((left, right) => {
    const comparison = collator.compare(
      getApprovalSortValue(left, sortKey),
      getApprovalSortValue(right, sortKey),
    );
    return direction === "asc" ? comparison : -comparison;
  });
}

function getApprovalSortValue(
  row: PendingApprovalRow | CompletedApprovalRow,
  sortKey: ApprovalSortKey,
) {
  switch (sortKey) {
    case "jrNo": return row.jr_req_no || "";
    case "date": return "jr_appr_dt" in row ? row.jr_appr_dt || row.jr_req_date || "" : row.jr_req_date || "";
    case "requester": return row.jr_req_emp_name || row.jr_req_emp_no || "";
    case "workType": return row.jr_req_work_type || "";
    case "step": return String(row.jr_appr_seq ?? "").padStart(8, "0");
  }
}

function filterApprovalRows<T extends PendingApprovalRow | CompletedApprovalRow>(
  rows: T[],
  query: string,
) {
  const keyword = normalizeSearch(query);

  if (!keyword) return rows;

  return rows.filter((row) =>
    [
      row.jr_req_no,
      row.jr_req_date,
      row.jr_req_emp_no,
      row.jr_req_emp_name,
      row.jr_req_dept,
      row.jr_req_work_type,
      row.jr_req_mc_code,
      row.jr_status_name,
      "jr_appr_status" in row ? row.jr_appr_status : "",
      "jr_appr_remark" in row ? row.jr_appr_remark : "",
      "jr_appr_dt" in row ? row.jr_appr_dt : "",
      `step ${row.jr_appr_seq}`,
      `ขั้น ${row.jr_appr_seq}`,
    ].some((value) => normalizeSearch(value ?? "").includes(keyword)),
  );
}

function normalizeSearch(value: string) {
  return value.trim().toLocaleLowerCase("th-TH");
}


// Retained for targeted production diagnostics when approval identity mapping is investigated.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
async function getApprovalDebugInfo(
  user: { id?: string | null; username?: string | null; email?: string | null },
  dateRange?: { startDate: string; endDate: string },
) {
  const lookupValues = Array.from(
    new Set(
      [user.id, user.username, user.email]
        .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
        .flatMap((value) => {
          const trimmed = value.trim();
          return [trimmed, trimmed.toUpperCase(), trimmed.toLowerCase()];
        }),
    ),
  );

  const identityRows = lookupValues.length
    ? await withFreshDb((db) =>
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
          WHERE emp_user_id IN (${Prisma.join(lookupValues)})
             OR emp_email_bus IN (${Prisma.join(lookupValues)})
             OR emp_person_num IN (${Prisma.join(lookupValues)})
             OR emp_scg_emp_id IN (${Prisma.join(lookupValues)})
        `,
      )
    : [];

  const identities = Array.from(
    new Set(
      [
        user.id,
        user.username,
        user.email,
        identityRows[0]?.emp_person_num,
        identityRows[0]?.emp_scg_emp_id,
        identityRows[0]?.emp_user_id,
        identityRows[0]?.emp_email_bus,
      ]
        .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
        .map((value) => value.trim()),
    ),
  );

  const lookupIds = identities.length > 0 ? identities : ["__approval_no_match__"];
  const [pendingRows, doneRows, dbRows, pendingSampleRows, doneSampleRows] = await withFreshDb(
    (db) =>
      Promise.all([
        db.$queryRaw<Array<{ total: number }>>`
          SELECT COUNT(*) AS total
          FROM dbo.jr_req r
          JOIN dbo.jr_appr ap
            ON ap.jr_appr_req_id = r.jr_req_id
          WHERE r.jr_req_status = ${"WAIT_APPROVE"}
            AND ISNULL(r.jr_req_is_active, 1) = 1
            AND (${dateRange?.startDate ?? null} IS NULL OR r.jr_req_cr_dt >= ${dateRange?.startDate ?? null})
            AND (${dateRange?.endDate ?? null} IS NULL OR r.jr_req_cr_dt < ${dateRange?.endDate ?? null})
            AND ap.jr_appr_status = ${"WAIT"}
            AND ap.jr_appr_emp_no IN (${Prisma.join(lookupIds)})
            AND ap.jr_appr_seq = (
              SELECT MIN(next_ap.jr_appr_seq)
              FROM dbo.jr_appr next_ap
              WHERE next_ap.jr_appr_req_id = r.jr_req_id
                AND next_ap.jr_appr_status = ${"WAIT"}
            )
        `,
        db.$queryRaw<Array<{ total: number }>>`
          SELECT COUNT(*) AS total
          FROM dbo.jr_req r
          JOIN dbo.jr_appr ap
            ON ap.jr_appr_req_id = r.jr_req_id
          WHERE ISNULL(r.jr_req_is_active, 1) = 1
            AND (${dateRange?.startDate ?? null} IS NULL OR r.jr_req_cr_dt >= ${dateRange?.startDate ?? null})
            AND (${dateRange?.endDate ?? null} IS NULL OR r.jr_req_cr_dt < ${dateRange?.endDate ?? null})
            AND ap.jr_appr_status IN (${"APPROVED"}, ${"REVISE"}, ${"REJECTED"})
            AND ap.jr_appr_emp_no IN (${Prisma.join(lookupIds)})
        `,
        db.$queryRaw<Array<{ db_name: string | null }>>`
          SELECT DB_NAME() AS db_name
        `,
        db.$queryRaw<Array<{ jr_req_no: string | null }>>`
          SELECT TOP (5) r.jr_req_no
          FROM dbo.jr_req r
          JOIN dbo.jr_appr ap
            ON ap.jr_appr_req_id = r.jr_req_id
          WHERE r.jr_req_status = ${"WAIT_APPROVE"}
            AND ISNULL(r.jr_req_is_active, 1) = 1
            AND (${dateRange?.startDate ?? null} IS NULL OR r.jr_req_cr_dt >= ${dateRange?.startDate ?? null})
            AND (${dateRange?.endDate ?? null} IS NULL OR r.jr_req_cr_dt < ${dateRange?.endDate ?? null})
            AND ap.jr_appr_status = ${"WAIT"}
            AND ap.jr_appr_emp_no IN (${Prisma.join(lookupIds)})
            AND ap.jr_appr_seq = (
              SELECT MIN(next_ap.jr_appr_seq)
              FROM dbo.jr_appr next_ap
              WHERE next_ap.jr_appr_req_id = r.jr_req_id
                AND next_ap.jr_appr_status = ${"WAIT"}
            )
          ORDER BY r.jr_req_cr_dt ASC, r.jr_req_id ASC
        `,
        db.$queryRaw<Array<{ jr_req_no: string | null }>>`
          SELECT TOP (5) r.jr_req_no
          FROM dbo.jr_req r
          JOIN dbo.jr_appr ap
            ON ap.jr_appr_req_id = r.jr_req_id
          WHERE ISNULL(r.jr_req_is_active, 1) = 1
            AND (${dateRange?.startDate ?? null} IS NULL OR r.jr_req_cr_dt >= ${dateRange?.startDate ?? null})
            AND (${dateRange?.endDate ?? null} IS NULL OR r.jr_req_cr_dt < ${dateRange?.endDate ?? null})
            AND ap.jr_appr_status IN (${"APPROVED"}, ${"REVISE"}, ${"REJECTED"})
            AND ap.jr_appr_emp_no IN (${Prisma.join(lookupIds)})
          ORDER BY ap.jr_appr_dt DESC, r.jr_req_id DESC
        `,
      ]),
  );

  return {
    identities,
    dbName: dbRows[0]?.db_name ?? null,
    pendingCount: Number(pendingRows[0]?.total ?? 0),
    doneCount: Number(doneRows[0]?.total ?? 0),
    pendingRows: pendingSampleRows.map((row) => row.jr_req_no || "-"),
    doneRows: doneSampleRows.map((row) => row.jr_req_no || "-"),
  };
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
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const pages = new Set<number>([1, totalPages]);
  const start = Math.max(2, page - 2);
  const end = Math.min(totalPages - 1, page + 2);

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

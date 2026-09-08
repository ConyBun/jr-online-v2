"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock3,
  ArrowDown,
  ArrowUp,
  Edit3,
  Eye,
  FileText,
  RotateCcw,
  Search,
  Send,
  SlidersHorizontal,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import LookupPagination from "@/components/lookup-pagination";
import SpeechSearchButton from "@/components/speech-search-button";
import SubmitConfirmButton from "@/components/submit-confirm-button";
import { withAppBasePath } from "@/lib/app-paths";

export type MyJrDraftItem = {
  id: string;
  jrNo: string | null;
  status: string;
  statusName: string;
  statusColor: string | null;
  workType: string;
  machineCode: string;
  requesterName: string;
  requesterDepartment: string;
  updatedAt: string;
  missingFields: string[];
};

export type MyJrSubmittedItem = {
  id: string;
  jrNo: string;
  createdAt: string;
  status: string;
  statusName: string;
  statusColor: string | null;
  workType: string | null;
  machineCode: string | null;
  requesterName: string | null;
  relationLabels: string[];
};

type MyJrListsProps = {
  drafts: MyJrDraftItem[];
  submitted: MyJrSubmittedItem[];
  fallbackUserName: string;
  month: string;
  showAllMonths: boolean;
  activeView: "action" | "all";
  initialDraftPage: number;
  initialSubmittedPage: number;
};

type SubmittedSortKey = "jrNo" | "workType" | "createdAt" | "requesterName" | "status";
type SortDirection = "asc" | "desc";

const PAGE_SIZE = 8;

export default function MyJrLists({
  drafts,
  submitted,
  fallbackUserName,
  month,
  showAllMonths,
  activeView,
  initialDraftPage,
  initialSubmittedPage,
}: MyJrListsProps) {
  const router = useRouter();
  const [keyword, setKeyword] = useState("");
  const [draftOpen, setDraftOpen] = useState(drafts.length > 0);
  const [submittedOpen, setSubmittedOpen] = useState(submitted.length > 0);
  const [draftPage, setDraftPage] = useState(initialDraftPage);
  const [submittedPage, setSubmittedPage] = useState(initialSubmittedPage);
  const [submittedSortKey, setSubmittedSortKey] = useState<SubmittedSortKey>("createdAt");
  const [submittedSortDirection, setSubmittedSortDirection] = useState<SortDirection>("desc");
  const normalizedKeyword = normalizeSearch(keyword);

  const filteredDrafts = useMemo(
    () =>
      drafts.filter((draft) =>
        includesKeyword(
          [
            "draft",
            draft.jrNo,
            draft.status,
            draft.statusName,
            draft.workType,
            draft.machineCode,
            draft.requesterName,
            draft.requesterDepartment,
            draft.updatedAt,
            ...draft.missingFields,
          ],
          normalizedKeyword,
        ),
      ),
    [drafts, normalizedKeyword],
  );
  const filteredSubmitted = useMemo(
    () =>
      submitted.filter((jr) => {
        return includesKeyword(
          [
            jr.jrNo,
            jr.createdAt,
            jr.status,
            jr.statusName,
            jr.workType,
            jr.machineCode,
            jr.requesterName,
            ...jr.relationLabels,
          ],
          normalizedKeyword,
        );
      }),
    [submitted, normalizedKeyword],
  );
  const sortedSubmitted = useMemo(
    () =>
      [...filteredSubmitted].sort((left, right) => {
        const comparison = new Intl.Collator("th", { numeric: true, sensitivity: "base" }).compare(
          getSubmittedSortValue(left, submittedSortKey),
          getSubmittedSortValue(right, submittedSortKey),
        );

        return submittedSortDirection === "asc" ? comparison : -comparison;
      }),
    [filteredSubmitted, submittedSortDirection, submittedSortKey],
  );
  const draftPageInfo = paginate(filteredDrafts, draftPage);
  const submittedPageInfo = paginate(sortedSubmitted, submittedPage);
  const draftReturnHref = getMyJrReturnHref(activeView, month, showAllMonths, "draftPage", draftPageInfo.page);
  const submittedReturnHref = getMyJrReturnHref(activeView, month, showAllMonths, "submittedPage", submittedPageInfo.page);
  const visibleResultCount =
    filteredDrafts.length + (activeView === "all" ? filteredSubmitted.length : 0);

  const updateKeyword = (value: string) => {
    setKeyword(value);
    setDraftPage(1);
    setSubmittedPage(1);
  };

  const toggleAllMonths = () => {
    const params = new URLSearchParams();

    if (activeView === "action") {
      params.set("view", "action");
    }

    if (!showAllMonths) {
      params.set("all", "1");
    } else {
      params.set("month", month);
    }

    router.push(`/my-jr?${params.toString()}`);
  };

  const changeSubmittedSort = (nextSortKey: SubmittedSortKey) => {
    setSubmittedSortDirection((currentDirection) =>
      submittedSortKey === nextSortKey && currentDirection === "asc" ? "desc" : "asc",
    );
    setSubmittedSortKey(nextSortKey);
    setSubmittedPage(1);
  };

  const updateView = (view: "action" | "all") => {
    const params = new URLSearchParams();

    if (showAllMonths) {
      params.set("all", "1");
    } else {
      params.set("month", month);
    }

    if (view === "action") {
      params.set("view", "action");
    }

    router.push(`/my-jr?${params.toString()}`);
  };

  return (
    <section className="space-y-5">
      <div className="rounded-xl bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-bold text-[#111827]">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-slate-100 text-[#7f1d1d]">
              <SlidersHorizontal size={16} aria-hidden="true" />
            </span>
            ค้นหาและกรองเอกสาร
          </div>
          <span aria-live="polite" className="sr-only text-xs font-semibold text-slate-500 sm:not-sr-only sm:block">
            พบ {visibleResultCount} รายการ
          </span>
        </div>
        <div className="grid items-end gap-3 lg:grid-cols-[200px_auto_minmax(280px,1fr)]">
          <form action={withAppBasePath("/my-jr")} method="get" className="block">
            {activeView === "action" ? <input type="hidden" name="view" value="action" /> : null}
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-500">
                เดือน
              </span>
              <input
                type="month"
                name="month"
                defaultValue={month}
                onClick={(event) => {
                  try {
                    event.currentTarget.showPicker?.();
                  } catch {
                    // The browser will keep its native month input behavior.
                  }
                }}
                onChange={(event) => {
                  if (event.currentTarget.value) {
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
                className="h-11 w-full cursor-pointer rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-[#111827] outline-none transition-colors focus:border-[#7f1d1d] focus:ring-1 focus:ring-[#7f1d1d]"
              />
            </label>
          </form>

          <button
            type="button"
            onClick={toggleAllMonths}
            className={[
              "h-11 rounded-md border px-4 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7f1d1d] focus-visible:ring-offset-2",
              showAllMonths
                ? "border-[#7f1d1d] bg-[#7f1d1d] text-white hover:bg-[#991b1b]"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100",
            ].join(" ")}
          >
            {showAllMonths ? "กลับมาเลือกเดือน" : "ดูทุกเดือน"}
          </button>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-500">
              ค้นหา
            </span>
            <div className="flex h-11">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={17} aria-hidden="true" />
                <input
                  value={keyword}
                  onChange={(event) => updateKeyword(event.target.value)}
                  placeholder="ค้นหา JR No., รายการ, ผู้แจ้ง, สถานะ หรืออื่นๆ..."
                  className="h-full w-full min-w-0 rounded-l-md border border-r-0 border-slate-300 bg-white py-2 pl-10 pr-12 text-sm font-semibold text-[#111827] outline-none transition-colors placeholder:font-normal placeholder:text-slate-500 focus:border-[#7f1d1d] focus:ring-1 focus:ring-[#7f1d1d]"
                />
                {keyword ? (
                  <button
                    type="button"
                    onClick={() => updateKeyword("")}
                    aria-label="ล้างคำค้นหา"
                    className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7f1d1d]"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                ) : null}
              </div>
              <SpeechSearchButton
                onText={updateKeyword}
                title="พูดเพื่อค้นหาใบ JR"
                className="h-11 rounded-r-md"
              />
            </div>
          </label>
        </div>

        <div className="mt-4 flex flex-col gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:items-center">
          <span className="text-xs font-semibold text-slate-500">สถานะงาน</span>
          <div className="flex w-full rounded-md border border-slate-200 bg-slate-50 p-1 sm:w-auto">
            <ViewButton
              active={activeView === "action"}
              label="ต้องดำเนินการ"
              count={drafts.length}
              onClick={() => updateView("action")}
            />
            <ViewButton
              active={activeView === "all"}
              label="ทั้งหมด"
              count={drafts.length + submitted.length}
              onClick={() => updateView("all")}
            />
          </div>
        </div>

      </div>

      {drafts.length > 0 ? (
      <CollapsibleSection
        icon={<Clock3 size={16} />}
        eyebrow="งานของฉัน"
        title="เอกสารที่ต้องดำเนินการต่อ"
        count={filteredDrafts.length}
        open={draftOpen}
        onToggle={() => setDraftOpen((current) => !current)}
      >
        {filteredDrafts.length > 0 ? (
          <>
            <DraftTable
              drafts={draftPageInfo.items}
              fallbackUserName={fallbackUserName}
              returnHref={draftReturnHref}
            />
            <LookupPagination
              page={draftPageInfo.page}
              totalPages={draftPageInfo.totalPages}
              total={filteredDrafts.length}
              onGoPage={setDraftPage}
            />
          </>
        ) : (
          <EmptyState
            text="ไม่พบ Draft ที่ตรงกับคำค้นหา"
            actionLabel="ล้างคำค้นหา"
            onAction={() => updateKeyword("")}
          />
        )}
      </CollapsibleSection>
      ) : null}

      {activeView === "all" && submitted.length > 0 ? (
      <CollapsibleSection
        icon={<FileText size={16} />}
        eyebrow="เกี่ยวข้องกับฉัน"
        title="เอกสาร JR ที่เกี่ยวข้องกับคุณ"
        count={filteredSubmitted.length}
        open={submittedOpen}
        onToggle={() => setSubmittedOpen((current) => !current)}
      >
        {filteredSubmitted.length > 0 ? (
          <>
            <SubmittedTable
              submitted={submittedPageInfo.items}
              returnHref={submittedReturnHref}
              sortKey={submittedSortKey}
              sortDirection={submittedSortDirection}
              onSort={changeSubmittedSort}
            />
            <LookupPagination
              page={submittedPageInfo.page}
              totalPages={submittedPageInfo.totalPages}
              total={filteredSubmitted.length}
              onGoPage={setSubmittedPage}
            />
          </>
        ) : (
          <EmptyState
            text="ไม่พบ JR ที่ตรงกับคำค้นหา"
            actionLabel="ล้างคำค้นหา"
            onAction={() => updateKeyword("")}
          />
        )}
      </CollapsibleSection>
      ) : null}

      {activeView === "action" && drafts.length === 0 ? (
        <EmptyState
          text="ไม่มีเอกสารที่ต้องดำเนินการในช่วงเวลานี้"
          actionLabel="ดูเอกสารทั้งหมด"
          onAction={() => updateView("all")}
        />
      ) : null}

      {activeView === "all" && drafts.length === 0 && submitted.length === 0 ? (
        <EmptyState
          text="ยังไม่มีรายการในเดือนที่เลือก"
          actionLabel={showAllMonths ? "สร้างเอกสาร JR ใหม่" : "ดูเอกสารทุกเดือน"}
          actionHref={showAllMonths ? "/create-jr" : undefined}
          onAction={showAllMonths ? undefined : toggleAllMonths}
        />
      ) : null}
    </section>
  );
}

function ViewButton({
  active,
  label,
  count,
  onClick,
}: {
  active: boolean;
  label: string;
  count: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={[
        "flex min-h-11 flex-1 items-center justify-center gap-2 rounded px-3 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7f1d1d] focus-visible:ring-offset-1 sm:flex-none",
        active
          ? "bg-[#7f1d1d] text-white"
          : "text-slate-600 hover:bg-white hover:text-[#111827]",
      ].join(" ")}
    >
      <span>{label}</span>
      <span
        className={[
          "min-w-6 rounded-full px-1.5 py-0.5 text-center text-xs",
          active ? "bg-white/20 text-white" : "bg-slate-200 text-slate-700",
        ].join(" ")}
      >
        {count}
      </span>
    </button>
  );
}

function CollapsibleSection({
  icon,
  eyebrow,
  title,
  count,
  open,
  onToggle,
  children,
}: {
  icon: React.ReactNode;
  eyebrow: string;
  title: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-[#7f1d1d]">
            {icon}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-bold text-[#7f1d1d]">
              {eyebrow}
              <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] tabular-nums text-[#7f1d1d]">
                {count}
              </span>
            </div>
            <h2 className="mt-0.5 text-base font-bold text-[#111827] sm:text-lg">{title}</h2>
          </div>
        </div>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="flex h-11 shrink-0 items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-xs font-bold text-[#111827] transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7f1d1d] focus-visible:ring-offset-2"
        >
          {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          {open ? "ซ่อน" : "แสดง"}
        </button>
      </div>

      {open ? children : null}
    </div>
  );
}

function DraftTable({
  drafts,
  fallbackUserName,
  returnHref,
}: {
  drafts: MyJrDraftItem[];
  fallbackUserName: string;
  returnHref: string;
}) {
  return (
    <>
      <div className="divide-y divide-slate-200 border-y border-slate-200 md:hidden">
        {drafts.map((draft) => {
          const isRevise = draft.status === "REVISE";
          const canSubmit = draft.missingFields.length === 0;

          return (
            <article key={draft.id} className="py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-bold text-[#111827]">
                    {isRevise ? draft.jrNo || "JR ที่ต้องแก้ไข" : "Draft JR"}
                  </div>
                  <div className="mt-1 line-clamp-2 text-sm font-semibold text-slate-700">
                    {draft.workType || "ยังไม่เลือกประเภทงาน"}
                  </div>
                </div>
                <StatusBadge
                  status={draft.status}
                  statusName={isRevise ? draft.statusName : "Draft"}
                  statusColor={isRevise ? draft.statusColor : "slate"}
                />
              </div>

              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                <div>
                  <dt className="text-slate-500">เครื่องจักร</dt>
                  <dd className="mt-0.5 truncate font-semibold text-slate-700">
                    {draft.machineCode || "-"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">อัปเดตล่าสุด</dt>
                  <dd className="mt-0.5 font-semibold text-slate-700">{draft.updatedAt}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-slate-500">ผู้แจ้ง / หน่วยงาน</dt>
                  <dd className="mt-0.5 truncate font-semibold text-slate-700">
                    {draft.requesterName || fallbackUserName}
                    {draft.requesterDepartment ? ` · ${draft.requesterDepartment}` : ""}
                  </dd>
                </div>
              </dl>

              {!canSubmit && !isRevise ? (
                <div className="mt-3 rounded-md bg-red-50 px-3 py-2 text-xs font-semibold text-[#7f1d1d]">
                  ต้องกรอกเพิ่ม: {draft.missingFields.slice(0, 3).join(", ")}
                  {draft.missingFields.length > 3 ? ` และอีก ${draft.missingFields.length - 3} รายการ` : ""}
                </div>
              ) : null}

              <DraftActions draft={draft} canSubmit={canSubmit} returnHref={returnHref} className="mt-4 grid grid-cols-2 gap-2" />
            </article>
          );
        })}
      </div>

      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 md:block">
        <div className="grid min-w-[1020px] grid-cols-[1.2fr_1fr_150px_420px] bg-[#181b22] px-4 py-3 text-xs font-bold text-white">
          <div>รายการ</div>
          <div>ผู้แจ้ง / หน่วยงาน</div>
          <div>อัปเดตล่าสุด</div>
          <div className="text-center">จัดการ</div>
        </div>
        {drafts.map((draft) => {
          const isRevise = draft.status === "REVISE";
          const canSubmit = draft.missingFields.length === 0;

          return (
            <article
              key={draft.id}
              className="grid min-w-[1020px] grid-cols-[1.2fr_1fr_150px_420px] items-center border-t border-slate-200 px-4 py-3 text-sm transition-colors hover:bg-slate-50"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <div className="font-bold text-[#111827]">
                    {isRevise ? draft.jrNo || "JR ที่ต้องแก้ไข" : "Draft JR"}
                  </div>
                  <StatusBadge
                    status={draft.status}
                    statusName={isRevise ? draft.statusName : "Draft"}
                    statusColor={isRevise ? draft.statusColor : "slate"}
                  />
                </div>
                <div className="mt-1 truncate text-slate-500">
                  {draft.workType || "ยังไม่เลือกประเภทงาน"} / {draft.machineCode || "ยังไม่ระบุเครื่องจักร"}
                </div>
                {!canSubmit && !isRevise ? (
                  <div className="mt-1 text-xs font-semibold text-[#7f1d1d]">
                    ต้องกรอกเพิ่ม: {draft.missingFields.slice(0, 3).join(", ")}
                    {draft.missingFields.length > 3 ? "..." : ""}
                  </div>
                ) : null}
              </div>
              <div className="min-w-0">
                <div className="truncate font-semibold">{draft.requesterName || fallbackUserName}</div>
                <div className="truncate text-xs text-slate-500">{draft.requesterDepartment || "-"}</div>
              </div>
              <div className="text-xs text-slate-500">{draft.updatedAt}</div>
              <DraftActions draft={draft} canSubmit={canSubmit} returnHref={returnHref} className="flex justify-end gap-2" />
            </article>
          );
        })}
      </div>
    </>
  );
}

function SubmittedTable({
  submitted,
  sortKey,
  sortDirection,
  onSort,
  returnHref,
}: {
  submitted: MyJrSubmittedItem[];
  sortKey: SubmittedSortKey;
  sortDirection: SortDirection;
  onSort: (sortKey: SubmittedSortKey) => void;
  returnHref: string;
}) {
  return (
    <>
      <div className="divide-y divide-slate-200 border-y border-slate-200 md:hidden">
        {submitted.map((jr) => (
          <article key={jr.id} className="py-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-bold text-[#111827]">{jr.jrNo}</div>
                <div className="mt-1 line-clamp-2 text-sm font-semibold text-slate-700">
                  {jr.workType || "ไม่ระบุรายการ"}
                </div>
              </div>
              <StatusBadge status={jr.status} statusName={jr.statusName} statusColor={jr.statusColor} />
            </div>

            <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
              <div>
                <dt className="text-slate-500">เครื่องจักร</dt>
                <dd className="mt-0.5 truncate font-semibold text-slate-700">{jr.machineCode || "-"}</dd>
              </div>
              <div>
                <dt className="text-slate-500">อัปเดตล่าสุด</dt>
                <dd className="mt-0.5 font-semibold text-slate-700">{jr.createdAt}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-slate-500">ผู้แจ้ง</dt>
                <dd className="mt-0.5 truncate font-semibold text-slate-700">{jr.requesterName || "-"}</dd>
              </div>
            </dl>

            {jr.relationLabels.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {jr.relationLabels.map((label) => (
                  <span key={label} className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-bold text-[#7f1d1d]">
                    {label}
                  </span>
                ))}
              </div>
            ) : null}

            <SubmittedActions jr={jr} returnHref={returnHref} className="mt-4 flex gap-2" />
          </article>
        ))}
      </div>

      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 md:block">
        <div className="grid min-w-[1120px] grid-cols-[170px_1fr_150px_150px_170px_130px_120px] bg-[#181b22] px-4 py-3 text-xs font-bold text-white">
          <SortableSubmittedHeader label="JR No." sortKey="jrNo" activeSortKey={sortKey} direction={sortDirection} onSort={onSort} />
          <SortableSubmittedHeader label="รายการ" sortKey="workType" activeSortKey={sortKey} direction={sortDirection} onSort={onSort} />
          <SortableSubmittedHeader label="อัปเดตล่าสุด" sortKey="createdAt" activeSortKey={sortKey} direction={sortDirection} onSort={onSort} />
          <SortableSubmittedHeader label="ผู้แจ้ง" sortKey="requesterName" activeSortKey={sortKey} direction={sortDirection} onSort={onSort} />
          <div>เกี่ยวข้องในฐานะ</div>
          <SortableSubmittedHeader label="สถานะ" sortKey="status" activeSortKey={sortKey} direction={sortDirection} onSort={onSort} className="justify-center" />
          <div className="text-center">จัดการ</div>
        </div>
        {submitted.map((jr) => (
          <article
            key={jr.id}
            className="grid min-w-[1120px] grid-cols-[170px_1fr_150px_150px_170px_130px_120px] items-center border-t border-slate-200 px-4 py-3 text-sm transition-colors hover:bg-slate-50"
          >
            <div className="font-bold text-[#111827]">{jr.jrNo}</div>
            <div className="min-w-0">
              <div className="truncate font-semibold">{jr.workType || "-"}</div>
              <div className="truncate text-xs text-slate-500">เครื่องจักร: {jr.machineCode || "-"}</div>
            </div>
            <div className="text-xs text-slate-500">{jr.createdAt}</div>
            <div className="truncate text-xs text-slate-600">{jr.requesterName || "-"}</div>
            <div className="flex flex-wrap gap-1.5">
              {jr.relationLabels.length > 0 ? (
                jr.relationLabels.map((label) => (
                  <span key={label} className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-bold text-[#7f1d1d]">
                    {label}
                  </span>
                ))
              ) : (
                <span className="text-xs text-slate-400">-</span>
              )}
            </div>
            <div className="text-center">
              <StatusBadge status={jr.status} statusName={jr.statusName} statusColor={jr.statusColor} />
            </div>
            <SubmittedActions jr={jr} returnHref={returnHref} className="flex justify-center gap-2" />
          </article>
        ))}
      </div>
    </>
  );
}

function DraftActions({
  draft,
  canSubmit,
  returnHref,
  className,
}: {
  draft: MyJrDraftItem;
  canSubmit: boolean;
  returnHref: string;
  className: string;
}) {
  const isRevise = draft.status === "REVISE";
  const submitTitle = canSubmit ? "ส่ง JR เพื่ออนุมัติ" : `กรอกข้อมูลไม่ครบ: ${draft.missingFields.join(", ")}`;
  const previewHref = isRevise
    ? `/preview-jr?jrId=${encodeURIComponent(draft.id)}&from=my-jr&returnTo=${encodeURIComponent(returnHref)}`
    : `/preview-jr?draftId=${encodeURIComponent(draft.id)}&from=my-jr&returnTo=${encodeURIComponent(returnHref)}`;
  const editHref = isRevise
    ? `/create-jr?jrId=${encodeURIComponent(draft.id)}`
    : `/create-jr?draftId=${encodeURIComponent(draft.id)}`;

  return (
    <div className={className}>
      <Link href={previewHref} className={secondaryActionClass}>
        <Eye size={15} aria-hidden="true" />
        ดูเอกสาร
      </Link>
      <Link href={editHref} className={secondaryActionClass}>
        <Edit3 size={15} aria-hidden="true" />
        แก้ไข
      </Link>
      {!isRevise ? (
        <form action={withAppBasePath("/api/jr-drafts/delete")} method="post">
          <input type="hidden" name="draftId" value={draft.id} />
          <SubmitConfirmButton
            title="ยืนยันการลบ Draft"
            message="เมื่อลบแล้วจะไม่สามารถกู้คืน Draft นี้ได้ ต้องการลบต่อหรือไม่?"
            confirmLabel="ลบ Draft"
            cancelLabel="ยกเลิก"
            icon={<Trash2 size={15} aria-hidden="true" />}
            className={`${dangerActionClass} w-full`}
          >
            ลบ Draft
          </SubmitConfirmButton>
        </form>
      ) : null}
      {!isRevise ? (
        <form action={withAppBasePath("/api/jr-requests")} method="post">
          <input type="hidden" name="draftId" value={draft.id} />
          <span title={submitTitle} className="block h-full">
            <SubmitConfirmButton
              title="ยืนยันการส่ง JR"
              message="ต้องการส่ง JR และแจ้งผู้อนุมัติทางอีเมลใช่หรือไม่?"
              confirmLabel="ส่ง JR"
              cancelLabel="ยกเลิก"
              disabled={!canSubmit}
              buttonTitle={submitTitle}
              icon={<Send size={15} aria-hidden="true" />}
              className={`${primaryActionClass} w-full`}
            >
              ส่งอนุมัติ
            </SubmitConfirmButton>
          </span>
        </form>
      ) : null}
    </div>
  );
}

function SubmittedActions({
  jr,
  returnHref,
  className,
}: {
  jr: MyJrSubmittedItem;
  returnHref: string;
  className: string;
}) {
  return (
    <div className={className}>
      <Link href={`/preview-jr?jrId=${encodeURIComponent(jr.id)}&from=my-jr&returnTo=${encodeURIComponent(returnHref)}`} className={secondaryActionClass}>
        <Eye size={15} aria-hidden="true" />
        ดูเอกสาร
      </Link>
      {jr.status === "REVISE" ? (
        <Link href={`/create-jr?jrId=${encodeURIComponent(jr.id)}`} className={primaryActionClass}>
          <Edit3 size={15} aria-hidden="true" />
          แก้ไข
        </Link>
      ) : null}
    </div>
  );
}

function StatusBadge({
  status,
  statusName,
  statusColor,
}: {
  status: string;
  statusName: string;
  statusColor: string | null;
}) {
  return (
    <span
      className={[
        "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold",
        getStatusClass(statusColor),
      ].join(" ")}
    >
      <StatusIcon status={status} />
      {statusName}
    </span>
  );
}

function StatusIcon({ status }: { status: string }) {
  const normalized = status.toUpperCase();

  if (normalized.includes("REJECT") || normalized.includes("CANCEL")) {
    return <XCircle size={13} aria-hidden="true" />;
  }

  if (normalized.includes("REVISE") || normalized.includes("RECALL")) {
    return <RotateCcw size={13} aria-hidden="true" />;
  }

  if (["APPROVED", "ACCEPTED", "CLOSED"].includes(normalized)) {
    return <CheckCircle2 size={13} aria-hidden="true" />;
  }

  return <Clock3 size={13} aria-hidden="true" />;
}

function EmptyState({
  text,
  actionLabel,
  actionHref,
  onAction,
}: {
  text: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
}) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
      <FileText className="mx-auto mb-3 text-slate-400" size={34} />
      <div className="font-semibold text-[#111827]">{text}</div>
      {actionLabel && actionHref ? (
        <Link href={actionHref} className="mt-4 inline-flex h-11 items-center rounded-md bg-[#7f1d1d] px-4 text-sm font-bold text-white hover:bg-[#991b1b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7f1d1d] focus-visible:ring-offset-2">
          {actionLabel}
        </Link>
      ) : null}
      {actionLabel && onAction ? (
        <button type="button" onClick={onAction} className="mt-4 h-11 rounded-md border border-slate-300 bg-white px-4 text-sm font-bold text-[#111827] hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7f1d1d] focus-visible:ring-offset-2">
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}

const secondaryActionClass =
  "flex h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 text-xs font-bold text-[#111827] transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7f1d1d] focus-visible:ring-offset-2";
const primaryActionClass =
  "flex h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-[#7f1d1d] px-3 text-xs font-bold text-white transition-colors hover:bg-[#991b1b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7f1d1d] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600";
const dangerActionClass =
  "flex h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-red-700 px-3 text-xs font-bold text-white transition-colors hover:bg-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2";

function paginate<T>(items: T[], requestedPage: number) {
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const page = Math.min(Math.max(requestedPage, 1), totalPages);
  const start = (page - 1) * PAGE_SIZE;

  return {
    page,
    totalPages,
    items: items.slice(start, start + PAGE_SIZE),
  };
}

function includesKeyword(values: Array<string | null | undefined>, keyword: string) {
  if (!keyword) return true;

  const keywordVariants = getKeywordVariants(keyword);

  return values.some((value) => {
    const normalizedValue = normalizeSearch(value ?? "");
    return keywordVariants.some(
      (variant) => normalizedValue.includes(variant) || variant.includes(normalizedValue),
    );
  });
}

function SortableSubmittedHeader({
  label,
  sortKey,
  activeSortKey,
  direction,
  onSort,
  className = "",
}: {
  label: string;
  sortKey: SubmittedSortKey;
  activeSortKey: SubmittedSortKey;
  direction: SortDirection;
  onSort: (sortKey: SubmittedSortKey) => void;
  className?: string;
}) {
  const isActive = activeSortKey === sortKey;
  const Icon = direction === "asc" ? ArrowUp : ArrowDown;

  return (
    <button
      type="button"
      onClick={() => onSort(sortKey)}
      className={`flex items-center gap-1 text-left text-white transition hover:text-red-200 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-red-300 ${className}`}
      aria-label={`เรียง ${label} ${isActive && direction === "asc" ? "จากมากไปน้อย" : "จากน้อยไปมาก"}`}
    >
      <span>{label}</span>
      {isActive ? <Icon size={14} aria-hidden="true" /> : null}
    </button>
  );
}

function getSubmittedSortValue(item: MyJrSubmittedItem, sortKey: SubmittedSortKey) {
  switch (sortKey) {
    case "jrNo":
      return item.jrNo;
    case "workType":
      return item.workType || "";
    case "createdAt":
      return item.createdAt;
    case "requesterName":
      return item.requesterName || "";
    case "status":
      return item.statusName || item.status;
  }
}

function getMyJrReturnHref(
  activeView: MyJrListsProps["activeView"],
  month: string,
  showAllMonths: boolean,
  pageKey?: "draftPage" | "submittedPage",
  page?: number,
) {
  const params = new URLSearchParams();

  if (activeView === "action") {
    params.set("view", "action");
  }

  if (showAllMonths) {
    params.set("all", "1");
  } else {
    params.set("month", month);
  }

  if (pageKey && page && page > 1) {
    params.set(pageKey, page.toString());
  }

  return `/my-jr?${params.toString()}`;
}

function normalizeSearch(value: string) {
  return value
    .trim()
    .toLocaleLowerCase("th-TH")
    .replace(/[๐-๙]/g, (digit) => String("๐๑๒๓๔๕๖๗๘๙".indexOf(digit)))
    .replace(/[\u0e30-\u0e3a\u0e40-\u0e4e]/g, "")
    .replace(/[^a-z0-9ก-ฮ]+/g, "");
}

function getKeywordVariants(keyword: string) {
  const normalizedKeyword = normalizeSearch(keyword);
  const variants = new Set([normalizedKeyword]);

  for (const [canonicalValue, aliases] of WORK_TYPE_SEARCH_ALIASES) {
    const normalizedAliases = aliases.map(normalizeSearch);
    if (
      normalizedAliases.some(
        (alias) => normalizedKeyword.includes(alias) || alias.includes(normalizedKeyword),
      )
    ) {
      variants.add(canonicalValue);
    }
  }

  return Array.from(variants).filter(Boolean);
}

const WORK_TYPE_SEARCH_ALIASES: Array<[string, string[]]> = [
  [
    "breakdown",
    [
      "breakdown",
      "เบรกดาวน",
      "เบรคดาวน",
      "เบกดาวน",
      "เครองเสย",
      "งานเสย",
      "งานbreakdown",
    ],
  ],
  [
    "capex",
    [
      "capex",
      "ซเอเพก",
      "ซเอเพค",
      "แคปเอก",
      "แคปเอกซ",
      "งบประมาณ",
      "งานงบประมาณ",
    ],
  ],
  [
    "repair",
    [
      "repair",
      "rep",
      "รแพร",
      "รเพร",
      "ซอมทวไป",
      "แจงซอม",
      "งานแจงซอม",
    ],
  ],
  [
    "งานรงดวน",
    [
      "งานเรงดวน",
      "เรงดวน",
      "ดวน",
      "repem",
      "emergency",
    ],
  ],
  [
    "งานความปลอดภย",
    [
      "งานความปลอดภย",
      "ความปลอดภย",
      "เซฟต",
      "เซฟตี้",
      "safety",
    ],
  ],
];

function getStatusClass(color: string | null) {
  switch (color) {
    case "gray":
    case "slate":
      return "bg-slate-200 text-slate-800";
    case "zinc":
      return "bg-zinc-200 text-zinc-800";
    case "green":
      return "bg-green-100 text-green-800";
    case "emerald":
      return "bg-emerald-100 text-emerald-800";
    case "teal":
      return "bg-teal-100 text-teal-800";
    case "red":
      return "bg-red-100 text-red-800";
    case "rose":
      return "bg-rose-100 text-rose-800";
    case "blue":
      return "bg-blue-100 text-blue-800";
    case "amber":
      return "bg-amber-100 text-amber-800";
    case "orange":
      return "bg-orange-100 text-orange-800";
    case "yellow":
      return "bg-yellow-100 text-yellow-800";
    case "purple":
      return "bg-purple-100 text-purple-800";
    default:
      return "bg-slate-200 text-slate-800";
  }
}

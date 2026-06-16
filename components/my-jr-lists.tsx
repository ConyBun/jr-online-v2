"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock3,
  Edit3,
  Eye,
  FileText,
  Search,
  Send,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import LookupPagination from "@/components/lookup-pagination";
import SubmitConfirmButton from "@/components/submit-confirm-button";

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
};

const PAGE_SIZE = 8;

export default function MyJrLists({
  drafts,
  submitted,
  fallbackUserName,
  month,
  showAllMonths,
}: MyJrListsProps) {
  const router = useRouter();
  const [keyword, setKeyword] = useState("");
  const [draftOpen, setDraftOpen] = useState(drafts.length > 0);
  const [submittedOpen, setSubmittedOpen] = useState(submitted.length > 0);
  const [draftPage, setDraftPage] = useState(1);
  const [submittedPage, setSubmittedPage] = useState(1);
  const monthInputRef = useRef<HTMLInputElement>(null);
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
      submitted.filter((jr) =>
        includesKeyword(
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
        ),
      ),
    [submitted, normalizedKeyword],
  );
  const draftPageInfo = paginate(filteredDrafts, draftPage);
  const submittedPageInfo = paginate(filteredSubmitted, submittedPage);

  const updateKeyword = (value: string) => {
    setKeyword(value);
    setDraftPage(1);
    setSubmittedPage(1);
  };

  const updateMonth = (value: string) => {
    if (!value) return;

    const params = new URLSearchParams();
    params.set("month", value);
    router.push(`/my-jr?${params.toString()}`);
  };

  const toggleAllMonths = () => {
    const params = new URLSearchParams();

    if (!showAllMonths) {
      params.set("all", "1");
    } else {
      params.set("month", month);
    }

    router.push(`/my-jr?${params.toString()}`);
  };

  const openMonthPicker = () => {
    const input = monthInputRef.current;

    if (!input) return;

    input.focus();

    try {
      input.showPicker?.();
    } catch {
      // Browsers only allow showPicker from a direct click/tap gesture.
    }
  };

  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#7f1d1d]">
          <SlidersHorizontal size={16} />
          ตัวกรองเอกสาร
        </div>
        <div className="grid gap-4 md:grid-cols-[220px_auto_1fr]">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-500">
              เดือน
            </span>
            <div
              role="button"
              tabIndex={0}
              onClick={openMonthPicker}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  openMonthPicker();
                }
              }}
              className="h-10 w-full cursor-pointer rounded-md border border-slate-300 bg-white px-3 focus-within:border-[#7f1d1d] focus:outline-none"
            >
              <input
                ref={monthInputRef}
                type="month"
                value={month}
                onClick={(event) => {
                  event.stopPropagation();
                  openMonthPicker();
                }}
                onChange={(event) => updateMonth(event.target.value)}
                className="h-full w-full cursor-pointer border-0 bg-transparent text-sm font-semibold text-[#111827] outline-none"
              />
            </div>
          </label>

          <button
            type="button"
            onClick={toggleAllMonths}
            className={[
              "mt-5 h-10 rounded-md border px-4 text-sm font-bold transition",
              showAllMonths
                ? "border-[#7f1d1d] bg-[#7f1d1d] text-white hover:bg-[#991b1b]"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100",
            ].join(" ")}
          >
            {showAllMonths ? "กลับมาเลือกเดือน" : "เอกสารทั้งหมด"}
          </button>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-500">
              Search
            </span>
            <div className="flex h-10">
              <input
                value={keyword}
                onChange={(event) => updateKeyword(event.target.value)}
                placeholder="ค้นหา JR No., รายการ, ผู้แจ้ง, สถานะ หรืออื่นๆ..."
                className="min-w-0 flex-1 rounded-l-md border border-r-0 border-slate-300 bg-white px-3 text-sm font-semibold text-[#111827] outline-none focus:border-[#7f1d1d]"
              />
              <div className="flex w-12 items-center justify-center rounded-r-md bg-[#7f1d1d] text-white">
                <Search size={18} />
              </div>
            </div>
          </label>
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
            />
            <LookupPagination
              page={draftPageInfo.page}
              totalPages={draftPageInfo.totalPages}
              total={filteredDrafts.length}
              onGoPage={setDraftPage}
            />
          </>
        ) : (
          <EmptyState text="ยังไม่มี Draft ที่ตรงกับคำค้นหา" />
        )}
      </CollapsibleSection>
      ) : null}

      {submitted.length > 0 ? (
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
            <SubmittedTable submitted={submittedPageInfo.items} />
            <LookupPagination
              page={submittedPageInfo.page}
              totalPages={submittedPageInfo.totalPages}
              total={filteredSubmitted.length}
              onGoPage={setSubmittedPage}
            />
          </>
        ) : (
          <EmptyState text="ยังไม่มี JR ที่ตรงกับคำค้นหา" />
        )}
      </CollapsibleSection>
      ) : null}

      {drafts.length === 0 && submitted.length === 0 ? (
        <EmptyState text="ยังไม่มีรายการในเดือนที่เลือก" />
      ) : null}
    </section>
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
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#7f1d1d]">
            {icon}
            {eyebrow}
            <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] tracking-normal text-[#7f1d1d]">
              {count}
            </span>
          </div>
          <h2 className="mt-1 text-xl font-bold text-[#111827]">{title}</h2>
        </div>
        <button
          type="button"
          onClick={onToggle}
          className="flex h-9 items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-xs font-bold text-[#111827] hover:bg-slate-100"
        >
          {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          {open ? "Hide" : "Show"}
        </button>
      </div>

      {open ? children : null}
    </div>
  );
}

function DraftTable({
  drafts,
  fallbackUserName,
}: {
  drafts: MyJrDraftItem[];
  fallbackUserName: string;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200">
      <div className="grid grid-cols-[1.2fr_1fr_150px_380px] bg-[#181b22] px-4 py-3 text-xs font-bold text-white">
        <div>รายการ</div>
        <div>ผู้แจ้ง / หน่วยงาน</div>
        <div>อัปเดตล่าสุด</div>
        <div className="text-center">จัดการ</div>
      </div>
      {drafts.map((draft) => {
        const isRevise = draft.status === "REVISE";
        const canSubmit = draft.missingFields.length === 0;
        const submitTitle = canSubmit
          ? "Submit JR"
          : `กรอกข้อมูลไม่ครบ: ${draft.missingFields.join(", ")}`;

        return (
          <article
            key={draft.id}
            className="grid grid-cols-[1.2fr_1fr_150px_380px] items-center border-t border-slate-200 px-4 py-3 text-sm"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <div className="font-bold text-[#111827]">
                  {isRevise ? draft.jrNo || "Revise JR" : "Draft JR"}
                </div>
                <span
                  className={[
                    "inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold",
                    isRevise ? getStatusClass(draft.statusColor) : "bg-slate-200 text-slate-800",
                  ].join(" ")}
                >
                  {isRevise ? draft.statusName : "Draft"}
                </span>
              </div>
              <div className="mt-1 truncate text-slate-500">
                {draft.workType || "ยังไม่เลือกประเภทงาน"} /{" "}
                {draft.machineCode || "ยังไม่ระบุเครื่องจักร"}
              </div>
              {!canSubmit && !isRevise ? (
                <div className="mt-1 text-xs font-semibold text-[#7f1d1d]">
                  กรอกข้อมูลเพิ่มก่อน Submit: {draft.missingFields.slice(0, 3).join(", ")}
                  {draft.missingFields.length > 3 ? "..." : ""}
                </div>
              ) : null}
            </div>
            <div className="min-w-0">
              <div className="truncate font-semibold">
                {draft.requesterName || fallbackUserName}
              </div>
              <div className="truncate text-xs text-slate-500">
                {draft.requesterDepartment || "-"}
              </div>
            </div>
            <div className="text-xs text-slate-500">{draft.updatedAt}</div>
            <div className="flex justify-end gap-2">
              <Link
                href={
                  isRevise
                    ? `/preview-jr?jrId=${encodeURIComponent(draft.id)}`
                    : `/preview-jr?draftId=${encodeURIComponent(draft.id)}`
                }
                className="flex h-9 items-center gap-1 rounded-md border border-slate-300 bg-white px-3 text-xs font-bold text-[#111827] hover:bg-slate-100"
              >
                <Eye size={14} />
                Preview
              </Link>
              <Link
                href={
                  isRevise
                    ? `/create-jr?jrId=${encodeURIComponent(draft.id)}`
                    : `/create-jr?draftId=${encodeURIComponent(draft.id)}`
                }
                className="flex h-9 items-center gap-1 rounded-md border border-slate-300 bg-white px-3 text-xs font-bold text-[#111827] hover:bg-slate-100"
              >
                <Edit3 size={14} />
                Edit
              </Link>
              <form action="/api/jr-drafts/delete" method="post" className={isRevise ? "hidden" : ""}>
                <input type="hidden" name="draftId" value={draft.id} />
                <button className="flex h-9 items-center gap-1 rounded-md bg-[#3f3f46] px-3 text-xs font-bold text-white hover:bg-[#27272a]">
                  <Trash2 size={14} />
                  Delete
                </button>
              </form>
              <form action="/api/jr-requests" method="post" className={isRevise ? "hidden" : ""}>
                <input type="hidden" name="draftId" value={draft.id} />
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
  );
}

function SubmittedTable({ submitted }: { submitted: MyJrSubmittedItem[] }) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200">
      <div className="grid grid-cols-[170px_1fr_150px_150px_170px_130px_120px] bg-[#181b22] px-4 py-3 text-xs font-bold text-white">
        <div>JR No.</div>
        <div>รายการ</div>
        <div>อัปเดตล่าสุด</div>
        <div>ผู้แจ้ง</div>
        <div>เกี่ยวข้องในฐานะ</div>
        <div className="text-center">Status</div>
        <div className="text-center">จัดการ</div>
      </div>
      {submitted.map((jr) => (
        <article
          key={jr.id}
          className="grid grid-cols-[170px_1fr_150px_150px_170px_130px_120px] items-center border-t border-slate-200 px-4 py-3 text-sm"
        >
          <div className="font-bold text-[#111827]">{jr.jrNo}</div>
          <div className="min-w-0">
            <div className="truncate font-semibold">{jr.workType || "-"}</div>
            <div className="truncate text-xs text-slate-500">
              เครื่องจักร: {jr.machineCode || "-"}
            </div>
          </div>
          <div className="text-xs text-slate-500">{jr.createdAt}</div>
          <div className="truncate text-xs text-slate-600">
            {jr.requesterName || "-"}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {jr.relationLabels.length > 0 ? (
              jr.relationLabels.map((label) => (
                <span
                  key={label}
                  className="rounded-full border border-red-100 bg-red-50 px-2 py-0.5 text-[11px] font-bold text-[#7f1d1d]"
                >
                  {label}
                </span>
              ))
            ) : (
              <span className="text-xs text-slate-400">-</span>
            )}
          </div>
          <div className="text-center">
            <span
              className={[
                "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold",
                getStatusClass(jr.statusColor),
              ].join(" ")}
            >
              <CheckCircle2 size={13} />
              {jr.statusName}
            </span>
          </div>
          <div className="flex justify-center gap-2">
            <Link
              href={`/preview-jr?jrId=${encodeURIComponent(jr.id)}`}
              className="flex h-9 items-center gap-1 rounded-md border border-slate-300 bg-white px-3 text-xs font-bold text-[#111827] hover:bg-slate-100"
            >
              <Eye size={14} />
              View
            </Link>
            {jr.status === "REVISE" ? (
              <Link
                href={`/create-jr?jrId=${encodeURIComponent(jr.id)}`}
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

  return values.some((value) => normalizeSearch(value ?? "").includes(keyword));
}

function normalizeSearch(value: string) {
  return value.trim().toLocaleLowerCase("th-TH");
}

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

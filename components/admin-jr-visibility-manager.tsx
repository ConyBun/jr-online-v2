"use client";

import { type FormEvent, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, Save, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import SubmitConfirmButton from "@/components/submit-confirm-button";
import { withAppBasePath } from "@/lib/app-paths";
import type { AdminJrVisibilityRow } from "@/lib/jr-visibility";

type VisibilityFilter = "ALL" | "VISIBLE" | "HIDDEN";
type SortKey = "jrNo" | "workDetail" | "status" | "updatedAt";
type SortDirection = "asc" | "desc";

const visibilityFilters: Array<{ value: VisibilityFilter; label: string }> = [
  { value: "ALL", label: "ทั้งหมด" },
  { value: "VISIBLE", label: "แสดงบนเว็บ" },
  { value: "HIDDEN", label: "ซ่อนจากเว็บ" },
];

export default function AdminJrVisibilityManager({ rows }: { rows: AdminJrVisibilityRow[] }) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<VisibilityFilter>("ALL");
  const [sortKey, setSortKey] = useState<SortKey>("updatedAt");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [visibility, setVisibility] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(rows.map((row) => [row.id, row.isActive])),
  );
  const [submitError, setSubmitError] = useState("");
  const normalizedQuery = query.trim().toLowerCase();
  const filteredRows = useMemo(
    () =>
      rows.filter((row) => {
        const isActive = visibility[row.id] ?? row.isActive;
        const matchesFilter =
          filter === "ALL" ||
          (filter === "VISIBLE" && isActive) ||
          (filter === "HIDDEN" && !isActive);
        const matchesQuery = [row.jrNo, row.requesterName, row.workDetail, row.status]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(normalizedQuery);

        return matchesFilter && matchesQuery;
      }),
    [filter, normalizedQuery, rows, visibility],
  );
  const sortedRows = useMemo(
    () =>
      [...filteredRows].sort((left, right) => {
        const comparison = getSortValue(left, sortKey).localeCompare(getSortValue(right, sortKey), "th", {
          numeric: true,
          sensitivity: "base",
        });

        return sortDirection === "asc" ? comparison : -comparison;
      }),
    [filteredRows, sortDirection, sortKey],
  );
  const changeSort = (nextSortKey: SortKey) => {
    setSortDirection((currentDirection) =>
      sortKey === nextSortKey && currentDirection === "asc" ? "desc" : "asc",
    );
    setSortKey(nextSortKey);
  };
  const changes = rows
    .filter((row) => (visibility[row.id] ?? row.isActive) !== row.isActive)
    .map((row) => ({ jrId: row.id, isActive: visibility[row.id] ?? row.isActive }));

  async function submitVisibility(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError("");
    const form = event.currentTarget;
    const formAction = form.getAttribute("action");

    if (!formAction) {
      setSubmitError("ไม่พบปลายทางสำหรับบันทึกการแสดงผลเอกสาร JR");
      return;
    }

    try {
      const response = await fetch(formAction, {
        method: "POST",
        body: new FormData(form),
        headers: { Accept: "application/json", "x-jr-client-request": "1" },
      });
      const responseText = await response.text();
      const result = response.headers.get("content-type")?.includes("application/json") && responseText
        ? (JSON.parse(responseText) as { success?: boolean; error?: string })
        : null;

      if (!response.ok || !result?.success) {
        throw new Error(result?.error || "ระบบตอบกลับไม่ถูกต้อง กรุณาลองทำรายการอีกครั้ง");
      }

      router.refresh();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "ไม่สามารถบันทึกการแสดงผลเอกสาร JR ได้");
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-xl font-bold text-[#111827]">จัดการการแสดงผลเอกสาร JR</h2>
          <p className="mt-1 text-sm leading-6 text-slate-500">
            ซ่อนรายการทดสอบหรือเอกสารที่คีย์ผิดจากหน้าผู้ใช้ โดยข้อมูลและประวัติยังคงอยู่
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsOpen((current) => !current)}
          aria-expanded={isOpen}
          className="flex h-10 items-center justify-center gap-2 rounded-md bg-[#111827] px-4 text-sm font-bold text-white hover:bg-black"
        >
          {isOpen ? "หุบรายการเอกสาร" : "จัดการเอกสาร JR"}
          {isOpen ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
        </button>
      </div>

      {isOpen ? (
        <form action={withAppBasePath("/api/admin/jr-visibility")} method="post" onSubmit={submitVisibility} className="mt-5">
          <input type="hidden" name="changes" value={JSON.stringify(changes)} />

          {submitError ? (
            <div role="alert" className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">
              {submitError}
            </div>
          ) : null}

          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex flex-wrap gap-2" role="group" aria-label="กรองการแสดงผลเอกสาร">
              <div className="flex flex-wrap gap-2" role="group" aria-label="กรองการแสดงผลเอกสาร">
                {visibilityFilters.map((option) => {
                  const isSelected = filter === option.value;

                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setFilter(option.value)}
                      className={[
                        "h-9 rounded-md border px-3 text-xs font-bold transition",
                        isSelected
                          ? "border-[#7f1d1d] bg-[#7f1d1d] text-white"
                          : "border-slate-300 bg-white text-slate-700 hover:border-[#7f1d1d] hover:text-[#7f1d1d]",
                      ].join(" ")}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex h-10 w-full overflow-hidden rounded-md border border-slate-300 bg-white lg:w-80">
              <span className="flex w-10 items-center justify-center text-slate-400">
                <Search size={16} />
              </span>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="ค้นหา JR No., ผู้แจ้ง, สถานะ"
                className="min-w-0 flex-1 pr-3 text-sm font-semibold text-[#111827] outline-none placeholder:text-slate-500"
              />
            </label>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-semibold text-slate-500">
              พบ {sortedRows.length} รายการ, เปลี่ยนแปลงแล้ว {changes.length} รายการ
            </p>
            <SubmitConfirmButton
              disabled={changes.length === 0}
              title="ยืนยันการบันทึกการแสดงผล"
              message={`ต้องการบันทึกการแสดงผลเอกสาร ${changes.length} รายการใช่หรือไม่? ข้อมูลเอกสารจะไม่ถูกลบ`}
              confirmLabel="บันทึกการแสดงผล"
              cancelLabel="ยกเลิก"
              className="flex h-10 items-center gap-2 rounded-md bg-[#7f1d1d] px-4 text-sm font-bold text-white hover:bg-[#991b1b] disabled:cursor-not-allowed disabled:bg-slate-300"
              icon={<Save size={16} />}
            >
              บันทึกการแสดงผล
            </SubmitConfirmButton>
          </div>

          <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
            <div className="grid min-w-[900px] grid-cols-[150px_1fr_140px_150px_150px] bg-[#181b22] px-4 py-3 text-xs font-bold text-white">
              <SortHeader label="JR No." sortKey="jrNo" activeSortKey={sortKey} direction={sortDirection} onSort={changeSort} />
              <SortHeader label="รายละเอียด" sortKey="workDetail" activeSortKey={sortKey} direction={sortDirection} onSort={changeSort} />
              <SortHeader label="สถานะ" sortKey="status" activeSortKey={sortKey} direction={sortDirection} onSort={changeSort} />
              <SortHeader label="อัปเดตล่าสุด" sortKey="updatedAt" activeSortKey={sortKey} direction={sortDirection} onSort={changeSort} />
              <div className="text-center">แสดงบนเว็บ</div>
            </div>
            {sortedRows.length > 0 ? (
              sortedRows.map((row) => (
                <article
                  key={row.id}
                  className="grid min-w-[900px] grid-cols-[150px_1fr_140px_150px_150px] items-center border-t border-slate-200 px-4 py-3 text-sm"
                >
                  <div className="font-bold text-[#7f1d1d]">{row.jrNo}</div>
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-[#111827]">{row.workDetail || "-"}</div>
                    <div className="truncate text-xs text-slate-500">{row.requesterName || "-"}</div>
                  </div>
                  <div className="font-semibold text-slate-600">{row.status || "-"}</div>
                  <div className="text-xs font-semibold text-slate-500">{row.updatedAt || "-"}</div>
                  <div className="flex justify-center">
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-700">
                      <input
                        type="checkbox"
                        checked={visibility[row.id] ?? row.isActive}
                        onChange={(event) =>
                          setVisibility((current) => ({ ...current, [row.id]: event.target.checked }))
                        }
                        className="h-4 w-4 rounded border-slate-300 text-[#7f1d1d] focus:ring-[#7f1d1d]"
                      />
                      แสดงบนเว็บ
                    </label>
                  </div>
                </article>
              ))
            ) : (
              <div className="border-t border-slate-200 px-4 py-8 text-center text-sm font-semibold text-slate-500">
                ไม่พบเอกสารตามเงื่อนไข
              </div>
            )}
          </div>
        </form>
      ) : null}
    </section>
  );
}

function getSortValue(row: AdminJrVisibilityRow, sortKey: SortKey) {
  switch (sortKey) {
    case "jrNo": return row.jrNo || "";
    case "workDetail": return row.workDetail || "";
    case "status": return row.status || "";
    case "updatedAt": return row.updatedAt || "";
  }
}

function SortHeader({
  label,
  sortKey,
  activeSortKey,
  direction,
  onSort,
}: {
  label: string;
  sortKey: SortKey;
  activeSortKey: SortKey;
  direction: SortDirection;
  onSort: (sortKey: SortKey) => void;
}) {
  const isActive = activeSortKey === sortKey;
  const Icon = direction === "asc" ? ArrowUp : ArrowDown;

  return (
    <button type="button" onClick={() => onSort(sortKey)} className="flex items-center gap-1 text-left text-white transition hover:text-red-200 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-red-300">
      <span>{label}</span>
      {isActive ? <Icon size={14} aria-hidden="true" /> : null}
    </button>
  );
}

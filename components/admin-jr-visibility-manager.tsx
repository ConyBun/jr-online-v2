"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Save, Search } from "lucide-react";
import SubmitConfirmButton from "@/components/submit-confirm-button";
import { withAppBasePath } from "@/lib/app-paths";
import type { AdminJrVisibilityRow } from "@/lib/jr-visibility";

type VisibilityFilter = "ALL" | "VISIBLE" | "HIDDEN";

const visibilityFilters: Array<{ value: VisibilityFilter; label: string }> = [
  { value: "ALL", label: "ทั้งหมด" },
  { value: "VISIBLE", label: "แสดงบนเว็บ" },
  { value: "HIDDEN", label: "ซ่อนจากเว็บ" },
];

export default function AdminJrVisibilityManager({ rows }: { rows: AdminJrVisibilityRow[] }) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<VisibilityFilter>("ALL");
  const [visibility, setVisibility] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(rows.map((row) => [row.id, row.isActive])),
  );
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
  const changes = rows
    .filter((row) => (visibility[row.id] ?? row.isActive) !== row.isActive)
    .map((row) => ({ jrId: row.id, isActive: visibility[row.id] ?? row.isActive }));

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
        <form action={withAppBasePath("/api/admin/jr-visibility")} method="post" className="mt-5">
          <input type="hidden" name="changes" value={JSON.stringify(changes)} />

          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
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
              พบ {filteredRows.length} รายการ, เปลี่ยนแปลงแล้ว {changes.length} รายการ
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
              <div>JR No.</div>
              <div>รายละเอียด</div>
              <div>สถานะ</div>
              <div>อัปเดตล่าสุด</div>
              <div className="text-center">แสดงบนเว็บ</div>
            </div>
            {filteredRows.length > 0 ? (
              filteredRows.map((row) => (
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

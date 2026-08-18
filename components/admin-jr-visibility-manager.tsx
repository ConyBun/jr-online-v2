"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Eye, EyeOff, Search } from "lucide-react";
import SubmitConfirmButton from "@/components/submit-confirm-button";
import { withAppBasePath } from "@/lib/app-paths";
import type { AdminJrVisibilityRow } from "@/lib/jr-visibility";

export default function AdminJrVisibilityManager({ rows }: { rows: AdminJrVisibilityRow[] }) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLowerCase();
  const filteredRows = useMemo(
    () =>
      rows.filter((row) =>
        [row.jrNo, row.requesterName, row.workDetail, row.status]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(normalizedQuery),
      ),
    [normalizedQuery, rows],
  );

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
        <>
          <label className="mt-5 flex h-10 w-full overflow-hidden rounded-md border border-slate-300 bg-white lg:w-80">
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

          <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
        <div className="grid min-w-[900px] grid-cols-[150px_1fr_140px_150px_150px] bg-[#181b22] px-4 py-3 text-xs font-bold text-white">
          <div>JR No.</div>
          <div>รายละเอียด</div>
          <div>สถานะ</div>
          <div>อัปเดตล่าสุด</div>
          <div className="text-center">การแสดงผล</div>
        </div>
        {filteredRows.length > 0 ? (
          filteredRows.map((row) => {
            const nextIsActive = !row.isActive;
            const actionLabel = nextIsActive ? "แสดงบนเว็บ" : "ซ่อนจากเว็บ";

            return (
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
                  <form action={withAppBasePath("/api/admin/jr-visibility")} method="post">
                    <input type="hidden" name="jrId" value={row.id} />
                    <input type="hidden" name="isActive" value={String(nextIsActive)} />
                    <SubmitConfirmButton
                      title={nextIsActive ? "ยืนยันการแสดงเอกสาร" : "ยืนยันการซ่อนเอกสาร"}
                      message={
                        nextIsActive
                          ? `ต้องการให้ ${row.jrNo} กลับมาแสดงบนเว็บใช่หรือไม่?`
                          : `ต้องการซ่อน ${row.jrNo} จากผู้ใช้ทั่วไปใช่หรือไม่? ข้อมูลจะไม่ถูกลบ`
                      }
                      confirmLabel={actionLabel}
                      cancelLabel="ยกเลิก"
                      className={`flex h-9 items-center gap-1 rounded-md px-3 text-xs font-bold text-white ${
                        nextIsActive ? "bg-green-600 hover:bg-green-700" : "bg-[#7f1d1d] hover:bg-[#991b1b]"
                      }`}
                      icon={nextIsActive ? <Eye size={14} /> : <EyeOff size={14} />}
                    >
                      {actionLabel}
                    </SubmitConfirmButton>
                  </form>
                </div>
              </article>
            );
          })
        ) : (
          <div className="border-t border-slate-200 px-4 py-8 text-center text-sm font-semibold text-slate-500">
            ไม่พบเอกสารตามคำค้นหา
          </div>
        )}
          </div>
        </>
      ) : null}
    </section>
  );
}

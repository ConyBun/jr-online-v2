"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronRight, UserRound } from "lucide-react";

export type DashboardStatusChartItem = {
  status: string;
  label: string;
  total: number;
  color: string | null;
};

export type DashboardDrilldownItem = {
  id: string;
  jrNo: string;
  status: string;
  statusName: string;
  openedBy: string;
  responsible: string;
  createdAt: string;
  workType: string;
  machineCode: string;
};

type DashboardStatusDrilldownProps = {
  items: DashboardStatusChartItem[];
  drilldownItems: DashboardDrilldownItem[];
};

export default function DashboardStatusDrilldown({
  items,
  drilldownItems,
}: DashboardStatusDrilldownProps) {
  const visibleItems = useMemo(() => items, [items]);
  const defaultStatus = visibleItems[0]?.status ?? "";
  const [activeStatus, setActiveStatus] = useState(defaultStatus);
  const maxTotal = Math.max(1, ...visibleItems.map((item) => item.total));
  const activeItem = visibleItems.find((item) => item.status === activeStatus) ?? visibleItems[0];
  const activeRows = drilldownItems
    .filter((item) => item.status === activeItem?.status)
    .slice(0, 8);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-5 flex flex-col gap-2 border-b border-slate-100 pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-lg font-bold text-[#111827]">Status Drilldown</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            กดแท่งกราฟเพื่อดูว่า JR แต่ละใบกำลังรอใคร และใครเป็นคนเปิดรายการ
          </p>
        </div>
        {activeItem ? (
          <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm font-bold text-[#111827]">
            {activeItem.label}: <span className="text-[#7f1d1d]">{activeItem.total}</span>
          </div>
        ) : null}
      </div>

      {visibleItems.length > 0 ? (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,0.95fr)_minmax(360px,1.05fr)]">
          <div className="min-h-[260px] rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="grid grid-cols-[44px_minmax(0,1fr)] gap-3">
              <ChartScale maxTotal={maxTotal} />
              <div className="relative min-w-0">
                <ChartGrid />
                <div className="relative flex h-64 items-end gap-3 overflow-x-auto pb-2">
                  {visibleItems.map((item) => {
                    const active = item.status === activeItem?.status;
                    const height = item.total > 0 ? Math.max(24, Math.round((item.total / maxTotal) * 150)) : 10;

                    return (
                      <button
                        key={item.status}
                        type="button"
                        onClick={() => setActiveStatus(item.status)}
                        className="group flex min-w-[88px] flex-[0_0_96px] flex-col items-center justify-end gap-2 rounded-lg px-2 py-2 text-center transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7f1d1d] sm:flex-1"
                      >
                        <div className="rounded-full bg-white px-2 py-0.5 text-xs font-bold text-[#111827] tabular-nums shadow-sm ring-1 ring-slate-200">
                          {item.total}
                        </div>
                        <div
                          className={[
                            "w-full rounded-t-md transition-all",
                            item.total === 0 ? "opacity-35" : "",
                            getBarClass(item.color, active),
                          ].join(" ")}
                          style={{ height }}
                          aria-hidden="true"
                        />
                        <div className="w-full">
                          <div className="truncate text-[11px] font-bold text-[#111827]">
                            {item.status}
                          </div>
                          <div className="truncate text-[11px] font-semibold text-slate-500">
                            {item.label}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          <div className="max-h-[560px] space-y-2 overflow-y-auto pr-1">
            {activeRows.length > 0 ? (
              activeRows.map((item) => (
                <Link
                  key={item.id}
                  href={`/preview-jr?jrId=${encodeURIComponent(item.id)}`}
                  className="block rounded-lg border border-slate-200 bg-slate-50 px-3 py-3 transition hover:border-[#7f1d1d]/40 hover:bg-white"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-[#7f1d1d]">
                        {item.jrNo}
                      </div>
                      <div className="mt-0.5 truncate text-xs font-semibold text-slate-500">
                        {item.workType || "-"} / เครื่องจักร: {item.machineCode || "-"}
                      </div>
                    </div>
                    <ChevronRight size={16} className="mt-1 shrink-0 text-slate-400" />
                  </div>

                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    <PersonLine label="รอใครทำรายการ" value={item.responsible} />
                    <PersonLine label="เปิดโดย" value={item.openedBy} />
                  </div>
                  <div className="mt-2 text-[11px] font-semibold text-slate-500">
                    เปิดรายการ: {item.createdAt || "-"} / สถานะ: {item.statusName}
                  </div>
                </Link>
              ))
            ) : (
              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center text-sm font-semibold text-slate-500">
                ไม่มีรายการในสถานะนี้
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center text-sm font-semibold text-slate-500">
          ยังไม่มีข้อมูลสถานะในเดือนนี้
        </div>
      )}
    </section>
  );
}

function ChartScale({ maxTotal }: { maxTotal: number }) {
  const middleTotal = Math.round(maxTotal / 2);

  return (
    <div className="flex h-64 flex-col justify-between border-r border-slate-200 pr-2 pb-10 pt-3 text-right text-[11px] font-bold tabular-nums text-slate-500">
      <span>{maxTotal}</span>
      <span>{middleTotal}</span>
      <span>0</span>
    </div>
  );
}

function ChartGrid() {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-12 top-5 flex flex-col justify-between">
      <span className="border-t border-dashed border-slate-200" />
      <span className="border-t border-dashed border-slate-200" />
      <span className="border-t border-slate-200" />
    </div>
  );
}

function PersonLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-2">
      <UserRound size={14} className="shrink-0 text-[#7f1d1d]" />
      <div className="min-w-0">
        <div className="text-[11px] font-semibold text-slate-500">{label}</div>
        <div className="truncate text-xs font-bold text-[#111827]">{value || "-"}</div>
      </div>
    </div>
  );
}

function getBarClass(color: string | null, active: boolean) {
  const ring = active ? "ring-2 ring-[#111827] ring-offset-2 ring-offset-slate-50" : "";

  switch (color) {
    case "green":
    case "emerald":
      return `bg-green-600 ${ring}`;
    case "red":
    case "rose":
      return `bg-red-600 ${ring}`;
    case "amber":
    case "orange":
    case "yellow":
      return `bg-amber-500 ${ring}`;
    case "blue":
      return `bg-blue-600 ${ring}`;
    default:
      return `bg-slate-600 ${ring}`;
  }
}

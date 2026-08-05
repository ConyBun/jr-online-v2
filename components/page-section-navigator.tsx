"use client";

import { CheckCircle2, ChevronRight, Circle, CircleAlert } from "lucide-react";

export type PageSectionNavigatorItem = {
  id: string;
  label: string;
  status?: "ready" | "pending" | "attention";
  hint?: string;
};

type PageSectionNavigatorProps = {
  title: string;
  subtitle?: string;
  items: PageSectionNavigatorItem[];
};

export default function PageSectionNavigator({
  title,
  subtitle = "กดหัวข้อเพื่อเลื่อนไปยังส่วนที่ต้องการ",
  items,
}: PageSectionNavigatorProps) {
  const attentionCount = items.filter((item) => item.status === "attention").length;
  const pendingCount = items.filter((item) => item.status === "pending").length;
  const summary = attentionCount > 0
    ? `มี ${attentionCount} ส่วนที่ต้องตรวจสอบ`
    : pendingCount > 0
      ? `เหลือ ${pendingCount} ส่วนที่รอดำเนินการ`
      : "ข้อมูลพร้อมใช้งาน";

  return (
    <section className="app-mobile-sticky sticky top-3 z-30 rounded-xl bg-[#181b22] p-2.5 text-white shadow-xl">
      <div className="flex flex-col gap-2 xl:flex-row xl:items-center">
        <div className="flex min-w-56 items-center gap-2 px-2">
          <div
            className={[
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-md",
              attentionCount > 0
                ? "bg-amber-400 text-slate-950"
                : pendingCount > 0
                  ? "bg-slate-700 text-slate-200"
                  : "bg-green-600 text-white",
            ].join(" ")}
          >
            {attentionCount > 0 ? (
              <CircleAlert size={17} />
            ) : pendingCount > 0 ? (
              <Circle size={17} />
            ) : (
              <CheckCircle2 size={17} />
            )}
          </div>
          <div className="min-w-0">
            <div className="truncate text-xs font-bold">{title}: {summary}</div>
            <div className="truncate text-[11px] text-slate-300">{subtitle}</div>
          </div>
        </div>

        <div className="grid min-w-0 flex-1 grid-cols-2 gap-1.5 sm:grid-cols-4">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => scrollToSection(item.id)}
              className="flex min-h-10 items-center gap-2 rounded-md bg-white/[0.07] px-2.5 text-left transition-colors hover:bg-white/[0.12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300 motion-reduce:transition-none"
              title={item.hint || item.label}
            >
              <span
                className={[
                  "flex h-6 w-6 shrink-0 items-center justify-center rounded-md",
                  item.status === "attention"
                    ? "bg-amber-400 text-slate-950"
                    : item.status === "pending"
                      ? "bg-slate-700 text-slate-200"
                      : "bg-green-600 text-white",
                ].join(" ")}
              >
                {item.status === "attention" ? (
                  <CircleAlert size={13} />
                ) : item.status === "pending" ? (
                  <Circle size={13} />
                ) : (
                  <CheckCircle2 size={13} />
                )}
              </span>
              <span className="min-w-0 flex-1 truncate text-[11px] font-semibold">
                {item.label}
              </span>
              <ChevronRight size={13} className="shrink-0 text-slate-400" />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

function scrollToSection(id: string) {
  const section = document.getElementById(id);
  section?.scrollIntoView({ behavior: "smooth", block: "start" });
}

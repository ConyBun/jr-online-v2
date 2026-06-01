"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ClipboardList,
  Edit3,
  Eye,
  FileText,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

type DailyAgendaSliderProps = {
  tasks: DailyTask[];
  selectedDate: string;
};

type DraftAgendaTask = {
  kind: "draft";
  jr_req_id: number | string;
  title: string;
  workType: string;
  machineCode: string;
  requesterName: string;
};

type SubmittedAgendaTask = {
  kind: "submitted";
  jr_req_id: number | string;
  jr_req_no: string;
  jr_req_work_type: string | null;
  jr_req_mc_code: string | null;
  jr_req_emp_name: string | null;
  jr_req_status: string;
  jr_status_name: string;
};

type DailyTask = DraftAgendaTask | SubmittedAgendaTask;

export default function DailyAgendaSlider({
  tasks,
  selectedDate,
}: DailyAgendaSliderProps) {
  const PAGE_SIZE = 5;

  const [page, setPage] = useState(0);

  const totalPages = Math.max(
    1,
    Math.ceil(tasks.length / PAGE_SIZE),
  );

  const visibleTasks = useMemo(() => {
    const start = page * PAGE_SIZE;

    return tasks.slice(
      start,
      start + PAGE_SIZE,
    );
  }, [tasks, page]);

  return (
    <div className="space-y-3">
      {visibleTasks.map((item) => (
        <article
          key={
            item.kind === "draft"
              ? item.jr_req_id
              : item.jr_req_id
          }
          className="rounded-xl border border-white/10 bg-white/[0.06] p-4"
        >
          <div className="mb-3 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="truncate text-base font-bold text-white">
                {item.kind === "draft"
                  ? item.title
                  : item.jr_req_no}
              </div>

              <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
                {item.kind === "draft" ? (
                  <ClipboardList size={13} />
                ) : (
                  <FileText size={13} />
                )}

                {item.kind === "draft"
                  ? item.workType
                  : item.jr_req_work_type ||
                    "-"}
              </div>
            </div>

            <span className="shrink-0 rounded-full bg-slate-700 px-2.5 py-1 text-xs font-bold text-white">
              {item.kind === "draft"
                ? "Draft"
                : item.jr_status_name}
            </span>
          </div>

          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-slate-400">
                รหัสเครื่องจักร
              </dt>

              <dd className="text-right font-semibold text-white">
                {item.kind === "draft"
                  ? item.machineCode
                  : item.jr_req_mc_code ||
                    "-"}
              </dd>
            </div>

            <div className="flex justify-between gap-3">
              <dt className="text-slate-400">
                ผู้แจ้งงาน
              </dt>

              <dd className="text-right font-semibold text-white">
                {item.kind === "draft"
                  ? item.requesterName
                  : item.jr_req_emp_name ||
                    "-"}
              </dd>
            </div>
          </dl>

          <div className="mt-4">
            <Link
              href={getTaskHref(
                item,
                selectedDate,
              )}
              className="flex h-9 items-center justify-center gap-2 rounded-md bg-[#7f1d1d] text-xs font-bold text-white shadow-sm hover:bg-[#991b1b]"
            >
              {item.kind === "draft" ? (
                <>
                  <ClipboardList size={14} />
                  ไป My JR
                </>
              ) : item.jr_req_status ===
                "REVISE" ? (
                <>
                  <Edit3 size={14} />
                  Edit JR
                </>
              ) : (
                <>
                  <Eye size={14} />
                  Preview JR
                </>
              )}
            </Link>
          </div>
        </article>
      ))}

      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <button
            onClick={() =>
              setPage((prev) =>
                Math.max(prev - 1, 0),
              )
            }
            disabled={page === 0}
            className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-sm text-white disabled:opacity-40"
          >
            <ChevronLeft size={16} />
            Prev
          </button>

          <span className="text-sm text-slate-400">
            {page + 1} / {totalPages}
          </span>

          <button
            onClick={() =>
              setPage((prev) =>
                Math.min(
                  prev + 1,
                  totalPages - 1,
                ),
              )
            }
            disabled={
              page === totalPages - 1
            }
            className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-sm text-white disabled:opacity-40"
          >
            Next
            <ChevronRight size={16} />
          </button>
        </div>
      )}
    </div>
  );
}

function getTaskHref(
  item: DailyTask,
  selectedDate: string,
) {
  if (item.kind === "draft") {
    return `/my-jr?month=${selectedDate.slice(
      0,
      7,
    )}&scope=mine`;
  }

  if (item.jr_req_status === "REVISE") {
    return `/create-jr?jrId=${encodeURIComponent(
      item.jr_req_id,
    )}`;
  }

  return `/preview-jr?jrId=${encodeURIComponent(
    item.jr_req_id,
  )}`;
}

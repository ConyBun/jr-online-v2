"use client";

import { Clock3, FileText, History, ShieldCheck, UserRound, X } from "lucide-react";
import type React from "react";
import { useState } from "react";

type JrApproverHistory = {
  jr_appr_seq: number;
  jr_appr_emp_no: string | null;
  jr_appr_name: string | null;
  jr_appr_status: string | null;
  jr_appr_dt: string | null;
  jr_appr_remark: string | null;
};

type JrHistoryLog = {
  jr_log_action: string | null;
  jr_log_from: string | null;
  jr_log_to: string | null;
  jr_log_by: string | null;
  actor_name: string | null;
  jr_log_dt: string | null;
  jr_log_remark: string | null;
};

type DocumentHistoryDialogProps = {
  createdBy: string;
  createdAt: string;
  approvers: JrApproverHistory[];
  logs: JrHistoryLog[];
};

export default function DocumentHistoryDialog({
  createdBy,
  createdAt,
  approvers,
  logs,
}: DocumentHistoryDialogProps) {
  const [open, setOpen] = useState(false);
  const activityCount = 1 + approvers.length + logs.length;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group flex min-h-12 items-center gap-3 rounded-xl border border-[#fecaca]/50 bg-gradient-to-r from-[#991b1b] to-[#7f1d1d] px-4 py-2 text-left text-sm font-bold text-white shadow-[0_16px_30px_rgba(127,29,29,0.28)] ring-1 ring-white/10 transition hover:-translate-y-0.5 hover:from-[#b91c1c] hover:to-[#991b1b] hover:shadow-[0_20px_38px_rgba(127,29,29,0.36)] focus:outline-none focus:ring-2 focus:ring-[#fecaca]"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/14 text-white ring-1 ring-white/15 transition group-hover:bg-white/20">
          <History size={18} />
        </span>
        <span className="min-w-0">
          <span className="block text-[11px] font-black uppercase tracking-[0.18em] text-red-100">
            JR History
          </span>
          <span className="block leading-5">ประวัติเอกสาร</span>
        </span>
        <span className="ml-auto rounded-full bg-white px-2.5 py-1 text-xs font-black text-[#7f1d1d] shadow-sm">
          {activityCount}
        </span>
      </button>

      {open ? (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 px-4 py-6 backdrop-blur-sm">
          <div className="max-h-[88vh] w-full max-w-5xl overflow-hidden rounded-2xl border border-white/10 bg-white text-[#111827] shadow-2xl">
            <div className="relative overflow-hidden bg-[#141821] px-6 py-5 text-white">
              <div className="absolute inset-y-0 right-0 w-1/3 bg-gradient-to-l from-[#991b1b]/25 to-transparent" />
              <div className="relative flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.24em] text-red-300">
                    JR History
                  </p>
                  <h2 className="mt-2 text-2xl font-bold">ประวัติเอกสารทั้งหมด</h2>
                  <p className="mt-1 text-sm text-slate-300">
                    ติดตามการสร้างเอกสาร การอนุมัติ และเหตุการณ์สำคัญของใบ JR นี้
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-slate-200 transition hover:bg-white/20"
                  aria-label="ปิดประวัติเอกสาร"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="max-h-[72vh] overflow-auto bg-slate-50 p-6">
              <div className="grid gap-3 md:grid-cols-3">
                <SummaryTile
                  icon={<FileText size={18} />}
                  label="Created"
                  value={createdAt || "-"}
                  helper={createdBy || "-"}
                />
                <SummaryTile
                  icon={<ShieldCheck size={18} />}
                  label="Approvers"
                  value={`${approvers.length} คน`}
                  helper="ลำดับผู้อนุมัติ"
                />
                <SummaryTile
                  icon={<Clock3 size={18} />}
                  label="Activities"
                  value={`${activityCount} รายการ`}
                  helper="ประวัติรวมทั้งหมด"
                />
              </div>

              <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#991b1b]">
                      Timeline
                    </p>
                    <h3 className="mt-1 text-lg font-bold text-[#111827]">ลำดับเหตุการณ์</h3>
                  </div>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
                    {activityCount} events
                  </span>
                </div>

                <div className="relative space-y-4 before:absolute before:bottom-3 before:left-[18px] before:top-3 before:w-px before:bg-slate-200">
                  <TimelineItem
                    tone="slate"
                    title="สร้างเอกสาร"
                    subtitle={createdBy || "-"}
                    time={createdAt || "-"}
                    badge="Created"
                    icon={<FileText size={16} />}
                  />

                  {approvers.map((approver) => {
                    const remark = getDisplayApprovalRemark(approver.jr_appr_remark);

                    return (
                      <TimelineItem
                        key={`approval-${approver.jr_appr_seq}-${approver.jr_appr_emp_no || ""}`}
                        tone={getApprovalTone(approver.jr_appr_status)}
                        title={`ผู้อนุมัติ Step ${approver.jr_appr_seq}`}
                        subtitle={`${formatPersonDisplay(approver.jr_appr_name, approver.jr_appr_emp_no)}`.trim()}
                        time={approver.jr_appr_dt || "-"}
                        badge={getApprovalStatusLabel(approver.jr_appr_status)}
                        remark={remark}
                        icon={<ShieldCheck size={16} />}
                      />
                    );
                  })}

                  {logs.map((log, index) => (
                    <TimelineItem
                      key={`log-${log.jr_log_dt || "time"}-${log.jr_log_action || "action"}-${index}`}
                      tone={getLogTone(log.jr_log_action)}
                      title={log.jr_log_action || "System log"}
                      subtitle={`${log.jr_log_by || "-"} ${log.actor_name || ""}`.trim()}
                      time={log.jr_log_dt || "-"}
                      badge={`${log.jr_log_from || "-"} -> ${log.jr_log_to || "-"}`}
                      remark={log.jr_log_remark || ""}
                      icon={<UserRound size={16} />}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function SummaryTile({
  icon,
  label,
  value,
  helper,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  helper: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#991b1b]/10 text-[#991b1b]">
          {icon}
        </div>
        <div className="min-w-0">
          <div className="text-xs font-bold uppercase tracking-[0.14em] text-slate-400">
            {label}
          </div>
          <div className="mt-1 truncate text-sm font-bold text-[#111827]">{value}</div>
        </div>
      </div>
      <div className="mt-3 truncate text-xs font-semibold text-slate-500">{helper}</div>
    </div>
  );
}

function TimelineItem({
  tone,
  title,
  subtitle,
  time,
  badge,
  remark,
  icon,
}: {
  tone: "slate" | "green" | "amber" | "red" | "sky";
  title: string;
  subtitle: string;
  time: string;
  badge: string;
  remark?: string;
  icon: React.ReactNode;
}) {
  const style = timelineStyles[tone];

  return (
    <div className="relative grid gap-3 pl-12 md:grid-cols-[1fr_170px]">
      <div
        className={[
          "absolute left-0 top-1 flex h-9 w-9 items-center justify-center rounded-full border-4 border-white shadow-sm",
          style.dot,
        ].join(" ")}
      >
        {icon}
      </div>
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="font-bold text-[#111827]">{title}</div>
            <div className="mt-1 text-sm font-semibold text-[#7f1d1d]">{subtitle}</div>
          </div>
          <span className={["rounded-full px-3 py-1 text-xs font-bold", style.badge].join(" ")}>
            {badge}
          </span>
        </div>
        {remark ? (
          <div className="mt-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600">
            {remark}
          </div>
        ) : null}
      </div>
      <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-600 md:text-right">
        {time}
      </div>
    </div>
  );
}

const timelineStyles = {
  slate: {
    dot: "bg-slate-100 text-slate-600",
    badge: "bg-slate-100 text-slate-700",
  },
  green: {
    dot: "bg-green-100 text-green-700",
    badge: "bg-green-100 text-green-700",
  },
  amber: {
    dot: "bg-amber-100 text-amber-700",
    badge: "bg-amber-100 text-amber-700",
  },
  red: {
    dot: "bg-red-100 text-red-700",
    badge: "bg-red-100 text-red-700",
  },
  sky: {
    dot: "bg-sky-100 text-sky-700",
    badge: "bg-sky-100 text-sky-700",
  },
};

function getApprovalTone(status: string | null): "green" | "amber" | "red" | "sky" | "slate" {
  if (status === "APPROVED") return "green";
  if (status === "REJECTED") return "red";
  if (status === "REVISE") return "sky";
  if (status === "PENDING") return "amber";
  return "slate";
}

function getLogTone(action: string | null): "green" | "amber" | "red" | "sky" | "slate" {
  const normalized = (action || "").toUpperCase();
  if (normalized.includes("APPROVE") || normalized.includes("ACCEPT")) return "green";
  if (normalized.includes("REJECT") || normalized.includes("CANCEL")) return "red";
  if (normalized.includes("REVISE") || normalized.includes("RECALL")) return "sky";
  if (normalized.includes("ASSIGN") || normalized.includes("WAIT")) return "amber";
  return "slate";
}

function getApprovalStatusLabel(status: string | null) {
  if (status === "APPROVED") return "อนุมัติแล้ว";
  if (status === "REJECTED") return "ไม่อนุมัติ";
  if (status === "REVISE") return "ส่งกลับแก้ไข";
  if (status === "PENDING") return "รออนุมัติ";
  return status || "-";
}

function formatPersonDisplay(
  name: string | null | undefined,
  fallback: string | null | undefined = "",
) {
  const cleanName = name?.trim();
  if (cleanName) return cleanName;

  return fallback?.trim() || "-";
}

function getDisplayApprovalRemark(remark: string | null) {
  if (!remark || remark === "Approved via email token") return "";
  return remark;
}

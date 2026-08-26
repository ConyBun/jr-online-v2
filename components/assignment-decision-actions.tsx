"use client";

import { RotateCcw, XCircle, X } from "lucide-react";
import { useState } from "react";
import FormSpeechTextarea from "@/components/form-speech-textarea";

type AssignmentDecisionActionsProps = {
  jrId: string;
  status: string | null;
};

type Decision = {
  action: "REVISE" | "REJECTED";
  label: string;
  title: string;
  buttonClass: string;
};

const decisions: Decision[] = [
  {
    action: "REVISE",
    label: "ส่งกลับแก้ไข",
    title: "ส่งกลับให้ User แก้ไข",
    buttonClass: "bg-amber-500 text-white hover:bg-amber-600",
  },
  {
    action: "REJECTED",
    label: "ปฏิเสธ JR",
    title: "Reject JR",
    buttonClass: "bg-[#7f1d1d] text-white hover:bg-[#991b1b]",
  },
];

export default function AssignmentDecisionActions({
  jrId,
  status,
}: AssignmentDecisionActionsProps) {
  const [activeDecision, setActiveDecision] = useState<Decision | null>(null);
  const canDecide =
    status === "WAIT_ASSIGN" || status === "APPROVED" || status === "TEC_REJECT";

  if (!canDecide) {
    return null;
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-[#111827]">การดำเนินการของผู้จ่ายงาน</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            ส่ง JR กลับไปยังผู้แจ้งงานพร้อมเหตุผล ก่อนดำเนินการมอบหมายงานต่อ
          </p>
        </div>
        <div className="flex gap-2">
          {decisions.map((decision) => (
            <button
              key={decision.action}
              type="button"
              onClick={() => setActiveDecision(decision)}
              className={`flex h-9 items-center gap-2 rounded-md px-4 text-xs font-bold shadow-sm ${decision.buttonClass}`}
            >
              {decision.action === "REVISE" ? <RotateCcw size={15} /> : <XCircle size={15} />}
              {decision.label}
            </button>
          ))}
        </div>
      </div>

      {activeDecision ? (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 px-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="assignment-decision-title"
            className="w-full max-w-lg rounded-xl bg-white p-5 text-[#111827] shadow-2xl"
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold text-[#7f1d1d]">การตัดสินใจของผู้จ่ายงาน</p>
                <h2 id="assignment-decision-title" className="mt-1 text-lg font-bold">{activeDecision.title}</h2>
                <p className="mt-1 text-sm text-slate-500">
                  กรุณาระบุเหตุผล ระบบจะส่งอีเมลแจ้งกลับไปยังผู้แจ้งงาน
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveDecision(null)}
                aria-label="ปิดหน้าต่าง"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            <form action="api/jr-assignments/decision" method="post" className="space-y-4">
              <input type="hidden" name="jrId" value={jrId} />
              <input type="hidden" name="action" value={activeDecision.action} />
              <FormSpeechTextarea
                name="remark"
                required
                rows={5}
                placeholder="กรอกเหตุผลที่ต้องการแจ้งกลับ User"
                className="w-full resize-none rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-[#7f1d1d] focus:bg-white"
              />

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setActiveDecision(null)}
                  className="h-9 rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  ยกเลิก
                </button>
                <button
                  className={`h-9 rounded-md px-5 text-sm font-bold shadow-md ${activeDecision.buttonClass}`}
                >
                  ยืนยัน {activeDecision.label}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </section>
  );
}

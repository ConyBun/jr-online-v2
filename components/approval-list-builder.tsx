"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import SpeechSearchButton from "@/components/speech-search-button";

type ApproverRow = {
  id: number;
  value: string;
};

export default function ApprovalListBuilder() {
  const [approvers, setApprovers] = useState<ApproverRow[]>([
    { id: 1, value: "" },
  ]);

  const addApprover = () => {
    setApprovers((current) => [
      ...current,
      { id: Math.max(...current.map((approver) => approver.id)) + 1, value: "" },
    ]);
  };

  const updateApprover = (id: number, value: string) => {
    setApprovers((current) =>
      current.map((approver) =>
        approver.id === id ? { ...approver, value } : approver
      )
    );
  };

  const removeApprover = (id: number) => {
    setApprovers((current) =>
      current.length === 1 ? current : current.filter((approver) => approver.id !== id)
    );
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="space-y-3">
        {approvers.map((approver, index) => (
          <div key={approver.id} className="flex items-center gap-3">
            <label className="w-32 shrink-0 text-lg font-semibold text-[#7f1d1d]">
              เลือกผู้อนุมัติ {index + 1}
              {index === 0 ? <span className="text-red-600">*</span> : null}
            </label>
            <div className="flex h-10 min-w-0 flex-1">
              <input
                value={approver.value}
                onChange={(event) => updateApprover(approver.id, event.target.value)}
                placeholder="รหัสพนักงาน / ชื่อ-นามสกุล"
                className="min-w-0 flex-1 rounded-l-md border border-r-0 border-slate-300 px-4 text-center text-sm text-slate-700 outline-none focus:border-[#7f1d1d]"
              />
              <SpeechSearchButton
                onText={(text) => updateApprover(approver.id, text)}
                title="พูดเพื่อกรอกผู้อนุมัติ"
                className="h-10 rounded-r-md"
              />
            </div>
            <button
              type="button"
              onClick={() => removeApprover(approver.id)}
              className="flex h-10 w-10 items-center justify-center rounded-md bg-[#111827] text-white disabled:opacity-40"
              disabled={approvers.length === 1}
              title="ลบผู้อนุมัติ"
            >
              <Trash2 size={18} />
            </button>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={addApprover}
        className="mt-4 flex h-9 items-center gap-2 rounded-md bg-[#7f1d1d] px-4 text-sm font-semibold text-white shadow-md hover:bg-[#991b1b]"
      >
        <Plus size={18} />
        เพิ่มผู้อนุมัติ
      </button>
    </section>
  );
}

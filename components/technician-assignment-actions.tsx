"use client";

import { CheckCircle2, XCircle } from "lucide-react";
import { useState } from "react";
import SubmitConfirmButton from "@/components/submit-confirm-button";
import { withAppBasePath } from "@/lib/app-paths";

type TechnicianAssignmentActionsProps = {
  assignmentId: string;
  showAccept?: boolean;
};

export default function TechnicianAssignmentActions({
  assignmentId,
  showAccept = true,
}: TechnicianAssignmentActionsProps) {
  const [isRejectOpen, setIsRejectOpen] = useState(false);
  const [remark, setRemark] = useState("");

  return (
    <>
      {showAccept ? (

        <form action={withAppBasePath("/api/jr-assignments/accept")} method="post">
        <input type="hidden" name="assignmentId" value={assignmentId} />
        <SubmitConfirmButton
          title="ยืนยันการรับงาน"
          message="ต้องการรับงานนี้เพื่อเริ่มดำเนินการใช่หรือไม่?"
          confirmLabel="รับงาน"
          icon={<CheckCircle2 size={16} />}
          className="flex h-10 items-center gap-2 rounded-md bg-[#7f1d1d] px-5 text-sm font-bold text-white shadow-md hover:bg-[#991b1b]"
        >
          รับงาน
        </SubmitConfirmButton>
      </form>

      ) : null}

      <button
        type="button"
        onClick={() => setIsRejectOpen(true)}
        className="flex h-10 items-center gap-2 rounded-md bg-[#111827] px-5 text-sm font-bold text-white shadow-md hover:bg-black"
      >
        <XCircle size={16} />
        ไม่รับงาน
      </button>

      {isRejectOpen ? (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 px-4">
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="reject-assignment-title"
            action={withAppBasePath("/api/jr-assignments/reject")}
            method="post"
            className="w-full max-w-lg rounded-xl bg-white p-5 text-[#111827] shadow-2xl"
          >
            <input type="hidden" name="assignmentId" value={assignmentId} />
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-red-50 text-[#7f1d1d]">
                <XCircle size={24} />
              </div>
              <div className="min-w-0 flex-1">
                <h2 id="reject-assignment-title" className="text-base font-bold">ยืนยันไม่รับงาน</h2>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  กรุณาระบุเหตุผลที่ไม่รับงานนี้ เพื่อให้ผู้จ่ายงานนำไปมอบหมายใหม่
                </p>
              </div>
            </div>

            <label className="mt-4 block">
              <span className="mb-1 block text-sm font-semibold text-slate-700">
                เหตุผล<span className="text-red-600">*</span>
              </span>
              <textarea
                name="remark"
                required
                maxLength={1000}
                value={remark}
                onChange={(event) => setRemark(event.target.value)}
                className="h-32 w-full resize-none rounded-md border border-slate-300 p-3 text-sm text-slate-700 outline-none focus:border-[#7f1d1d]"
                placeholder="ระบุเหตุผลที่ไม่รับงาน"
              />
            </label>

            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsRejectOpen(false)}
                className="h-9 rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                ยกเลิก
              </button>
              <button
                disabled={!remark.trim()}
                className="h-9 rounded-md bg-[#7f1d1d] px-5 text-sm font-bold text-white shadow-md hover:bg-[#991b1b] disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                ยืนยันไม่รับงาน
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </>
  );
}

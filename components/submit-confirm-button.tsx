"use client";

import { AlertCircle, CheckCircle2, Send, X } from "lucide-react";
import { createPortal } from "react-dom";
import { useRef, useState } from "react";

type SubmitConfirmButtonProps = {
  message: string;
  title?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  children?: React.ReactNode;
  className?: string;
  icon?: React.ReactNode;
  formAction?: string;
  formNoValidate?: boolean;
  disabled?: boolean;
  buttonTitle?: string;
  validateJrBeforeConfirm?: boolean;
};

type MissingField = {
  name: string;
  label: string;
  when?: (formData: FormData) => boolean;
};

const jrRequiredFields: MissingField[] = [
  { name: "requesterId", label: "ผู้แจ้งงาน" },
  { name: "requesterName", label: "ชื่อผู้แจ้งงาน" },
  { name: "requesterDepartment", label: "แผนก/หน่วยงาน" },
  { name: "requesterCostCenter", label: "Cost Center" },
  { name: "requestDate", label: "วันที่ผู้ขอต้องการ" },
  { name: "accountingCostType", label: "ประเภทค่าใช้จ่ายทางบัญชี" },
  { name: "workType", label: "ประเภทงาน" },
  { name: "approvers", label: "ผู้อนุมัติ" },
  {
    name: "ranking",
    label: "Ranking",
    when: (formData) => !getFormValue(formData, "workType").includes("Breakdown"),
  },
  { name: "workDetail", label: "รายละเอียดงาน" },
  { name: "operationStatus", label: "Operation status" },
];

export default function SubmitConfirmButton({
  message,
  title = "ยืนยันการทำรายการ",
  confirmLabel = "ยืนยัน",
  cancelLabel = "ยกเลิก",
  children = "Submit",
  className = "flex h-9 w-28 items-center justify-center gap-2 rounded-md bg-[#7f1d1d] text-xs font-semibold text-white shadow-md hover:bg-[#991b1b]",
  icon = <Send size={16} />,
  formAction,
  formNoValidate = false,
  disabled = false,
  buttonTitle,
  validateJrBeforeConfirm = false,
}: SubmitConfirmButtonProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [missingFields, setMissingFields] = useState<string[]>([]);
  const canUsePortal = typeof document !== "undefined";

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();

    if (validateJrBeforeConfirm) {
      const form = buttonRef.current?.form;
      const nextMissing = form ? getMissingJrFields(new FormData(form)) : [];

      if (nextMissing.length > 0) {
        setMissingFields(nextMissing);
        return;
      }
    }

    setMissingFields([]);
    setIsOpen(true);
  };

  const confirmSubmit = () => {
    setIsOpen(false);
    window.setTimeout(() => submitRef.current?.click(), 0);
  };

  const renderInPortal = (content: React.ReactNode) => {
    if (!content) return null;
    return canUsePortal ? createPortal(content, document.body) : content;
  };

  const missingFieldsModal =
    missingFields.length > 0 ? (
      <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/55 px-4">
        <div className="w-full max-w-md rounded-2xl border border-amber-200 bg-white p-5 text-[#111827] shadow-2xl">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-700">
                <AlertCircle size={24} />
              </div>
              <div>
                <h2 className="text-base font-bold">ยังไม่สามารถ Submit ได้</h2>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  กรุณากรอกข้อมูลให้ครบก่อนส่งเอกสาร
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {missingFields.slice(0, 6).map((field) => (
                    <span
                      key={field}
                      className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-900"
                    >
                      {field}
                    </span>
                  ))}
                  {missingFields.length > 6 ? (
                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-600">
                      +{missingFields.length - 6} รายการ
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMissingFields([])}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="ปิด"
            >
              <X size={18} />
            </button>
          </div>

          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={() => setMissingFields([])}
              className="h-9 rounded-md bg-[#111827] px-5 text-sm font-bold text-white shadow-md hover:bg-black"
            >
              กลับไปแก้ไข
            </button>
          </div>
        </div>
      </div>
    ) : null;

  const confirmModal = isOpen ? (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/55 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-white p-5 text-[#111827] shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-red-50 text-[#7f1d1d]">
              <CheckCircle2 size={24} />
            </div>
            <div>
              <h2 className="text-base font-bold">{title}</h2>
              <p className="mt-1 text-sm leading-6 text-slate-600">{message}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="ปิด"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-5 flex justify-end gap-3">
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="h-9 rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={confirmSubmit}
            className="h-9 rounded-md bg-[#7f1d1d] px-5 text-sm font-bold text-white shadow-md hover:bg-[#991b1b]"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        onClick={handleClick}
        className={className}
        title={buttonTitle}
        aria-label={buttonTitle}
      >
        {children}
        {icon}
      </button>
      <button
        ref={submitRef}
        type="submit"
        formAction={formAction}
        formNoValidate={formNoValidate}
        hidden
        tabIndex={-1}
        aria-hidden="true"
      />
      {renderInPortal(missingFieldsModal)}
      {renderInPortal(confirmModal)}
    </>
  );
}

function getMissingJrFields(formData: FormData) {
  const missingFields = jrRequiredFields
    .filter((field) => (field.when ? field.when(formData) : true))
    .filter((field) => !getFormValue(formData, field.name))
    .map((field) => field.label);

  const budgetNo = getFormValue(formData, "budgetNo");
  if (budgetNo.length > 12) {
    missingFields.push("เลขที่งบประมาณต้องไม่เกิน 12 ตัว");
  }

  return missingFields;
}

function getFormValue(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

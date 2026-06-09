"use client";

import { AlertCircle, CheckCircle2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

type MissingField = {
  name: string;
  label: string;
  when?: (formData: FormData) => boolean;
};

const requiredFields: MissingField[] = [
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
    when: (formData) => !getValue(formData, "workType").includes("Breakdown"),
  },
  { name: "workDetail", label: "รายละเอียดงาน" },
  { name: "operationStatus", label: "Operation status" },
];

export default function JrSubmitReadiness() {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [missingFields, setMissingFields] = useState<string[]>([]);

  const statusText = useMemo(() => {
    if (missingFields.length === 0) {
      return "ข้อมูลครบแล้ว พร้อม Submit ส่งให้ผู้อนุมัติ";
    }

    return `ยังขาด ${missingFields.length} รายการก่อน Submit`;
  }, [missingFields.length]);

  useEffect(() => {
    const form = wrapperRef.current?.closest("form");
    if (!form) return;

    let frameId = 0;

    const update = () => {
      window.cancelAnimationFrame(frameId);
      frameId = window.requestAnimationFrame(() => {
        const formData = new FormData(form);
        const nextMissing = requiredFields
          .filter((field) => (field.when ? field.when(formData) : true))
          .filter((field) => !getValue(formData, field.name))
          .map((field) => field.label);

        const budgetNo = getValue(formData, "budgetNo");
        if (budgetNo.length > 12) {
          nextMissing.push("เลขที่งบประมาณต้องไม่เกิน 12 ตัว");
        }

        setMissingFields(nextMissing);
      });
    };

    const scheduleUpdate = () => {
      window.setTimeout(update, 0);
    };

    update();
    form.addEventListener("input", scheduleUpdate);
    form.addEventListener("change", scheduleUpdate);
    form.addEventListener("invalid", scheduleUpdate, true);
    window.addEventListener("jr-work-type-changed", scheduleUpdate);
    window.addEventListener("jr-requester-selected", scheduleUpdate);

    return () => {
      window.cancelAnimationFrame(frameId);
      form.removeEventListener("input", scheduleUpdate);
      form.removeEventListener("change", scheduleUpdate);
      form.removeEventListener("invalid", scheduleUpdate, true);
      window.removeEventListener("jr-work-type-changed", scheduleUpdate);
      window.removeEventListener("jr-requester-selected", scheduleUpdate);
    };
  }, []);

  const isReady = missingFields.length === 0;

  return (
    <section
      ref={wrapperRef}
      className={`rounded-xl border px-4 py-3 text-sm shadow-sm ${
        isReady
          ? "border-green-200 bg-green-50 text-green-800"
          : "border-amber-200 bg-amber-50 text-amber-900"
      }`}
      aria-live="polite"
    >
      <div className="flex items-start gap-3">
        <div
          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
            isReady ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"
          }`}
        >
          {isReady ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-bold">{statusText}</div>
          {isReady ? (
            <p className="mt-1 text-xs font-semibold text-green-700">
              ตรวจสอบข้อมูลอีกครั้ง แล้วกด Submit เพื่อส่งเมลหาผู้อนุมัติ
            </p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-2">
              {missingFields.map((field) => (
                <span
                  key={field}
                  className="rounded-full border border-amber-200 bg-white px-2.5 py-1 text-xs font-bold text-amber-900"
                >
                  {field}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function getValue(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

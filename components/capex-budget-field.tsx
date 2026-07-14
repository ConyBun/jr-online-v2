"use client";

import { useEffect, useState } from "react";

type CapexBudgetFieldProps = {
  defaultValue?: string;
};

export default function CapexBudgetField({
  defaultValue = "",
}: CapexBudgetFieldProps) {
  const [isCapex, setIsCapex] = useState(false);

  useEffect(() => {
    const update = () => {
      const selected = document.querySelector<HTMLInputElement>(
        'input[name="accountingCostType"]:checked',
      );
      setIsCapex(selected?.value.toUpperCase() === "CAPEX");
    };

    update();
    document.addEventListener("change", update);

    return () => {
      document.removeEventListener("change", update);
    };
  }, []);

  return (
    <div>
      <label className="block text-[13px] font-medium leading-5 text-[#374151]">
        เลขที่งบประมาณ {isCapex ? "" : "(ถ้ามี)"}
        {isCapex ? <span className="ml-1 text-red-600">*</span> : null}
      </label>
      <input
        name="budgetNo"
        defaultValue={defaultValue}
        maxLength={12}
        required={isCapex}
        title="เลขที่งบประมาณต้องไม่เกิน 12 ตัว"
        placeholder={isCapex ? "CAPEX ต้องกรอกเลขที่งบประมาณ" : "ป้อนตัวเลข 12 หลัก"}
        className="h-8 w-full rounded-sm border border-slate-300 px-3 text-center text-xs outline-none focus:border-[#7f1d1d]"
      />
      {isCapex ? (
        <p className="mt-1 text-[11px] font-semibold text-[#7f1d1d]">
          CAPEX ต้องกรอกเลขที่งบประมาณและแนบไฟล์ประกอบ
        </p>
      ) : null}
    </div>
  );
}

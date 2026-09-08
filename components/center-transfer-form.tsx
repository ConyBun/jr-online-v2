"use client";

import { useState } from "react";
import SpeechSearchButton from "@/components/speech-search-button";
import SubmitConfirmButton from "@/components/submit-confirm-button";

type CenterTransferFormProps = {
  action: string;
  jrId: string;
  sourcePlantCode: string;
  currentUnit?: "M" | "UT" | "ENG" | null;
};

const CENTER_UNITS = [
  { value: "M", label: "MTN" },
  { value: "UT", label: "UT" },
  { value: "ENG", label: "ENG" },
] as const;

export default function CenterTransferForm({ action, jrId, sourcePlantCode, currentUnit }: CenterTransferFormProps) {
  const [remark, setRemark] = useState("");
  const transferOptions = CENTER_UNITS.filter((unit) => unit.value !== currentUnit);

  return (
    <form action={action} method="post" className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 shadow-sm">
      <input type="hidden" name="jrId" value={jrId} />
      <input type="hidden" name="toPlantCode" value={sourcePlantCode} />
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm font-bold text-amber-950">ส่งต่อทีม
          <select name="toUnit" defaultValue={transferOptions[0]?.value} className="ml-2 h-10 rounded-md border border-amber-300 bg-white px-2 text-sm">
            {transferOptions.map((unit) => <option key={unit.value} value={unit.value}>{unit.label}</option>)}
          </select>
        </label>
        <div className="flex min-w-48 flex-1">
          <input name="remark" value={remark} onChange={(event) => setRemark(event.target.value)} maxLength={1000} placeholder="เหตุผลในการส่งต่อ (ถ้ามี)" className="h-10 min-w-0 flex-1 rounded-l-md border border-r-0 border-slate-300 bg-white px-3 text-sm" />
          <SpeechSearchButton onText={setRemark} title="พูดเพื่อกรอกเหตุผล" label="พูด" className="h-10 rounded-r-md" />
        </div>
        <SubmitConfirmButton title="ยืนยันการส่งต่องาน" message="ต้องการส่งต่องานให้ทีมที่เลือกใช่หรือไม่" confirmLabel="ส่งต่องาน" className="flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-md bg-amber-600 px-4 text-sm font-bold text-white hover:bg-amber-700">
          ส่งต่องาน
        </SubmitConfirmButton>
      </div>
    </form>
  );
}

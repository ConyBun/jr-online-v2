"use client";

import { useState } from "react";
import SpeechSearchButton from "@/components/speech-search-button";
import SubmitConfirmButton from "@/components/submit-confirm-button";
import { PLANT_OPTIONS } from "@/lib/plant-codes";

type CenterTransferFormProps = {
  action: string;
  jrId: string;
  sourcePlantCode: string;
  mode: "transfer" | "return";
};

export default function CenterTransferForm({ action, jrId, sourcePlantCode, mode }: CenterTransferFormProps) {
  const [remark, setRemark] = useState("");
  const isReturn = mode === "return";

  return (
    <form action={action} method="post" className={`mb-5 rounded-xl border p-4 shadow-sm ${isReturn ? "border-slate-300 bg-slate-50" : "border-amber-200 bg-amber-50"}`}>
      <input type="hidden" name="jrId" value={jrId} />
      {isReturn ? <input type="hidden" name="action" value="return" /> : null}
      <div className="flex flex-wrap items-end gap-3">
        {isReturn ? (
          <span className="text-sm font-bold text-slate-800">งานนี้ส่งมอบมาจาก Center ต้นทาง</span>
        ) : (
          <>
            <label className="text-sm font-bold text-amber-950">หน่วยงาน
              <select name="toUnit" defaultValue="M" className="ml-2 h-10 rounded-md border border-amber-300 bg-white px-2 text-sm">
                <option value="M">Maintenance</option><option value="UT">Utility</option><option value="ENG">Engineering</option>
              </select>
            </label>
            <label className="text-sm font-bold text-amber-950">Plant
              <select name="toPlantCode" defaultValue={sourcePlantCode} className="ml-2 h-10 rounded-md border border-amber-300 bg-white px-2 text-sm">
                {PLANT_OPTIONS.map((plant) => <option key={plant.plantCode} value={plant.plantCode}>{plant.label}</option>)}
              </select>
            </label>
          </>
        )}
        <div className="flex min-w-48 flex-1">
          <input name="remark" value={remark} onChange={(event) => setRemark(event.target.value)} maxLength={1000} placeholder={isReturn ? "เหตุผลที่ส่งกลับ (ถ้ามี)" : "เหตุผล (ถ้ามี)"} className="h-10 min-w-0 flex-1 rounded-l-md border border-r-0 border-slate-300 bg-white px-3 text-sm" />
          <SpeechSearchButton onText={setRemark} title="พูดเพื่อกรอกเหตุผล" label="พูด" className="h-10 rounded-r-md" />
        </div>
        <SubmitConfirmButton title={isReturn ? "ยืนยันการส่งกลับงาน" : "ยืนยันการมอบงาน"} message={isReturn ? "ต้องการส่งงานกลับไปยัง Center ต้นทางใช่หรือไม่" : "ยืนยันมอบงานให้ Center ปลายทางใช่หรือไม่"} confirmLabel={isReturn ? "ส่งกลับงาน" : "มอบงาน"} className={`flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-md px-4 text-sm font-bold text-white ${isReturn ? "bg-[#111827] hover:bg-black" : "bg-amber-600 hover:bg-amber-700"}`}>
          {isReturn ? "ส่งกลับ Center ต้นทาง" : "มอบงาน"}
        </SubmitConfirmButton>
      </div>
    </form>
  );
}

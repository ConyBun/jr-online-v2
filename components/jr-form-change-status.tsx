"use client";

import { Circle, CircleCheck, CircleDot } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export default function JrFormChangeStatus({ isEditMode = false }: { isEditMode?: boolean }) {
  const markerRef = useRef<HTMLDivElement>(null);
  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    const form = markerRef.current?.closest("form");
    if (!form) return;

    const markDirty = () => setIsDirty(true);

    form.addEventListener("input", markDirty);
    form.addEventListener("change", markDirty);
    window.addEventListener("jr-work-type-changed", markDirty);
    window.addEventListener("jr-requester-selected", markDirty);

    return () => {
      form.removeEventListener("input", markDirty);
      form.removeEventListener("change", markDirty);
      window.removeEventListener("jr-work-type-changed", markDirty);
      window.removeEventListener("jr-requester-selected", markDirty);
    };
  }, []);

  return (
    <div ref={markerRef} className="jr-form-change-status mr-auto flex items-center gap-2 px-1 text-xs font-semibold">
      {isDirty && isEditMode ? (
        <CircleCheck size={16} className="text-green-300" />
      ) : isDirty ? (
        <CircleDot size={16} className="text-amber-300" />
      ) : (
        <Circle size={16} className="text-slate-400" />
      )}
      <span
        className={
          isDirty && isEditMode
            ? "text-green-100"
            : isDirty
              ? "text-amber-100"
              : "text-slate-300"
        }
      >
        {isDirty && isEditMode
          ? "แก้ไขข้อมูลแล้ว สามารถกดบันทึกหรือ Submit ได้"
          : isDirty
            ? "มีข้อมูลที่ยังไม่ได้บันทึก"
            : isEditMode
              ? "กำลังแก้ไขเอกสาร"
              : "ยังไม่มีการแก้ไขเพิ่มเติม"}
      </span>
    </div>
  );
}

"use client";

import { CheckCircle2, Edit3, Loader2, Save, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

type AssignmentDetailEditorProps = {
  jrId: string;
  initialDetail: string;
  canEdit?: boolean;
};

export default function AssignmentDetailEditor({
  jrId,
  initialDetail,
  canEdit = true,
}: AssignmentDetailEditorProps) {
  const router = useRouter();
  const [isEditing, setIsEditing] = useState(false);
  const [detail, setDetail] = useState(initialDetail);
  const [draftDetail, setDraftDetail] = useState(initialDetail);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const startEdit = () => {
    setDraftDetail(detail);
    setError("");
    setMessage("");
    setIsEditing(true);
  };

  const cancelEdit = () => {
    setDraftDetail(detail);
    setError("");
    setIsEditing(false);
  };

  const saveDetail = async () => {
    const nextDetail = draftDetail.trim();

    if (!nextDetail) {
      setError("รายละเอียดงานต้องไม่ว่าง");
      return;
    }

    if (nextDetail.length > 4000) {
      setError("รายละเอียดงานต้องไม่เกิน 4000 ตัวอักษร");
      return;
    }

    setIsSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("api/jr-assignments/detail", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jrId, detail: nextDetail }),
      });
      const data = (await response.json()) as {
        success?: boolean;
        error?: string;
      };

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Update work detail failed");
      }

      setDetail(nextDetail);
      setDraftDetail(nextDetail);
      setIsEditing(false);
      setMessage("บันทึกรายละเอียดงานเรียบร้อยแล้ว");
      router.refresh();
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "บันทึกรายละเอียดงานไม่สำเร็จ",
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="mt-5 rounded-md border border-slate-200 bg-slate-50 p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm font-semibold text-[#111827]">รายละเอียดงาน</div>
        {!canEdit ? (
          <div className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-500">
            จ่ายงานให้ช่างแล้ว หากต้องการแก้ไขให้ดึงงานกลับก่อน
          </div>
        ) : isEditing ? (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={cancelEdit}
              disabled={isSaving}
              className="flex h-8 items-center gap-1 rounded-md border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <X size={14} />
              Cancel
            </button>
            <button
              type="button"
              onClick={saveDetail}
              disabled={isSaving}
              className="flex h-8 items-center gap-1 rounded-md bg-[#7f1d1d] px-3 text-xs font-bold text-white shadow-sm hover:bg-[#991b1b] disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {isSaving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              Save
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={startEdit}
            className="flex h-8 items-center gap-1 rounded-md bg-[#111827] px-3 text-xs font-bold text-white shadow-sm hover:bg-black"
          >
            <Edit3 size={14} />
            Edit
          </button>
        )}
      </div>

      {isEditing ? (
        <textarea
          value={draftDetail}
          onChange={(event) => {
            setDraftDetail(event.target.value);
            if (error) setError("");
          }}
          rows={7}
          maxLength={4000}
          className="w-full resize-y whitespace-pre-wrap rounded-md border border-slate-300 bg-white p-3 text-sm leading-6 text-[#111827] outline-none focus:border-[#7f1d1d]"
        />
      ) : (
        <p className="whitespace-pre-wrap text-sm leading-6 text-[#7f1d1d]">
          {detail || "-"}
        </p>
      )}

      {isEditing ? (
        <div className="mt-2 text-right text-[11px] font-semibold text-slate-500">
          {draftDetail.trim().length}/4000
        </div>
      ) : null}

      {message ? (
        <div className="mt-3 flex items-center gap-2 rounded-md border border-green-200 bg-green-50 px-3 py-2 text-xs font-bold text-green-800">
          <CheckCircle2 size={15} />
          {message}
        </div>
      ) : null}

      {error ? (
        <div className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-800">
          {error}
        </div>
      ) : null}
    </div>
  );
}

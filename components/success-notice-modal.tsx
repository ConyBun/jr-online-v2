"use client";

import { CheckCircle2, X } from "lucide-react";
import { useState } from "react";

type SuccessNoticeModalProps = {
  open: boolean;
  title: string;
  message: string;
  buttonLabel?: string;
};

export default function SuccessNoticeModal({
  open,
  title,
  message,
  buttonLabel = "ตกลง",
}: SuccessNoticeModalProps) {
  const [isOpen, setIsOpen] = useState(open);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/55 px-4">
      <div className="w-full max-w-sm rounded-2xl border border-green-200 bg-white p-6 text-center text-[#111827] shadow-2xl">
        <button
          type="button"
          onClick={() => setIsOpen(false)}
          className="ml-auto flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          aria-label="Close"
        >
          <X size={18} />
        </button>
        <div className="mx-auto mt-1 flex h-16 w-16 items-center justify-center rounded-full bg-green-50 text-green-600">
          <CheckCircle2 size={38} />
        </div>
        <h2 className="mt-4 text-lg font-bold">{title}</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">{message}</p>
        <button
          type="button"
          onClick={() => setIsOpen(false)}
          className="mt-5 h-10 w-full rounded-md bg-[#111827] text-sm font-bold text-white shadow-md hover:bg-black"
        >
          {buttonLabel}
        </button>
      </div>
    </div>
  );
}

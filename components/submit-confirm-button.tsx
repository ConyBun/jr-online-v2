"use client";

import { CheckCircle2, Send, X } from "lucide-react";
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
};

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
}: SubmitConfirmButtonProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isConfirmed, setIsConfirmed] = useState(false);

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (isConfirmed) {
      setIsConfirmed(false);
      return;
    }

    event.preventDefault();
    setIsOpen(true);
  };

  const confirmSubmit = () => {
    setIsOpen(false);
    setIsConfirmed(true);
    window.setTimeout(() => buttonRef.current?.click(), 0);
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="submit"
        formAction={formAction}
        formNoValidate={formNoValidate}
        disabled={disabled}
        onClick={handleClick}
        className={className}
        title={buttonTitle}
        aria-label={buttonTitle}
      >
        {children}
        {icon}
      </button>

      {isOpen ? (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 px-4">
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
      ) : null}
    </>
  );
}

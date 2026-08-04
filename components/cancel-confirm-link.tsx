"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

type CancelConfirmLinkProps = {
  href: string;
  className?: string;
  children: React.ReactNode;
};

export default function CancelConfirmLink({
  href,
  className = "",
  children,
}: CancelConfirmLinkProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className={className}
      >
        {children}
      </button>

      {isOpen ? (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/55 px-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-jr-title"
            className="w-full max-w-md rounded-xl bg-white p-5 text-[#111827] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="cancel-jr-title" className="text-base font-bold">
                  ยืนยันการยกเลิก
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  หากกดยืนยัน ระบบจะไม่บันทึกข้อมูลที่กรอกไว้ก่อนหน้านี้
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="ปิด"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="h-11 rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                กลับไปกรอกต่อ
              </button>
              <button
                type="button"
                onClick={() => router.push(href)}
                className="h-11 rounded-md bg-[#7f1d1d] px-5 text-sm font-bold text-white shadow-md hover:bg-[#991b1b]"
              >
                ยืนยันยกเลิก
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

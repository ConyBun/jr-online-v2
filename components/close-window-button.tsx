"use client";

import type { ReactNode } from "react";
import { useState } from "react";

type CloseWindowButtonProps = {
  className?: string;
  children?: ReactNode;
  fallbackHref?: string;
  fallbackLabel?: string;
};

export function CloseWindowButton({
  className = "",
  children = "ปิดหน้านี้",
  fallbackHref = "/login",
  fallbackLabel = "กลับเข้าสู่ JR Online",
}: CloseWindowButtonProps) {
  const [showFallback, setShowFallback] = useState(false);

  const closeWindow = () => {
    setShowFallback(false);

    try {
      if (window.history.length <= 1) {
        window.open("", "_self");
      }
      window.close();
    } catch {
      // Ignore and continue to fallback behavior.
    }

    window.setTimeout(() => {
      if (document.visibilityState === "hidden") {
        return;
      }

      try {
        window.location.replace("about:blank");
      } catch {
        setShowFallback(true);
        return;
      }

      window.setTimeout(() => {
        if (document.visibilityState !== "hidden") {
          setShowFallback(true);
        }
      }, 250);
    }, 350);
  };

  return (
    <>
      <button type="button" onClick={closeWindow} className={className}>
        {children}
      </button>
      {showFallback ? (
        <div className="basis-full text-center text-xs font-semibold text-slate-500">
          <span>ดำเนินการเรียบร้อยแล้ว หากหน้าเว็บไม่ปิด กรุณาปิดแท็บนี้ได้เลย</span>
          <a
            href={fallbackHref}
            className="ml-2 font-bold text-[#7f1d1d] underline underline-offset-2 hover:text-[#991b1b]"
          >
            {fallbackLabel}
          </a>
        </div>
      ) : null}
    </>
  );
}

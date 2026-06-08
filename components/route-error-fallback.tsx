"use client";

import { RefreshCw } from "lucide-react";
import { useEffect } from "react";

type RouteErrorFallbackProps = {
  error: Error & { digest?: string };
  unstable_retry: () => void;
  title?: string;
  description?: string;
};

export default function RouteErrorFallback({
  error,
  unstable_retry,
  title = "โหลดข้อมูลไม่สำเร็จ",
  description = "ระบบอาจใช้เวลาตอบสนองนานกว่าปกติ กรุณากด Reload เพื่อลองโหลดข้อมูลอีกครั้ง",
}: RouteErrorFallbackProps) {
  useEffect(() => {
    console.error("[route-error]", error);
  }, [error]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0f1115] px-6 text-[#111827]">
      <section className="w-full max-w-xl rounded-2xl border border-white/10 bg-white p-8 text-center shadow-2xl">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#7f1d1d]/10 text-[#7f1d1d]">
          <RefreshCw size={26} />
        </div>
        <p className="mt-5 text-xs font-bold uppercase tracking-[0.24em] text-[#7f1d1d]">
          JR Online
        </p>
        <h1 className="mt-2 text-2xl font-extrabold text-[#111827]">{title}</h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-600">
          {description}
        </p>

        {error.digest ? (
          <p className="mt-4 rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-500">
            Error ref: {error.digest}
          </p>
        ) : null}

        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={() => unstable_retry()}
            className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#7f1d1d] px-5 text-sm font-bold text-white shadow-lg shadow-red-950/20 transition hover:bg-[#991b1b]"
          >
            <RefreshCw size={16} />
            Reload
          </button>
        </div>
      </section>
    </main>
  );
}

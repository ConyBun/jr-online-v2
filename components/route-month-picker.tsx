"use client";

import { useRouter } from "next/navigation";
import { useRef } from "react";

type RouteMonthPickerProps = {
  month: string;
  basePath: string;
  preserve?: Record<string, string | undefined>;
};

export default function RouteMonthPicker({
  month,
  basePath,
  preserve = {},
}: RouteMonthPickerProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  const updateMonth = (value: string) => {
    if (!/^\d{4}-\d{2}$/.test(value)) return;

    const params = new URLSearchParams();

    for (const [key, preservedValue] of Object.entries(preserve)) {
      if (preservedValue) {
        params.set(key, preservedValue);
      }
    }

    params.set("month", value);
    params.set("page", "1");
    router.push(`${basePath}?${params.toString()}`);
  };

  const openPicker = () => {
    const input = inputRef.current;

    if (!input) return;

    try {
      input.showPicker?.();
    } catch {
      // Some browsers only allow showPicker from a direct click/tap gesture.
    }

    input.focus();
  };

  return (
    <label
      onClick={openPicker}
      className="flex cursor-pointer items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1"
    >
      <span className="text-xs font-bold text-slate-500">เลือกเดือน</span>
      <input
        ref={inputRef}
        type="month"
        value={month}
        onChange={(event) => updateMonth(event.target.value)}
        className="h-9 cursor-pointer rounded-full border border-slate-200 bg-white px-3 text-sm font-bold text-[#111827] outline-none transition hover:border-[#7f1d1d] focus:border-[#7f1d1d] focus:ring-2 focus:ring-red-100"
      />
    </label>
  );
}

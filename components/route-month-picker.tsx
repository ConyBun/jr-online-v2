"use client";

import { withAppBasePath } from "@/lib/app-paths";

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
  return (
    <form
      action={withAppBasePath(basePath)}
      method="get"
      className="w-full sm:w-auto"
    >
      {Object.entries(preserve).map(([key, preservedValue]) =>
        preservedValue ? (
          <input key={key} type="hidden" name={key} value={preservedValue} />
        ) : null,
      )}
      <input type="hidden" name="page" value="1" />
      <label className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 sm:w-auto">
        <span className="text-xs font-bold text-slate-500">เลือกเดือน</span>
        <input
          type="month"
          name="month"
          aria-label="เลือกเดือน"
          defaultValue={month}
          onClick={(event) => openNativeMonthPicker(event.currentTarget)}
          onChange={(event) => submitSelectedMonth(event.currentTarget)}
          className="h-9 min-w-0 cursor-pointer rounded-full border border-slate-200 bg-white px-3 text-sm font-bold text-[#111827] outline-none transition hover:border-[#7f1d1d] focus:border-[#7f1d1d] focus:ring-2 focus:ring-red-100"
        />
      </label>
    </form>
  );
}

function openNativeMonthPicker(input: HTMLInputElement) {
  try {
    input.showPicker?.();
  } catch {
    // The browser will keep its native month input behavior.
  }
}

function submitSelectedMonth(input: HTMLInputElement) {
  if (/^\d{4}-\d{2}$/.test(input.value)) {
    input.form?.requestSubmit();
  }
}

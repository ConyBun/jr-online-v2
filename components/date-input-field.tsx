"use client";

import { useRef } from "react";

type DateInputFieldProps = {
  name: string;
  label: string;
  defaultValue?: string;
};

export default function DateInputField({
  name,
  label,
  defaultValue = "",
}: DateInputFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const openPicker = () => {
    const input = inputRef.current;

    if (!input) return;

    input.focus();
    try {
      (input as HTMLInputElement & { showPicker?: () => void }).showPicker?.();
    } catch {
      // Some browsers only allow showPicker from direct click/tap events.
    }
  };

  return (
    <div>
      <label className="block text-[13px] font-medium leading-5 text-[#374151]">
        {label}
        <span className="text-red-600">*</span>
      </label>
      <input
        ref={inputRef}
        type="date"
        name={name}
        required
        defaultValue={defaultValue}
        onClick={openPicker}
        onFocus={openPicker}
        className="h-8 w-full cursor-pointer rounded-sm border border-slate-300 bg-white px-3 text-xs text-slate-700 outline-none focus:border-[#7f1d1d]"
      />
    </div>
  );
}

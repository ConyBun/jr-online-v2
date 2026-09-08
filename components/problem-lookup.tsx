"use client";

import { useState } from "react";

type ProblemLookupProps = {
  initialCode?: string;
};

const problemCodeOptions = [
  { label: "M", value: "M01" },
  { label: "E", value: "E01" },
  { label: "IO", value: "IO01" },
  { label: "EO", value: "EO01" },
  { label: "U", value: "U01" },
  { label: "PS", value: "PS01" },
  { label: "SD", value: "SD01" },
] as const;

export default function ProblemLookup({
  initialCode = "",
}: ProblemLookupProps) {
  const [code, setCode] = useState(initialCode);

  return (
    <div>
      <FieldLabel>รหัสปัญหา</FieldLabel>
      <input type="hidden" name="problemCode" value={code} />
      <div
        className="mt-1 grid grid-cols-4 gap-2 sm:grid-cols-7"
        role="radiogroup"
        aria-label="รหัสปัญหา"
      >
        {problemCodeOptions.map((option) => {
          const id = `problem-code-${option.label.toLowerCase()}`;
          const isSelected = code === option.value;

          return (
            <label
              key={option.value}
              htmlFor={id}
              className={[
                "flex h-9 w-full cursor-pointer items-center justify-center rounded-md border px-3 text-xs font-bold transition",
                "focus-within:ring-2 focus-within:ring-[#7f1d1d] focus-within:ring-offset-2",
                isSelected
                  ? "border-[#7f1d1d] bg-[#7f1d1d] text-white"
                  : "border-slate-300 bg-white text-slate-700 hover:border-[#7f1d1d]/60 hover:bg-red-50",
              ].join(" ")}
            >
              <input
                id={id}
                type="radio"
                name="problemCodeOption"
                value={option.value}
                checked={isSelected}
                onChange={() => setCode(option.value)}
                className="sr-only"
              />
              {option.label}
            </label>
          );
        })}
      </div>
    </div>
  );
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <label className="block text-[13px] font-medium leading-5 text-[#374151]">
      {children}
    </label>
  );
}

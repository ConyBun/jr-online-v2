"use client";

import { Monitor, Scan, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { saveViewModeCookie, type ViewMode } from "@/lib/view-mode";

type ViewModeSegmentedControlProps = {
  initialMode: ViewMode;
};

const modeOptions = [
  { value: "auto", label: "Auto", icon: Scan },
  { value: "mobile", label: "Mobile", icon: Smartphone },
  { value: "desktop", label: "PC", icon: Monitor },
] as const;

export default function ViewModeSegmentedControl({
  initialMode,
}: ViewModeSegmentedControlProps) {
  const [mode, setMode] = useState(initialMode);

  useEffect(() => {
    document.documentElement.dataset.viewMode = mode;
  }, [mode]);

  const changeMode = (nextMode: ViewMode) => {
    saveViewModeCookie(nextMode);
    setMode(nextMode);
  };

  return (
    <div className="rounded-lg bg-white/10 p-1" role="group" aria-label="เลือกรูปแบบหน้าจอ">
      <div className="grid grid-cols-3 gap-1">
        {modeOptions.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            aria-label={`ใช้รูปแบบ ${label}`}
            aria-pressed={mode === value}
            title={label}
            onClick={() => changeMode(value)}
            className="flex h-10 min-w-20 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-bold text-slate-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300 aria-pressed:bg-[#7f1d1d] aria-pressed:text-white"
          >
            <Icon size={15} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

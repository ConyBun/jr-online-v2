"use client";

import { Monitor, Scan, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { saveViewModeCookie, type ViewMode } from "@/lib/view-mode";

type ViewModeSwitcherProps = {
  initialMode: ViewMode;
};

const modeOptions = [
  { value: "auto", label: "อัตโนมัติ", icon: Scan },
  { value: "mobile", label: "Mobile", icon: Smartphone },
  { value: "desktop", label: "PC", icon: Monitor },
] as const;

export default function ViewModeSwitcher({ initialMode }: ViewModeSwitcherProps) {
  const [mode, setMode] = useState(initialMode);

  useEffect(() => {
    document.documentElement.dataset.viewMode = mode;
  }, [mode]);

  const changeMode = (nextMode: ViewMode) => {
    saveViewModeCookie(nextMode);
    setMode(nextMode);
  };

  return (
    <div className="view-mode-switcher border-t border-white/10 px-2 pt-4">
      <p className="view-mode-switcher-label mb-2 text-center text-[11px] font-semibold text-slate-400">
        รูปแบบหน้าจอ
      </p>
      <div className="view-mode-switcher-desktop grid grid-cols-3 gap-1 rounded-lg bg-black/25 p-1" role="group" aria-label="เลือกรูปแบบหน้าจอ">
        {modeOptions.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            aria-label={`ใช้รูปแบบ ${label}`}
            aria-pressed={mode === value}
            title={label}
            onClick={() => changeMode(value)}
            className="flex min-h-9 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-white/10 hover:text-white focus:outline-none focus:ring-2 focus:ring-red-300/70 aria-pressed:bg-[#7f1d1d] aria-pressed:text-white"
          >
            <Icon size={16} aria-hidden="true" />
          </button>
        ))}
      </div>
      <label className="view-mode-switcher-mobile hidden">
        <span className="sr-only">เลือกรูปแบบหน้าจอ</span>
        <select
          value={mode}
          onChange={(event) => changeMode(event.target.value as ViewMode)}
          className="h-11 w-[112px] rounded-md border border-white/15 bg-[#181b22] px-2 text-xs font-bold text-white outline-none focus:border-red-400 focus:ring-2 focus:ring-red-300/60"
          aria-label="เลือกรูปแบบหน้าจอ"
        >
          {modeOptions.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

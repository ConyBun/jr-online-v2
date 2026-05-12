"use client";

import { Printer } from "lucide-react";

export default function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="flex h-11 w-40 items-center justify-center gap-2 rounded-md bg-[#7f1d1d] text-sm font-semibold text-white shadow-md hover:bg-[#991b1b]"
    >
      <Printer size={18} />
      Export PDF
    </button>
  );
}

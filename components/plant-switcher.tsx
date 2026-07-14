"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Factory } from "lucide-react";
import { withAppBasePath } from "@/lib/app-paths";
import { PLANT_CODES } from "@/lib/plant-codes";

type PlantSwitcherProps = {
  currentPlant?: string | null;
};

export default function PlantSwitcher({ currentPlant }: PlantSwitcherProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const query = searchParams.toString();
  const returnTo = query ? `${pathname}?${query}` : pathname;

  return (
    <div className="w-full px-2">
      <div className="rounded-xl border border-white/10 bg-black/20 p-2">
        <div className="mb-2 flex items-center justify-center gap-1.5 text-[11px] font-bold text-slate-300">
          <Factory size={13} aria-hidden="true" />
          Plant
        </div>
        <div className="grid grid-cols-2 gap-1">
          {PLANT_CODES.map((plantCode) => {
            const isActive = plantCode === currentPlant;

            return (
              <form key={plantCode} action={withAppBasePath("/api/session/plant")} method="post">
                <input type="hidden" name="plantCode" value={plantCode} />
                <input type="hidden" name="returnTo" value={returnTo} />
                <button
                  type="submit"
                  disabled={isActive}
                  className={`h-8 w-full rounded-md text-[11px] font-bold transition focus:outline-none focus:ring-2 focus:ring-red-300 ${
                    isActive
                      ? "cursor-default bg-[#7f1d1d] text-white"
                      : "bg-white/5 text-slate-200 hover:bg-white/12 hover:text-white"
                  }`}
                  aria-pressed={isActive}
                  title={`Switch Plant ${plantCode}`}
                >
                  {plantCode}
                </button>
              </form>
            );
          })}
        </div>
      </div>
    </div>
  );
}

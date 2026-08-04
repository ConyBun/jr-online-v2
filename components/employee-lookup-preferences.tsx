"use client";

import { useCallback, useEffect, useState } from "react";
import { Clock3, Search, Star } from "lucide-react";
import { withAppBasePath } from "@/lib/app-paths";

export type EmployeeLookupPerson = {
  id: string;
  username: string | null;
  name: string;
  department: string | null;
  costCenter: string | null;
  email: string | null;
};

export type EmployeeLookupSuggestion = EmployeeLookupPerson & {
  isFavorite: boolean;
};

export type EmployeeLookupTab = "all" | "recent" | "favorite";

type SuggestionData = {
  favorites: EmployeeLookupSuggestion[];
  recents: EmployeeLookupSuggestion[];
};

export const EMPLOYEE_LOOKUP_PREFERENCES_CHANGED_EVENT =
  "employee-lookup-preferences-changed";

export function useEmployeeLookupPreferences() {
  const [favorites, setFavorites] = useState<EmployeeLookupSuggestion[]>([]);
  const [recents, setRecents] = useState<EmployeeLookupSuggestion[]>([]);
  const [isLoadingPreferences, setIsLoadingPreferences] = useState(true);
  const [savingFavoriteKey, setSavingFavoriteKey] = useState("");

  useEffect(() => {
    const abortController = new AbortController();

    void fetch(withAppBasePath("/api/employee-lookup-preferences"), {
      signal: abortController.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("load failed");
        return (await response.json()) as { success: boolean; data?: SuggestionData };
      })
      .then((result) => {
        if (result.success && result.data) {
          setFavorites(result.data.favorites);
          setRecents(result.data.recents);
        }
      })
      .catch(() => {
        // Preferences are optional; regular employee search remains available.
      })
      .finally(() => setIsLoadingPreferences(false));

    return () => abortController.abort();
  }, []);

  useEffect(() => {
    const syncPreferences = (event: Event) => {
      const data = (event as CustomEvent<SuggestionData>).detail;
      if (!data) return;
      setFavorites(data.favorites);
      setRecents(data.recents);
    };

    window.addEventListener(EMPLOYEE_LOOKUP_PREFERENCES_CHANGED_EVENT, syncPreferences);
    return () => window.removeEventListener(EMPLOYEE_LOOKUP_PREFERENCES_CHANGED_EVENT, syncPreferences);
  }, []);

  const savePreference = useCallback(
    async (
      employee: EmployeeLookupPerson,
      action: "touch" | "favorite",
      favorite?: boolean,
    ) => {
      const response = await fetch(withAppBasePath("/api/employee-lookup-preferences"), {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          employeeId: employee.id,
          username: employee.username,
          ...(action === "favorite" ? { favorite: Boolean(favorite) } : {}),
        }),
      });
      const result = (await response.json()) as {
        success: boolean;
        data?: SuggestionData;
        error?: string;
      };

      if (!response.ok || !result.success || !result.data) {
        throw new Error(result.error || "บันทึกรายการพนักงานไม่สำเร็จ");
      }

      setFavorites(result.data.favorites);
      setRecents(result.data.recents);
      window.dispatchEvent(
        new CustomEvent(EMPLOYEE_LOOKUP_PREFERENCES_CHANGED_EVENT, {
          detail: result.data,
        }),
      );
    },
    [],
  );

  const recordSelection = useCallback(
    (employee: EmployeeLookupPerson) => {
      void savePreference(employee, "touch").catch(() => {
        // Recent history must never block the primary selection action.
      });
    },
    [savePreference],
  );

  const toggleFavorite = useCallback(
    async (employee: EmployeeLookupPerson) => {
      const key = getEmployeeLookupKey(employee);
      const nextFavorite = !favorites.some(
        (favorite) => getEmployeeLookupKey(favorite) === key,
      );
      setSavingFavoriteKey(key);

      try {
        await savePreference(employee, "favorite", nextFavorite);
      } finally {
        setSavingFavoriteKey("");
      }
    },
    [favorites, savePreference],
  );

  const isFavorite = useCallback(
    (employee: EmployeeLookupPerson) => {
      const key = getEmployeeLookupKey(employee);
      return favorites.some((favorite) => getEmployeeLookupKey(favorite) === key);
    },
    [favorites],
  );

  return {
    favorites,
    recents,
    isLoadingPreferences,
    savingFavoriteKey,
    isFavorite,
    recordSelection,
    toggleFavorite,
  };
}

export function EmployeeLookupTabs({
  activeTab,
  onChange,
  favoriteCount,
  recentCount,
  isLoading = false,
}: {
  activeTab: EmployeeLookupTab;
  onChange: (tab: EmployeeLookupTab) => void;
  favoriteCount: number;
  recentCount: number;
  isLoading?: boolean;
}) {
  return (
    <div className="mb-3 flex flex-wrap gap-1 rounded-lg bg-slate-200/70 p-1" role="tablist">
      <EmployeeLookupTabButton
        active={activeTab === "all"}
        icon={<Search size={14} />}
        label="พนักงานทั้งหมด"
        onClick={() => onChange("all")}
      />
      <EmployeeLookupTabButton
        active={activeTab === "recent"}
        icon={<Clock3 size={14} />}
        label={`ล่าสุด${isLoading ? "" : ` (${recentCount})`}`}
        onClick={() => onChange("recent")}
      />
      <EmployeeLookupTabButton
        active={activeTab === "favorite"}
        icon={<Star size={14} />}
        label={`รายการโปรด${isLoading ? "" : ` (${favoriteCount})`}`}
        onClick={() => onChange("favorite")}
      />
    </div>
  );
}

export function EmployeeFavoriteButton({
  employee,
  isFavorite,
  isSaving,
  onToggle,
}: {
  employee: EmployeeLookupPerson;
  isFavorite: boolean;
  isSaving: boolean;
  onToggle: (employee: EmployeeLookupPerson) => void;
}) {
  return (
    <button
      type="button"
      disabled={isSaving}
      onClick={(event) => {
        event.stopPropagation();
        onToggle(employee);
      }}
      className={[
        "inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7f1d1d] focus-visible:ring-offset-1 disabled:cursor-wait disabled:opacity-50 motion-reduce:transition-none",
        isFavorite
          ? "bg-amber-100 text-amber-700 hover:bg-amber-200"
          : "text-slate-400 hover:bg-slate-100 hover:text-amber-700",
      ].join(" ")}
      aria-label={isFavorite ? `นำ ${employee.name} ออกจากรายการโปรด` : `เพิ่ม ${employee.name} เป็นรายการโปรด`}
      title={isFavorite ? "นำออกจากรายการโปรด" : "เพิ่มเป็นรายการโปรด"}
    >
      <Star size={16} fill={isFavorite ? "currentColor" : "none"} />
    </button>
  );
}

export function getEmployeeLookupEmptyMessage(tab: EmployeeLookupTab) {
  if (tab === "favorite") return "ยังไม่มีรายการโปรด กดดาวหน้าชื่อพนักงานเพื่อบันทึก";
  if (tab === "recent") return "ยังไม่มีพนักงานที่เลือกล่าสุด";
  return "พิมพ์คำค้นหาหรือกดพูดเพื่อค้นหา";
}

export function getEmployeeLookupKey(employee: EmployeeLookupPerson) {
  return `${employee.id.trim().toUpperCase()}|${employee.username?.trim().toUpperCase() ?? ""}`;
}

function EmployeeLookupTabButton({
  active,
  icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={[
        "flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7f1d1d] focus-visible:ring-offset-1 motion-reduce:transition-none",
        active
          ? "bg-white text-[#7f1d1d] shadow-sm"
          : "text-slate-600 hover:bg-white/70 hover:text-slate-900",
      ].join(" ")}
    >
      {icon}
      {label}
    </button>
  );
}

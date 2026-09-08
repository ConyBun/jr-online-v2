"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Clock3, Mail, Search, Star, UserRoundPlus, UsersRound, X } from "lucide-react";
import LookupPagination from "@/components/lookup-pagination";
import { EMPLOYEE_LOOKUP_PREFERENCES_CHANGED_EVENT } from "@/components/employee-lookup-preferences";
import SpeechSearchButton from "@/components/speech-search-button";
import { WORK_TYPE_CHANGED_EVENT } from "@/components/ranking-select-gate";
import { withAppBasePath } from "@/lib/app-paths";

export type CcRecipient = {
  rowKey?: string;
  id: string;
  username: string | null;
  name: string;
  department: string | null;
  costCenter: string | null;
  email: string | null;
};

type Pagination = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

type CcRecipientLookupProps = {
  initialRecipients?: CcRecipient[];
};

type CcSuggestion = CcRecipient & {
  isFavorite: boolean;
};

type SuggestionData = {
  favorites: CcSuggestion[];
  recents: CcSuggestion[];
};

type LookupTab = "all" | "recent" | "favorite";

const MAX_CC_RECIPIENTS = 20;

export default function CcRecipientLookup({
  initialRecipients = [],
}: CcRecipientLookupProps) {
  const [recipients, setRecipients] = useState(initialRecipients);
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [employees, setEmployees] = useState<CcRecipient[]>([]);
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1,
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [favorites, setFavorites] = useState<CcSuggestion[]>([]);
  const [recents, setRecents] = useState<CcSuggestion[]>([]);
  const [activeTab, setActiveTab] = useState<LookupTab>("all");
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(true);
  const [savingFavoriteKey, setSavingFavoriteKey] = useState("");
  const [isBreakdown, setIsBreakdown] = useState(false);
  const searchRequestId = useRef(0);
  const searchAbortController = useRef<AbortController | null>(null);

  const searchEmployees = useCallback(async (searchValue: string, page = 1) => {
    const requestId = searchRequestId.current + 1;
    searchRequestId.current = requestId;
    searchAbortController.current?.abort();
    const abortController = new AbortController();
    searchAbortController.current = abortController;
    setIsLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        q: searchValue.trim(),
        page: page.toString(),
        pageSize: "10",
        fast: "1",
      });
      const response = await fetch(
        `${withAppBasePath("/api/employees/search")}?${params.toString()}`,
        { signal: abortController.signal },
      );

      if (response.status === 401) throw new Error("unauthorized");
      if (!response.ok) throw new Error("search failed");

      const data = (await response.json()) as {
        employees: CcRecipient[];
        pagination?: Pagination;
      };

      if (requestId !== searchRequestId.current) return;
      setEmployees(data.employees);
      setPagination(
        data.pagination ?? {
          page,
          pageSize: 10,
          total: data.employees.length,
          totalPages: 1,
        },
      );
    } catch (searchError) {
      if (searchError instanceof Error && searchError.name === "AbortError") return;
      if (requestId === searchRequestId.current) {
        setError(
          searchError instanceof Error && searchError.message === "unauthorized"
            ? "Session หมดอายุ กรุณาเข้าสู่ระบบใหม่"
            : "ค้นหาพนักงานไม่สำเร็จ กรุณาลองอีกครั้ง",
        );
      }
    } finally {
      if (requestId === searchRequestId.current) setIsLoading(false);
    }
  }, []);

  const savePreference = useCallback(
    async (
      employee: CcRecipient,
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
        throw new Error(result.error || "บันทึกรายการไม่สำเร็จ");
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

  useEffect(() => () => searchAbortController.current?.abort(), []);

  useEffect(() => {
    const updateRequirement = (event: Event) => {
      const detail = (event as CustomEvent<{ workType?: string; targetUnit?: string }>).detail;
      const targetUnit = detail?.targetUnit?.toUpperCase() ?? "";
      const workType = detail?.workType ?? "";
      setIsBreakdown(
        workType.includes("Breakdown") ||
          workType.includes("(JRB)") ||
          (["UT", "ENG"].includes(targetUnit) && workType === "งานเร่งด่วน"),
      );
    };

    window.addEventListener(WORK_TYPE_CHANGED_EVENT, updateRequirement);
    updateRequirement(
      new CustomEvent(WORK_TYPE_CHANGED_EVENT, {
        detail: {
          workType: document.querySelector<HTMLInputElement>('input[name="workType"]')?.value,
          targetUnit: document.querySelector<HTMLInputElement>('input[name="targetUnit"]')?.value,
        },
      }),
    );
    return () => window.removeEventListener(WORK_TYPE_CHANGED_EVENT, updateRequirement);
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

  useEffect(() => {
    const abortController = new AbortController();

    void fetch(withAppBasePath("/api/employee-lookup-preferences"), {
      signal: abortController.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("load failed");
        return (await response.json()) as {
          success: boolean;
          data?: SuggestionData;
        };
      })
      .then((result) => {
        if (result.success && result.data) {
          setFavorites(result.data.favorites);
          setRecents(result.data.recents);
        }
      })
      .catch(() => {
        // Favorites are optional; employee search remains available if loading fails.
      })
      .finally(() => setIsLoadingSuggestions(false));

    return () => abortController.abort();
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => void searchEmployees(query, 1), 350);
    return () => window.clearTimeout(timer);
  }, [isOpen, query, searchEmployees]);

  const addRecipient = (employee: CcRecipient) => {
    if (recipients.length >= MAX_CC_RECIPIENTS) {
      setError(`เพิ่มผู้เกี่ยวข้องได้สูงสุด ${MAX_CC_RECIPIENTS} คน`);
      return;
    }

    const key = getRecipientKey(employee);
    if (recipients.some((recipient) => getRecipientKey(recipient) === key)) {
      setError("บุคคลนี้อยู่ในรายการ CC แล้ว");
      return;
    }

    setRecipients((current) => [...current, employee]);
    void savePreference(employee, "touch").catch(() => {
      // Recent suggestions must not block selecting a CC recipient.
    });
    setIsOpen(false);
    setQuery("");
    setEmployees([]);
    setError("");
  };

  const removeRecipient = (recipient: CcRecipient) => {
    const key = getRecipientKey(recipient);
    setRecipients((current) => current.filter((item) => getRecipientKey(item) !== key));
  };

  const toggleFavorite = async (employee: CcRecipient) => {
    const key = getRecipientKey(employee);
    const nextFavorite = !isFavoriteEmployee(employee, favorites);
    setSavingFavoriteKey(key);
    setError("");

    try {
      await savePreference(employee, "favorite", nextFavorite);
    } catch (favoriteError) {
      setError(
        favoriteError instanceof Error
          ? favoriteError.message
          : "บันทึกรายการโปรดไม่สำเร็จ",
      );
    } finally {
      setSavingFavoriteKey("");
    }
  };

  const openLookup = (tab: LookupTab) => {
    setActiveTab(tab);
    setIsOpen(true);
    setQuery("");
    setError("");
  };

  const closeLookup = () => {
    searchAbortController.current?.abort();
    searchRequestId.current += 1;
    setIsOpen(false);
    setIsLoading(false);
    setError("");
  };

  const quickFavorites = favorites
    .filter(
      (favorite) =>
        !recipients.some(
          (recipient) => getRecipientKey(recipient) === getRecipientKey(favorite),
        ),
    )
    .slice(0, 5);
  const visibleLookupEmployees =
    activeTab === "favorite"
      ? favorites
      : activeTab === "recent"
        ? recents
        : employees;

  return (
    <div className="col-span-2" data-jr-field="ccRecipients">
      <input type="hidden" name="ccRecipients" value={JSON.stringify(recipients)} />

      <div className="flex items-start justify-between gap-3">
        <div>
          <label className={`block text-[13px] font-semibold leading-5 ${
            isBreakdown ? "text-red-700" : "text-[#374151]"
          }`}>
            CC / ผู้เกี่ยวข้อง{isBreakdown ? <span className="ml-1 text-red-600">*</span> : null}
          </label>
          <p className={`text-[11px] leading-4 ${
            isBreakdown ? "font-extrabold text-red-700" : "text-slate-500"
          }`}>
            {isBreakdown
              ? "จำเป็นต้องเพิ่มผู้บังคับบัญชาอย่างน้อย 1 คนใน CC ก่อน Submit"
              : "รับอีเมลติดตามสถานะและเปิดดู JR ได้ โดยไม่มีสิทธิ์แก้ไข"}
          </p>
        </div>
        <span
          className={[
            "mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold",
            recipients.length > 0
              ? "bg-red-50 text-[#7f1d1d]"
              : "bg-slate-100 text-slate-500",
          ].join(" ")}
        >
          {recipients.length}/{MAX_CC_RECIPIENTS} คน
        </span>
      </div>

      <div className={`mt-2 rounded-lg border p-2.5 ${
        isBreakdown && recipients.length === 0
          ? "border-red-300 bg-red-50/70"
          : "border-slate-300 bg-slate-50/70"
      }`}>
        {isBreakdown && recipients.length === 0 ? (
          <div className="mb-2 rounded-md bg-red-600 px-3 py-2 text-xs font-extrabold text-white">
            กรุณาเพิ่มผู้บังคับบัญชาใน CC ก่อนกด Submit
          </div>
        ) : null}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-2 text-xs text-slate-600">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white text-[#7f1d1d] ring-1 ring-slate-200">
              <Mail size={15} aria-hidden="true" />
            </span>
            <span className="font-medium">
              {recipients.length > 0
                ? `เลือกแล้ว ${recipients.length} คน`
                : "เพิ่มบุคคลที่ต้องการติดตาม JR นี้"}
            </span>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => openLookup("favorite")}
              disabled={recipients.length >= MAX_CC_RECIPIENTS}
              className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md bg-white px-3 text-xs font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#7f1d1d]/30 disabled:cursor-not-allowed disabled:text-slate-400 sm:flex-none"
            >
              <Star size={14} aria-hidden="true" />
              รายการโปรด
            </button>
            <button
              type="button"
              onClick={() => openLookup("all")}
              disabled={recipients.length >= MAX_CC_RECIPIENTS}
              className="flex h-8 flex-1 items-center justify-center gap-2 rounded-md bg-[#7f1d1d] px-3 text-xs font-semibold text-white hover:bg-[#991b1b] focus:outline-none focus:ring-2 focus:ring-[#7f1d1d]/30 disabled:cursor-not-allowed disabled:bg-slate-300 sm:flex-none"
            >
              <Search size={14} aria-hidden="true" />
              ค้นหาและเพิ่ม
            </button>
          </div>
        </div>

        {quickFavorites.length > 0 ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <span className="mr-0.5 flex items-center gap-1 text-[11px] font-semibold text-slate-500">
              <Star size={12} className="fill-amber-400 text-amber-500" aria-hidden="true" />
              เพิ่มด่วน
            </span>
            {quickFavorites.map((favorite) => (
              <button
                key={getRecipientKey(favorite)}
                type="button"
                onClick={() => addRecipient(favorite)}
                className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-red-50 hover:text-[#7f1d1d] focus:outline-none focus:ring-2 focus:ring-[#7f1d1d]/30"
                title={`เพิ่ม ${favorite.name} เป็นผู้เกี่ยวข้อง`}
              >
                + {favorite.name}
              </button>
            ))}
          </div>
        ) : null}

        {recipients.length > 0 ? (
          <ul
            className="mt-2.5 grid gap-2 sm:grid-cols-2"
            aria-label="รายชื่อผู้เกี่ยวข้อง"
          >
            {recipients.map((recipient) => (
              <li
                key={getRecipientKey(recipient)}
                className="flex min-w-0 items-center gap-2 rounded-md bg-white px-2.5 py-2 ring-1 ring-slate-200"
              >
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-50 text-[11px] font-bold text-[#7f1d1d]"
                  aria-hidden="true"
                >
                  {getRecipientInitial(recipient)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold text-slate-800">
                    {recipient.name}
                  </span>
                  <span className="block truncate text-[11px] text-slate-500">
                    {recipient.id}
                    {recipient.department ? ` · ${recipient.department}` : ""}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => removeRecipient(recipient)}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-700 focus:outline-none focus:ring-2 focus:ring-[#7f1d1d]/30"
                  aria-label={`ลบ ${recipient.name} ออกจากผู้เกี่ยวข้อง`}
                  title={`ลบ ${recipient.name}`}
                >
                  <X size={14} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-2.5 flex items-center justify-center gap-2 rounded-md bg-white px-3 py-3 text-xs text-slate-500 ring-1 ring-slate-200">
            <UserRoundPlus size={16} aria-hidden="true" />
            ยังไม่ได้เพิ่มผู้เกี่ยวข้อง
          </div>
        )}
      </div>

      {isOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cc-lookup-title"
            className="w-full max-w-4xl rounded-xl border border-slate-700 bg-[#f4f4f5] p-5 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 id="cc-lookup-title" className="text-sm font-semibold text-[#7f1d1d]">
                ค้นหาผู้เกี่ยวข้อง
              </h2>
              <button
                type="button"
                onClick={closeLookup}
                className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-white focus:outline-none focus:ring-2 focus:ring-[#7f1d1d]/30"
                aria-label="ปิดหน้าค้นหาผู้เกี่ยวข้อง"
              >
                <X size={18} />
              </button>
            </div>

            <div
              role="tablist"
              aria-label="ตัวกรองรายชื่อผู้เกี่ยวข้อง"
              className="mb-3 flex gap-1 rounded-md bg-slate-200 p-1"
            >
              <LookupTabButton
                active={activeTab === "all"}
                icon={<UsersRound size={14} />}
                label="พนักงานทั้งหมด"
                onClick={() => setActiveTab("all")}
              />
              <LookupTabButton
                active={activeTab === "recent"}
                icon={<Clock3 size={14} />}
                label="ล่าสุด"
                onClick={() => setActiveTab("recent")}
              />
              <LookupTabButton
                active={activeTab === "favorite"}
                icon={<Star size={14} />}
                label="รายการโปรด"
                onClick={() => setActiveTab("favorite")}
              />
            </div>

            {activeTab === "all" ? (
              <div className="flex h-9">
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      void searchEmployees(query, 1);
                    }
                  }}
                  placeholder="พิมพ์เลขพนักงาน, username, ชื่อ หรือนามสกุล"
                  className="min-w-0 flex-1 rounded-l-md border border-r-0 border-slate-300 px-3 text-sm text-slate-700 outline-none focus:border-[#7f1d1d]"
                  autoFocus
                />
                <SpeechSearchButton
                  onText={setQuery}
                  title="พูดเพื่อค้นหาผู้เกี่ยวข้อง"
                  className="rounded-r-md"
                />
              </div>
            ) : (
              <p className="rounded-md bg-white px-3 py-2 text-xs text-slate-600 ring-1 ring-slate-200">
                {activeTab === "favorite"
                  ? "กดดาวในรายชื่อพนักงานเพื่อเพิ่มหรือลบรายการโปรด"
                  : "แสดงพนักงานที่คุณเลือกเป็น CC ล่าสุด"}
              </p>
            )}

            {error ? <p className="mt-2 text-xs font-medium text-red-700">{error}</p> : null}
            {activeTab === "all" && isLoading && employees.length > 0 ? (
              <p className="mt-2 text-xs font-semibold text-[#7f1d1d]">กำลังอัปเดตข้อมูล...</p>
            ) : null}

            <div className="mt-4 max-h-80 overflow-auto rounded-md border border-slate-300 bg-white">
              <table className="w-full table-fixed border-collapse text-xs text-slate-700">
                <colgroup>
                  <col className="w-[120px]" />
                  <col />
                  <col className="w-[170px]" />
                  <col className="w-[64px]" />
                  <col className="w-[82px]" />
                </colgroup>
                <thead className="sticky top-0 bg-[#181b22] text-center text-[11px] font-semibold text-white">
                  <tr>
                    <th className="border-r px-2 py-2">รหัส</th>
                    <th className="border-r px-2 py-2">ชื่อ-นามสกุล</th>
                    <th className="border-r px-2 py-2">แผนก</th>
                    <th className="border-r px-2 py-2">โปรด</th>
                    <th className="px-2 py-2">เลือก</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleLookupEmployees.length > 0 ? (
                    visibleLookupEmployees.map((employee, index) => {
                      const isSelected = recipients.some(
                        (recipient) => getRecipientKey(recipient) === getRecipientKey(employee),
                      );
                      const isFavorite = isFavoriteEmployee(employee, favorites);
                      const isSavingFavorite =
                        savingFavoriteKey === getRecipientKey(employee);
                      return (
                        <tr
                          key={employee.rowKey ?? `${getRecipientKey(employee)}-${index}`}
                          onClick={() => {
                            if (!isSelected) addRecipient(employee);
                          }}
                          tabIndex={isSelected ? -1 : 0}
                          aria-disabled={isSelected}
                          onKeyDown={(event) => {
                            if (
                              !isSelected &&
                              (event.key === "Enter" || event.key === " ")
                            ) {
                              event.preventDefault();
                              addRecipient(employee);
                            }
                          }}
                          className={[
                            "border-t border-slate-200 focus:outline-none",
                            isSelected
                              ? "bg-slate-50 text-slate-400"
                              : "cursor-pointer hover:bg-red-50 focus:bg-red-50",
                          ].join(" ")}
                        >
                          <td className="border-r px-2 py-2 font-semibold">{employee.id}</td>
                          <td className="border-r px-2 py-2">{employee.name}</td>
                          <td className="border-r px-2 py-2">{employee.department ?? "-"}</td>
                          <td className="border-r px-2 py-1 text-center">
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                void toggleFavorite(employee);
                              }}
                              disabled={isSavingFavorite}
                              className={[
                                "inline-flex h-7 w-7 items-center justify-center rounded-md focus:outline-none focus:ring-2 focus:ring-amber-400/50 disabled:cursor-wait disabled:opacity-50",
                                isFavorite
                                  ? "bg-amber-50 text-amber-500"
                                  : "text-slate-400 hover:bg-amber-50 hover:text-amber-500",
                              ].join(" ")}
                              aria-label={
                                isFavorite
                                  ? `นำ ${employee.name} ออกจากรายการโปรด`
                                  : `เพิ่ม ${employee.name} ในรายการโปรด`
                              }
                              title={isFavorite ? "นำออกจากรายการโปรด" : "เพิ่มในรายการโปรด"}
                            >
                              <Star
                                size={15}
                                className={isFavorite ? "fill-current" : ""}
                              />
                            </button>
                          </td>
                          <td className="px-2 py-1 text-center">
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                addRecipient(employee);
                              }}
                              disabled={isSelected}
                              className="h-7 w-14 rounded-sm bg-[#7f1d1d] text-[11px] font-semibold text-white hover:bg-[#991b1b] disabled:cursor-not-allowed disabled:bg-slate-300"
                            >
                              {isSelected ? "เพิ่มแล้ว" : "เลือก"}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={5} className="px-3 py-6 text-center text-xs text-slate-500">
                        {getEmptyLookupMessage({
                          activeTab,
                          isLoading,
                          isLoadingSuggestions,
                        })}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {activeTab === "all" ? (
              <LookupPagination
                page={pagination.page}
                totalPages={pagination.totalPages}
                total={pagination.total}
                isLoading={isLoading}
                onGoPage={(targetPage) => searchEmployees(query, targetPage)}
              />
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function getRecipientKey(recipient: CcRecipient) {
  return (recipient.id || recipient.username || recipient.email || recipient.name)
    .trim()
    .toLowerCase();
}

function getRecipientInitial(recipient: CcRecipient) {
  const englishUsername = recipient.username?.match(/[a-z]+/i)?.[0] ?? "";
  if (englishUsername) return englishUsername.slice(0, 2).toUpperCase();

  const englishId = recipient.id.match(/[a-z]+/i)?.[0] ?? "";
  if (englishId) return englishId.slice(0, 2).toUpperCase();

  return recipient.id.replace(/\D/g, "").slice(-2) || "CC";
}

function isFavoriteEmployee(employee: CcRecipient, favorites: CcSuggestion[]) {
  const key = getRecipientKey(employee);
  return favorites.some((favorite) => getRecipientKey(favorite) === key);
}

function getEmptyLookupMessage({
  activeTab,
  isLoading,
  isLoadingSuggestions,
}: {
  activeTab: LookupTab;
  isLoading: boolean;
  isLoadingSuggestions: boolean;
}) {
  if (activeTab === "all") {
    return isLoading ? "กำลังค้นหา..." : "พิมพ์คำค้นหาหรือกดพูดเพื่อค้นหา";
  }

  if (isLoadingSuggestions) return "กำลังโหลดรายการ...";
  if (activeTab === "favorite") return "ยังไม่มีรายการโปรด กดดาวจากหน้าพนักงานทั้งหมดเพื่อบันทึก";
  return "ยังไม่มีประวัติการเลือก CC";
}

function LookupTabButton({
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
        "flex h-8 flex-1 items-center justify-center gap-1.5 rounded-sm px-2 text-[11px] font-semibold focus:outline-none focus:ring-2 focus:ring-[#7f1d1d]/30",
        active
          ? "bg-white text-[#7f1d1d] shadow-sm"
          : "text-slate-600 hover:bg-white/60 hover:text-slate-900",
      ].join(" ")}
    >
      {icon}
      <span className="hidden sm:inline">{label}</span>
      <span className="sm:hidden">{label.replace("พนักงาน", "")}</span>
    </button>
  );
}

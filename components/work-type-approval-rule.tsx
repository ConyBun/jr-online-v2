"use client";

import {
  Banknote,
  CircleCheck,
  Ellipsis,
  FolderKanban,
  Plus,
  ShieldCheck,
  Siren,
  TriangleAlert,
  Trash2,
  User,
  Wrench,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import LookupPagination from "@/components/lookup-pagination";
import {
  EmployeeFavoriteButton,
  EmployeeLookupTabs,
  getEmployeeLookupEmptyMessage,
  getEmployeeLookupKey,
  type EmployeeLookupTab,
  useEmployeeLookupPreferences,
} from "@/components/employee-lookup-preferences";
import SpeechSearchButton from "@/components/speech-search-button";
import { WORK_TYPE_CHANGED_EVENT } from "@/components/ranking-select-gate";
import { withAppBasePath } from "@/lib/app-paths";

type Employee = {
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

type ApproverRow = {
  id: number;
  employee: Employee | null;
  value: string;
};

type WorkTypeApprovalRuleProps = {
  workTypes: string[];
  initialApprover?: Employee | null;
  initialWorkType?: string;
  initialTargetUnit?: string;
  initialApprovers?: string[];
  rankingSlot?: ReactNode;
};

type ResponsibleUnit = "M" | "UT" | "ENG";

const RESPONSIBLE_UNITS: ReadonlyArray<{ value: ResponsibleUnit; label: string }> = [
  { value: "M", label: "Maintenance" },
  { value: "UT", label: "Utility" },
  { value: "ENG", label: "Engineering" },
];

const JRP_WORK_TYPE = "JRP";

const UT_WORK_TYPES = [
  { value: "งานซ่อมทั่วไป (ไม่ด่วน)", label: "1. งานซ่อมทั่วไป (ไม่ด่วน)" },
  { value: "งานเร่งด่วน", label: "2. งานเร่งด่วน" },
  { value: "งานอื่นๆ", label: "3. งานอื่นๆ" },
] as const;

const ENG_WORK_TYPES = [
  { value: "งานซ่อมทั่วไป (ไม่ด่วน)", label: "1. งานซ่อมทั่วไป (ไม่ด่วน)" },
  { value: "งานเร่งด่วน", label: "2. งานเร่งด่วน" },
  { value: "งานอื่นๆ", label: "3. งานอื่นๆ" },
  { value: "CAPEX งานงบประมาณ", label: "4. CAPEX งานงบประมาณ" },
] as const;

export default function WorkTypeApprovalRule({
  workTypes,
  initialApprover,
  initialWorkType,
  initialTargetUnit,
  initialApprovers = [],
  rankingSlot,
}: WorkTypeApprovalRuleProps) {
  const initialRows = useMemo(
    () =>
      initialApprovers.length > 0
        ? initialApprovers.map((value, index) => ({ id: index + 1, employee: null, value }))
        : [{ id: 1, employee: initialApprover ?? null, value: formatEmployee(initialApprover) }],
    [initialApprover, initialApprovers],
  );
  const initialRow = useMemo(
    () =>
      initialRows[0] ?? {
        id: 1,
        employee: initialApprover ?? null,
        value: formatEmployee(initialApprover),
      },
    [initialApprover, initialRows],
  );
  const initialResponsibleUnit: ResponsibleUnit = initialTargetUnit === "UT" || initialWorkType === "UT"
    ? "UT"
    : initialTargetUnit === "ENG" || initialWorkType === "ENG"
      ? "ENG"
      : "M";
  const [responsibleUnit, setResponsibleUnit] = useState<ResponsibleUnit>(initialResponsibleUnit);
  const [selectedWorkType, setSelectedWorkType] = useState(
    getInitialWorkType(initialResponsibleUnit, initialWorkType, workTypes),
  );
  const [lastMaintenanceWorkType, setLastMaintenanceWorkType] = useState(
    initialResponsibleUnit === "M" ? initialWorkType || workTypes[0] || "" : workTypes[0] || "",
  );
  const [approvers, setApprovers] = useState<ApproverRow[]>(initialRows);
  const [activeRowId, setActiveRowId] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    pageSize: 5,
    total: 0,
    totalPages: 1,
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState<EmployeeLookupTab>("all");
  const {
    favorites,
    recents,
    isLoadingPreferences,
    savingFavoriteKey,
    isFavorite,
    recordSelection,
    toggleFavorite,
  } = useEmployeeLookupPreferences();
  const searchRequestId = useRef(0);
  const searchAbortController = useRef<AbortController | null>(null);
  const managerResolveRequestId = useRef(0);
  const isBreakdown = isBreakdownWorkType(selectedWorkType, responsibleUnit);
  const isUrgent = selectedWorkType.includes("เร่งด่วน");

  const approverText = useMemo(
    () => approvers.map((approver) => approver.value.trim()).filter(Boolean).join(", "),
    [approvers]
  );

  const notifyWorkTypeChange = (workType: string, targetUnit = responsibleUnit) => {
    window.dispatchEvent(
      new CustomEvent(WORK_TYPE_CHANGED_EVENT, { detail: { workType, targetUnit } }),
    );
  };

  const selectResponsibleUnit = (unit: ResponsibleUnit) => {
    setResponsibleUnit(unit);
    const nextWorkType = unit === "M"
      ? lastMaintenanceWorkType
        : unit === "UT"
          ? UT_WORK_TYPES[0].value
        : unit === "ENG"
            ? ENG_WORK_TYPES[0].value
            : JRP_WORK_TYPE;
    setSelectedWorkType(nextWorkType);
    notifyWorkTypeChange(nextWorkType, unit);

    if (unit !== "M") {
      setApprovers((current) => [current[0] ?? initialRow]);
    }
  };

  const selectWorkType = (workType: string) => {
    setSelectedWorkType(workType);
    setLastMaintenanceWorkType(workType);
    notifyWorkTypeChange(workType);

    if (workType.includes("Breakdown")) {
      setApprovers((current) => [current[0] ?? initialRow]);
    }
  };

  const resolveManagerEmployee = useCallback(async (manager: Employee) => {
    const managerSearchKey = manager.id || manager.username || manager.email || manager.name;
    const requestId = managerResolveRequestId.current + 1;
    managerResolveRequestId.current = requestId;

    if (!managerSearchKey) {
      return manager;
    }

    try {
      const params = new URLSearchParams({
        q: managerSearchKey,
        page: "1",
        pageSize: "10",
        fast: "1",
        includeManagers: "1",
      });
      const response = await fetch(`${withAppBasePath("/api/employees/search")}?${params.toString()}`);

      if (!response.ok) {
        throw new Error("manager lookup failed");
      }

      const data = (await response.json()) as { employees: Employee[] };
      if (requestId !== managerResolveRequestId.current) {
        return null;
      }

      return findBestEmployeeMatch(data.employees, manager) ?? manager;
    } catch {
      if (requestId !== managerResolveRequestId.current) {
        return null;
      }

      return manager;
    }
  }, []);

  useEffect(() => {
    const updateRequesterManager = (event: Event) => {
      const manager = (event as CustomEvent<{ manager?: Employee | null }>).detail?.manager;

      if (!manager) return;

      void resolveManagerEmployee(manager).then((resolvedManager) => {
        if (!resolvedManager) return;

        setApprovers((current) => {
          const firstRow = current[0] ?? initialRow;
          const updatedFirstRow = {
            ...firstRow,
            employee: resolvedManager,
            value: formatEmployee(resolvedManager),
          };

          return isBreakdown ? [updatedFirstRow] : [updatedFirstRow, ...current.slice(1)];
        });
      });
    };

    window.addEventListener("jr-requester-selected", updateRequesterManager);

    return () => {
      window.removeEventListener("jr-requester-selected", updateRequesterManager);
    };
  }, [initialRow, isBreakdown, resolveManagerEmployee]);

  const addApprover = () => {
    if (isBreakdown) return;

    setApprovers((current) => [
      ...current,
      { id: Math.max(...current.map((approver) => approver.id)) + 1, employee: null, value: "" },
    ]);
  };

  const updateApprover = (id: number, value: string) => {
    setApprovers((current) =>
      current.map((approver) =>
        approver.id === id ? { ...approver, employee: null, value } : approver
      )
    );
  };

  const removeApprover = (id: number) => {
    setApprovers((current) =>
      current.length === 1 ? current : current.filter((approver) => approver.id !== id)
    );
  };

  const openLookup = (id: number) => {
    setActiveTab("all");
    setActiveRowId(id);
    setQuery("");
    setEmployees([]);
    setError("");
  };

  const closeLookup = () => {
    searchAbortController.current?.abort();
    searchRequestId.current += 1;
    setIsLoading(false);
    setActiveRowId(null);
    setQuery("");
    setEmployees([]);
    setError("");
  };

  const searchEmployees = useCallback(async (searchValue: string, page = 1) => {
    const searchText = activeTab === "all" ? searchValue.trim() : "";
    const requestId = searchRequestId.current + 1;
    searchRequestId.current = requestId;
    searchAbortController.current?.abort();
    const abortController = new AbortController();
    searchAbortController.current = abortController;
    setIsLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        q: searchText,
        page: page.toString(),
        pageSize: activeTab === "all" ? "10" : "30",
        fast: "1",
        includeManagers: "1",
      });
      if (activeTab !== "all") params.set("saved", activeTab);
      const response = await fetch(`${withAppBasePath("/api/employees/search")}?${params.toString()}`, {
        signal: abortController.signal,
      });

      if (!response.ok) {
        throw new Error("search failed");
      }

      const data = (await response.json()) as {
        employees: Employee[];
        pagination?: Pagination;
      };
      if (requestId !== searchRequestId.current) {
        return;
      }
      if (data.employees.length > 0 || page === 1) {
        setEmployees(data.employees);
      }
      setPagination(data.pagination ?? {
        page,
        pageSize: 10,
        total: data.employees.length,
        totalPages: 1,
      });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      if (requestId === searchRequestId.current) {
        setError("ค้นหาพนักงานไม่สำเร็จ");
      }
    } finally {
      if (requestId === searchRequestId.current) {
        setIsLoading(false);
      }
    }
  }, [activeTab]);

  useEffect(() => () => searchAbortController.current?.abort(), []);

  useEffect(() => {
    if (activeRowId === null || activeTab !== "all") return;

    const timer = window.setTimeout(() => {
      void searchEmployees(query, 1);
    }, 350);

    return () => window.clearTimeout(timer);
  }, [activeRowId, activeTab, query, searchEmployees]);

  const selectEmployee = (employee: Employee) => {
    if (activeRowId === null) return;

    setApprovers((current) =>
      current.map((approver) =>
        approver.id === activeRowId
          ? { ...approver, employee, value: formatEmployee(employee) }
          : approver
      )
    );
    recordSelection(employee);
    closeLookup();
  };

  const visibleEmployees: Employee[] =
    activeTab === "favorite"
      ? favorites
      : activeTab === "recent"
        ? recents
        : employees;

  return (
    <div className="space-y-4">
      <fieldset className="rounded-md" data-jr-field="workType">
        <legend className="text-[13px] font-medium leading-5 text-[#374151]">
          หน่วยงานผู้รับผิดชอบ<span className="text-red-600">*</span>
        </legend>
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {RESPONSIBLE_UNITS.map((unit, index) => (
            <WorkTypeOption
              key={unit.value}
              index={index}
              label={unit.label}
              checked={responsibleUnit === unit.value}
              onChange={() => selectResponsibleUnit(unit.value)}
              featured={unit.value === "M"}
            />
          ))}
        </div>
      </fieldset>

      {responsibleUnit === "M" ? (
        <fieldset className="rounded-md">
          <legend className="text-[13px] font-medium leading-5 text-[#374151]">
            ประเภทงาน Maintenance<span className="text-red-600">*</span>
          </legend>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {workTypes.map((type, index) => (
              <WorkTypeOption
                key={type}
                index={index}
                label={type}
                checked={selectedWorkType === type}
                onChange={() => selectWorkType(type)}
                featured={index === 0}
              />
            ))}
          </div>

          {isBreakdown ? (
          <div className="mt-2 flex items-center gap-2 rounded-md bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700">
            <CircleCheck size={15} className="shrink-0 text-[#7f1d1d]" />
            งาน Breakdown กำหนด Ranking เป็น ภายในวันที่รับ
          </div>
        ) : null}

          {isUrgent ? (
          <div className="mt-2 flex items-center gap-2 rounded-md bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
            <TriangleAlert size={15} className="shrink-0" />
            กรุณาแนบไฟล์ใบแจ้งงานเร่งด่วน
          </div>
          ) : null}
        </fieldset>
      ) : null}

      {responsibleUnit === "UT" ? (
        <fieldset className="rounded-md">
          <legend className="text-[13px] font-medium leading-5 text-[#374151]">
            ประเภทงาน Utility<span className="text-red-600">*</span>
          </legend>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {UT_WORK_TYPES.map((type, index) => (
              <WorkTypeOption
                key={type.value}
                index={index + 1}
                label={type.label}
                checked={selectedWorkType === type.value}
                onChange={() => selectWorkType(type.value)}
                featured={index === 0}
              />
            ))}
          </div>

          {isBreakdown ? (
            <div className="mt-2 flex items-center gap-2 rounded-md bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700">
              <CircleCheck size={15} className="shrink-0 text-[#7f1d1d]" />
              งานเร่งด่วน Utility จะกำหนด Ranking เป็น ภายในวันที่รับ
            </div>
          ) : null}
        </fieldset>
      ) : null}

      {responsibleUnit === "ENG" ? (
        <fieldset className="rounded-md">
          <legend className="text-[13px] font-medium leading-5 text-[#374151]">
            ประเภทงาน Engineering<span className="text-red-600">*</span>
          </legend>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {ENG_WORK_TYPES.map((type, index) => (
              <WorkTypeOption
                key={type.value}
                index={index + 1}
                label={type.label}
                checked={selectedWorkType === type.value}
                onChange={() => selectWorkType(type.value)}
                featured={index === 0}
              />
            ))}
          </div>

          {isBreakdown ? (
            <div className="mt-2 flex items-center gap-2 rounded-md bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700">
              <CircleCheck size={15} className="shrink-0 text-[#7f1d1d]" />
              งานเร่งด่วน Engineering จะกำหนด Ranking เป็น ภายในวันที่รับ
            </div>
          ) : null}
        </fieldset>
      ) : null}

      {isBreakdown ? (
        <div className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold leading-5 text-blue-900">
          งาน BD จะไม่ผ่านขั้นตอนอนุมัติ ระบบส่งเข้าหน้า Center โดยตรง กรุณาเพิ่มผู้บังคับบัญชาในรายการ CC ก่อนกด Submit
        </div>
      ) : null}

      <div className="rounded-md" data-jr-field="ranking">
        {rankingSlot}
      </div>

      {!isBreakdown ? (
      <section
        className="rounded-md border border-slate-200 bg-slate-50 p-3"
        data-jr-field="approvers"
      >
        <div className="mb-2 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-[13px] font-semibold text-[#7f1d1d]">ผู้อนุมัติ</h3>
            <p className="text-[11px] text-slate-500">
              {isBreakdown
                ? "งาน Breakdown เลือกได้ 1 คนเท่านั้น โดยเริ่มจากหัวหน้าของผู้แจ้งงาน"
                : "เริ่มจากหัวหน้าของผู้แจ้งงาน และสามารถเพิ่มผู้อนุมัติได้"}
            </p>
          </div>
          {!isBreakdown ? (
            <button
              type="button"
              onClick={addApprover}
              className="flex h-8 items-center gap-1 rounded-md bg-[#7f1d1d] px-3 text-xs font-semibold text-white shadow-sm hover:bg-[#991b1b]"
            >
              <Plus size={15} />
              เพิ่ม
            </button>
          ) : null}
        </div>

        <div className="space-y-2">
          {approvers.map((approver, index) => (
            <div key={approver.id} className="flex items-center gap-2">
              <label className="w-20 shrink-0 text-xs font-semibold text-slate-600">
                คนที่ {index + 1}
                {index === 0 ? <span className="text-red-600">*</span> : null}
              </label>
              <div className="flex h-8 min-w-0 flex-1">
                <input
                  value={approver.value}
                  onChange={(event) => updateApprover(approver.id, event.target.value)}
                  placeholder="รหัสพนักงาน / ชื่อ-นามสกุล"
                  className="min-w-0 flex-1 rounded-l-sm border border-r-0 border-slate-300 bg-white px-3 text-xs text-slate-700 outline-none focus:border-[#7f1d1d]"
                />
                <button
                  type="button"
                  onClick={() => openLookup(approver.id)}
                  className="flex w-8 items-center justify-center rounded-r-sm bg-[#7f1d1d] text-white"
                  title="ค้นหาผู้อนุมัติ"
                >
                  <User size={16} />
                </button>
              </div>
              <button
                type="button"
                onClick={() => removeApprover(approver.id)}
                disabled={approvers.length === 1}
                className="flex h-8 w-8 items-center justify-center rounded-sm bg-[#111827] text-white disabled:opacity-35"
                title="ลบผู้อนุมัติ"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      </section>
      ) : null}

      <input type="hidden" name="workType" value={selectedWorkType} />
      <input type="hidden" name="targetUnit" value={responsibleUnit} />
      <input type="hidden" name="targetPlant" value="" />
      <input type="hidden" name="approvers" value={isBreakdown ? "" : approverText} />
      <input type="hidden" name="approverCount" value={isBreakdown ? 0 : approvers.length} />

      {activeRowId !== null ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
          <div className="w-full max-w-3xl rounded-xl border border-slate-700 bg-[#f4f4f5] p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#7f1d1d]">ค้นหาผู้อนุมัติ</h2>
              <button
                type="button"
                onClick={closeLookup}
                className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-white"
              >
                <X size={18} />
              </button>
            </div>

            <EmployeeLookupTabs
              activeTab={activeTab}
              onChange={(tab) => {
                setActiveTab(tab);
                setQuery("");
                setEmployees([]);
                setError("");
              }}
              favoriteCount={favorites.length}
              recentCount={recents.length}
              isLoading={isLoadingPreferences}
            />

            {activeTab === "all" ? <div className="flex h-9">
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void searchEmployees(query, 1);
                  }
                }}
                placeholder="พิมพ์เลขพนักงาน, username, ชื่อ หรือ นามสกุล"
                className="min-w-0 flex-1 rounded-l-md border border-r-0 border-slate-300 px-3 text-sm text-slate-700 outline-none focus:border-[#7f1d1d]"
                autoFocus
              />
              <SpeechSearchButton
                onText={setQuery}
                title="พูดเพื่อค้นหาผู้อนุมัติ"
                className="rounded-r-md"
              />
            </div> : (
              <p className="text-xs text-slate-500">เลือกพนักงานจากรายการ หรือกดดาวเพื่อจัดการรายการโปรด</p>
            )}

            {error ? <p className="mt-2 text-xs text-red-600">{error}</p> : null}
            {isLoading && employees.length > 0 ? (
              <p className="mt-2 text-xs font-semibold text-[#7f1d1d]">กำลังอัปเดตข้อมูล...</p>
            ) : null}

            <div className="mt-4 max-h-80 overflow-auto rounded-md border border-slate-300 bg-white">
              <table className="w-full table-fixed border-collapse text-xs text-slate-700">
                <colgroup>
                  <col className="w-[95px]" />
                  <col />
                  <col className="w-[150px]" />
                  <col className="w-[100px]" />
                  <col className="w-[58px]" />
                  <col className="w-[82px]" />
                </colgroup>
                <thead className="sticky top-0 bg-[#181b22] text-center text-[11px] font-semibold text-white">
                  <tr>
                    <th className="border-b border-r border-slate-300 px-2 py-2">รหัส</th>
                    <th className="border-b border-r border-slate-300 px-2 py-2">ชื่อ-นามสกุล</th>
                    <th className="border-b border-r border-slate-300 px-2 py-2">แผนก</th>
                    <th className="border-b border-r border-slate-300 px-2 py-2">Cost Center</th>
                    <th className="border-b border-r border-slate-300 px-2 py-2" aria-label="รายการโปรด">ดาว</th>
                    <th className="border-b border-slate-300 px-2 py-2">เลือก</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleEmployees.length > 0 ? (
                    visibleEmployees.map((employee, index) => (
                      <tr
                        key={employee.rowKey ?? `${employee.id}-${employee.username ?? ""}-${index}`}
                        onClick={() => selectEmployee(employee)}
                        tabIndex={0}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            selectEmployee(employee);
                          }
                        }}
                        className="cursor-pointer border-t border-slate-200 hover:bg-red-50 focus:bg-red-50 focus:outline-none"
                      >
                        <td className="border-r border-slate-200 px-2 py-2">{employee.id}</td>
                        <td className="border-r border-slate-200 px-2 py-2">{employee.name}</td>
                        <td className="border-r border-slate-200 px-2 py-2">{employee.department ?? "-"}</td>
                        <td className="border-r border-slate-200 px-2 py-2">{employee.costCenter ?? "-"}</td>
                        <td className="border-r border-slate-200 px-2 py-1 text-center">
                          <EmployeeFavoriteButton
                            employee={employee}
                            isFavorite={isFavorite(employee)}
                            isSaving={savingFavoriteKey === getEmployeeLookupKey(employee)}
                            onToggle={(item) => {
                              void toggleFavorite(item).catch((favoriteError) =>
                                setError(favoriteError instanceof Error ? favoriteError.message : "บันทึกรายการโปรดไม่สำเร็จ"),
                              );
                            }}
                          />
                        </td>
                        <td className="px-2 py-1 text-center">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              selectEmployee(employee);
                            }}
                            className="h-7 w-14 rounded-sm bg-[#7f1d1d] text-[11px] font-semibold text-white hover:bg-[#991b1b]"
                          >
                            เลือก
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : isLoading ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-5 text-center text-xs text-slate-500">
                        กำลังค้นหา...
                      </td>
                    </tr>
                  ) : (
                    <tr>
                      <td colSpan={6} className="px-3 py-5 text-center text-xs text-slate-500">
                        {getEmployeeLookupEmptyMessage(activeTab)}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {activeTab === "all" ? <LookupPagination
              page={pagination.page}
              totalPages={pagination.totalPages}
              total={pagination.total}
              isLoading={isLoading}
              onGoPage={(targetPage) => searchEmployees(query, targetPage)}
            /> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function WorkTypeOption({
  index,
  label,
  checked,
  onChange,
  featured = false,
}: {
  index: number;
  label: string;
  checked: boolean;
  onChange: () => void;
  featured?: boolean;
}) {
  const Icon = WORK_TYPE_ICONS[index] ?? Ellipsis;

  return (
    <label
      className={`group flex min-h-12 cursor-pointer items-center gap-3 rounded-md border px-3 py-2 transition-colors duration-150 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#7f1d1d] has-[:focus-visible]:ring-offset-2 motion-reduce:transition-none ${
        featured ? "sm:col-span-2" : ""
      } ${
        checked
          ? "border-blue-600 bg-blue-50 text-blue-900"
          : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
      }`}
    >
      <input
        type="radio"
        name="workTypeChoice"
        checked={checked}
        onChange={onChange}
        className="sr-only"
      />
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${
          checked
            ? "bg-blue-600 text-white"
            : "bg-slate-100 text-slate-500 group-hover:bg-slate-200"
        }`}
      >
        <Icon size={17} strokeWidth={2} />
      </span>
      <span className="min-w-0 flex-1 text-[13px] font-semibold leading-5">{label}</span>
      <span
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
          checked
            ? "border-blue-600 bg-blue-600 text-white"
            : "border-slate-300 bg-white text-transparent"
        }`}
        aria-hidden="true"
      >
        <CircleCheck size={14} strokeWidth={2.5} />
      </span>
    </label>
  );
}

function getInitialWorkType(
  responsibleUnit: ResponsibleUnit,
  initialWorkType: string | undefined,
  maintenanceWorkTypes: string[],
) {
  if (responsibleUnit === "M") {
    return initialWorkType || maintenanceWorkTypes[0] || "";
  }

  if (responsibleUnit === "UT") {
    const selectedUtWorkType = UT_WORK_TYPES.find((type) => type.value === initialWorkType);

    return selectedUtWorkType
      ? selectedUtWorkType.value
      : initialWorkType?.includes("JRB") || initialWorkType?.includes("งานเร่งด่วน")
        ? UT_WORK_TYPES[1].value
        : UT_WORK_TYPES[0].value;
  }

  if (responsibleUnit === "ENG") {
    const selectedEngWorkType = ENG_WORK_TYPES.find((type) => type.value === initialWorkType);

    return selectedEngWorkType
      ? selectedEngWorkType.value
      : initialWorkType?.includes("JRB") || initialWorkType?.includes("งานเร่งด่วน")
        ? ENG_WORK_TYPES[1].value
        : initialWorkType?.includes("CAPEX")
          ? ENG_WORK_TYPES[3].value
          : ENG_WORK_TYPES[0].value;
  }

  return JRP_WORK_TYPE;
}

function isBreakdownWorkType(workType: string, targetUnit: ResponsibleUnit) {
  return workType.includes("Breakdown") ||
    workType.includes("(JRB)") ||
    ((targetUnit === "UT" || targetUnit === "ENG") && workType === "งานเร่งด่วน");
}

const WORK_TYPE_ICONS = [
  TriangleAlert,
  Siren,
  Wrench,
  Banknote,
  FolderKanban,
  ShieldCheck,
  Ellipsis,
] as const;

function formatEmployee(employee?: Employee | null) {
  if (!employee) return "";

  return `${employee.id} ${employee.name}`.trim();
}

function findBestEmployeeMatch(employees: Employee[], manager: Employee) {
  const managerKeys = [
    manager.rowKey,
    manager.id,
    manager.username,
    manager.email,
    manager.name,
  ]
    .flatMap((value) => getSearchKeys(value))
    .filter(Boolean);

  return (
    employees.find((employee) => {
      const employeeKeys = [
        employee.rowKey,
        employee.id,
        employee.username,
        employee.email,
        employee.name,
      ]
        .flatMap((value) => getSearchKeys(value))
        .filter(Boolean);

      return managerKeys.some((managerKey) => employeeKeys.includes(managerKey));
    }) ?? employees[0] ?? null
  );
}

function getSearchKeys(value?: string | null) {
  const normalized = normalizeSearchText(value);
  const titleless = normalizeSearchText(
    value?.replace(/\b(MR|MRS|MISS|MS|DR)\.?\b/gi, ""),
  );

  return [normalized, titleless].filter(Boolean);
}

function normalizeSearchText(value?: string | null) {
  return (value ?? "")
    .replace(/[.\-,]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

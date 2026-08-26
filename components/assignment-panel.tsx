"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Building2, CheckCircle2, Clock3, RotateCcw, Send, UserRound, X } from "lucide-react";
import { createPortal } from "react-dom";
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
import FormSpeechTextarea from "@/components/form-speech-textarea";
import SubmitConfirmButton from "@/components/submit-confirm-button";
import { PLANT_OPTIONS } from "@/lib/plant-codes";

type Employee = {
  rowKey?: string;
  id: string;
  username: string | null;
  name: string;
  department: string | null;
  costCenter: string | null;
  email: string | null;
  roleCode?: string | null;
  teamCode?: string | null;
  plantCode?: string | null;
};

type AssignmentUnit = {
  code: string;
  name: string;
  description: string;
};

type AssignmentTeam = {
  code: string;
  name: string;
};

type Pagination = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

type AssignmentPanelProps = {
  jrId: string;
  defaultTeamCode?: string;
  allowAllTeams?: boolean;
  allowedUnits?: readonly string[];
  initialAssignments?: Array<{
    id?: string | null;
    unit: string;
    teamCode?: string | null;
    empNo: string | null;
    empName: string | null;
    dept: string | null;
    costCenter: string | null;
    email: string | null;
    status: string | null;
    remark?: string | null;
  }>;
};

const assignmentUnits: AssignmentUnit[] = [
  { code: "M", name: "Maintenance", description: "ทีมดูแลแผน Maintenance และงานบำรุงรักษาเชิงป้องกัน" },
  { code: "UT", name: "Utility", description: "ทีมระบบ Utility, ไฟฟ้า, ลม, น้ำ และระบบสนับสนุน" },
  { code: "ENG", name: "Engineering", description: "ทีมวิศวกรรมและงานแก้ไขปรับปรุงเครื่องจักร" },
];

const assignmentTeams: AssignmentTeam[] = PLANT_OPTIONS.map((plant) => ({
  code: plant.teamCode,
  name: plant.label,
}));

export default function AssignmentPanel({
  jrId,
  defaultTeamCode = "",
  allowAllTeams = false,
  allowedUnits,
  initialAssignments = [],
}: AssignmentPanelProps) {
  const initialResponsible = Object.fromEntries(
    initialAssignments.map((assignment) => [
      assignment.unit,
      {
        id: assignment.empNo || "",
        username: null,
        name: assignment.empName || "",
        department: assignment.dept,
        costCenter: assignment.costCenter,
        email: assignment.email,
        plantCode: assignment.teamCode || null,
      },
    ]),
  );
  const [selectedUnits, setSelectedUnits] = useState<string[]>(
    initialAssignments.map((assignment) => assignment.unit),
  );
  const [responsibleByUnit, setResponsibleByUnit] =
    useState<Record<string, Employee | null>>(initialResponsible);
  const [teamByUnit, setTeamByUnit] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      initialAssignments.map((assignment) => [
        assignment.unit,
        assignment.teamCode || defaultTeamCode,
      ]),
    ),
  );
  const [activeUnit, setActiveUnit] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    pageSize: 10,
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
  const [recallTarget, setRecallTarget] = useState<{
    id: string;
    unit: string;
    empName: string;
    empNo: string;
  } | null>(null);
  const searchRequestId = useRef(0);
  const searchAbortController = useRef<AbortController | null>(null);
  const rejectedAssignments = initialAssignments.filter(
    (assignment) => assignment.status === "REJECTED",
  );
  const lockedAssignments = Object.fromEntries(
    initialAssignments
      .filter((assignment) => assignment.status !== "REJECTED")
      .map((assignment) => [assignment.unit, assignment.status || "ASSIGNED"]),
  );
  const hasAssignmentHistory = initialAssignments.length > 0;

  const toggleUnit = (unitCode: string) => {
    if (lockedAssignments[unitCode]) return;

    setSelectedUnits((current) => {
      if (hasAssignmentHistory && !current.includes(unitCode)) {
        return current;
      }

      if (current.includes(unitCode)) {
        const next = current.filter((code) => code !== unitCode);
        setResponsibleByUnit((currentResponsible) => {
          const nextResponsible = { ...currentResponsible };
          delete nextResponsible[unitCode];
          return nextResponsible;
        });
        setTeamByUnit((currentTeam) => {
          const nextTeam = { ...currentTeam };
          delete nextTeam[unitCode];
          return nextTeam;
        });
        return next;
      }

      if (defaultTeamCode) {
        setTeamByUnit((currentTeam) => ({
          ...currentTeam,
          [unitCode]: currentTeam[unitCode] || defaultTeamCode,
        }));
      }

      return [...current, unitCode];
    });
  };

  const searchEmployees = useCallback(async (searchValue: string, page = 1) => {
    if (!activeUnit) return;

    const searchText = activeTab === "all" ? searchValue.trim() : "";
    const requestId = searchRequestId.current + 1;
    searchRequestId.current = requestId;
    searchAbortController.current?.abort();
    const abortController = new AbortController();
    searchAbortController.current = abortController;
    const role = getTechnicianRole(activeUnit, teamByUnit[activeUnit], allowAllTeams);

    setIsLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        q: searchText,
        role,
        page: page.toString(),
        pageSize: activeTab === "all" ? "10" : "30",
        fast: "1",
      });
      if (activeTab !== "all") params.set("saved", activeTab);
      const response = await fetch(`api/technicians/search?${params.toString()}`, {
        signal: abortController.signal,
      });

      if (!response.ok) {
        throw new Error("search failed");
      }

      const data = (await response.json()) as {
        success?: boolean;
        employees: Employee[];
        pagination?: Pagination;
      };
      if (data.success === false) {
        throw new Error("search failed");
      }
      if (requestId !== searchRequestId.current) {
        return;
      }
      setEmployees(data.employees);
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
  }, [activeUnit, teamByUnit, allowAllTeams, activeTab]);

  useEffect(() => () => searchAbortController.current?.abort(), []);

  useEffect(() => {
    if (!activeUnit) return;

    const timer = window.setTimeout(() => {
      void searchEmployees(query, 1);
    }, 350);

    return () => window.clearTimeout(timer);
  }, [activeUnit, query, searchEmployees]);

  const openEmployeeLookup = (unitCode: string) => {
    if (!allowAllTeams && !teamByUnit[unitCode]) return;

    setActiveTab("all");
    setActiveUnit(unitCode);
    setQuery("");
    setEmployees([]);
    setPagination({
      page: 1,
      pageSize: 10,
      total: 0,
      totalPages: 1,
    });
    setError("");
  };

  const closeEmployeeLookup = () => {
    searchAbortController.current?.abort();
    searchRequestId.current += 1;
    setIsLoading(false);
    setActiveUnit(null);
    setQuery("");
    setEmployees([]);
    setPagination({
      page: 1,
      pageSize: 10,
      total: 0,
      totalPages: 1,
    });
    setError("");
  };

  const selectEmployee = (employee: Employee) => {
    if (!activeUnit) return;

    if (employee.teamCode) {
      setTeamByUnit((current) => ({
        ...current,
        [activeUnit]: employee.teamCode || current[activeUnit] || "",
      }));
    }

    setResponsibleByUnit((current) => ({
      ...current,
      [activeUnit]: employee,
    }));
    recordSelection(employee);
    closeEmployeeLookup();
  };

  const selectTeam = (unitCode: string, teamCode: string) => {
    setTeamByUnit((current) => ({
      ...current,
      [unitCode]: teamCode,
    }));
    setResponsibleByUnit((current) => ({
      ...current,
      [unitCode]: null,
    }));
  };

  return (
    <>
      <form
        action="api/jr-assignments"
        method="post"
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <input type="hidden" name="jrId" value={jrId} />
        <div className="mb-3 flex items-center gap-2">
          <Building2 size={20} className="text-[#7f1d1d]" />
          <div>
            <h2 className="text-sm font-bold text-[#111827]">เลือกหน่วยงานผู้รับผิดชอบ</h2>
            <p className="mt-0.5 text-xs leading-5 text-slate-600">
              เลือกหน่วยงานก่อน จากนั้นระบุทีมและพนักงานผู้รับผิดชอบในแต่ละหน่วยงาน
            </p>
          </div>
        </div>

      {rejectedAssignments.length > 0 ? (
        <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-950">
          <div className="flex items-start gap-2">
            <AlertTriangle size={18} className="mt-0.5 shrink-0 text-[#7f1d1d]" />
            <div className="min-w-0">
              <div className="font-extrabold text-[#7f1d1d]">
                ช่างไม่รับงาน ต้องมอบหมายใหม่
              </div>
              <div className="mt-1 space-y-1 text-xs font-semibold leading-5">
                {rejectedAssignments.map((assignment) => (
                  <div key={`${assignment.unit}-${assignment.empNo || assignment.empName || "rejected"}`}>
                    <span className="font-bold">{assignment.unit}</span>
                    {assignment.empName ? `: ${assignment.empName}` : ""}
                    <span className="text-red-800"> เหตุผล: {assignment.remark || "-"}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <div className="grid gap-2 lg:grid-cols-3">
        {assignmentUnits.filter((unit) => !allowedUnits || allowedUnits.includes(unit.code)).map((unit) => {
          const checked = selectedUnits.includes(unit.code);
          const lockedStatus = lockedAssignments[unit.code];
          const isLocked = Boolean(lockedStatus);
          const isDisabledByAssignmentHistory = hasAssignmentHistory && !checked;
          const rejectedAssignment = rejectedAssignments.find(
            (assignment) => assignment.unit === unit.code,
          );
          const isRejected = Boolean(rejectedAssignment);

          return (
            <label
              key={unit.code}
              className={`flex min-h-[74px] gap-2 rounded-lg border p-3 transition ${
                isLocked
                  ? "cursor-not-allowed border-slate-300 bg-slate-100 text-slate-500"
                  : isDisabledByAssignmentHistory
                  ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 opacity-80"
                  : isRejected
                  ? "border-red-300 bg-red-50 text-red-950"
                  : checked
                  ? "border-[#7f1d1d] bg-red-50/60"
                  : "border-slate-200 bg-slate-50 hover:border-[#7f1d1d] hover:bg-red-50/40"
              }`}
            >
              <input
                type="checkbox"
                name="assignmentUnit"
                value={unit.code}
                checked={checked}
                disabled={isLocked || isDisabledByAssignmentHistory}
                onChange={() => toggleUnit(unit.code)}
                className="mt-1 h-4 w-4 accent-[#7f1d1d] disabled:cursor-not-allowed"
              />
              <div>
                <div className="text-sm font-bold text-[#111827]">{unit.code}</div>
                <div className="text-xs font-semibold text-[#7f1d1d]">{unit.name}</div>
                <div className="mt-0.5 line-clamp-1 text-[11px] leading-4 text-slate-500">{unit.description}</div>
                {isRejected ? (
                  <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-extrabold text-[#7f1d1d]">
                    <AlertTriangle size={12} />
                    ช่างไม่รับงาน
                  </div>
                ) : null}
                {isLocked ? (
                  <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                    {lockedStatus === "ACCEPTED" ? (
                      <>
                        <CheckCircle2 size={12} />
                        ช่างตอบรับแล้ว
                      </>
                    ) : (
                      <>
                        <Clock3 size={12} />
                        รอช่างตอบรับ
                      </>
                    )}
                  </div>
                ) : null}
                {isDisabledByAssignmentHistory ? (
                  <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-500">
                    จ่ายงานแล้ว เพิ่มหน่วยงานไม่ได้
                  </div>
                ) : null}
              </div>
            </label>
          );
        })}
      </div>

      {selectedUnits.length > 0 ? (
        <div className="mt-3 border-t border-slate-200 pt-3">
          <div className="mb-2 text-sm font-bold text-slate-700">
            ผู้รับผิดชอบของแต่ละหน่วยงาน
          </div>
          <div className="space-y-2">
            {selectedUnits.map((unitCode) => {
              const employee = responsibleByUnit[unitCode];
              const initialAssignment = initialAssignments.find(
                (assignment) => assignment.unit === unitCode,
              );
              const lockedStatus = lockedAssignments[unitCode];
              const isLocked = Boolean(lockedStatus);
              const isRejected = initialAssignment?.status === "REJECTED";
              const canRecall = Boolean(
                initialAssignment?.id &&
                isRecallableAssignmentStatus(initialAssignment?.status),
              );

              return (
                <div
                  key={unitCode}
                  className="grid gap-2 rounded-md border border-slate-200 bg-slate-50 p-2.5 sm:grid-cols-[52px_1fr_220px] sm:items-center"
                >
                  <div className="text-sm font-bold text-[#7f1d1d]">{unitCode}</div>
                  <input type="hidden" name={`${unitCode}_teamCode`} value={teamByUnit[unitCode] ?? ""} />
                  <input type="hidden" name={`${unitCode}_empNo`} value={employee?.id ?? ""} />
                  <input type="hidden" name={`${unitCode}_empName`} value={employee?.name ?? ""} />
                  <input type="hidden" name={`${unitCode}_dept`} value={employee?.department ?? ""} />
                  <input type="hidden" name={`${unitCode}_costCenter`} value={employee?.costCenter ?? ""} />
                  <input type="hidden" name={`${unitCode}_email`} value={employee?.email ?? ""} />
                  <div className="grid min-w-0 gap-2 lg:grid-cols-[170px_1fr] lg:items-center">
                    {allowAllTeams ? (
                      <label className="block">
                        <span className="mb-1 block text-[11px] font-bold text-slate-500">
                           ทีม
                        </span>
                        <select
                          value={teamByUnit[unitCode] ?? ""}
                          onChange={(event) => selectTeam(unitCode, event.target.value)}
                          disabled={isLocked}
                          className="h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-xs font-bold text-[#111827] outline-none focus:border-[#7f1d1d] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                        >
                           <option value="">ทุกทีม</option>
                          {assignmentTeams.map((team) => (
                            <option key={team.code} value={team.code}>
                              {team.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : (
                      <div>
                        <span className="mb-1 block text-[11px] font-bold text-slate-500">
                           ทีม
                        </span>
                        <div className="flex h-9 items-center rounded-md border border-slate-200 bg-slate-100 px-2 text-xs font-bold text-slate-700">
                          {teamByUnit[unitCode] || "ไม่พบทีมจากสิทธิ์ผู้ใช้"}
                        </div>
                      </div>
                    )}
                    <div className="min-w-0">
                      {isRejected ? (
                        <div className="mb-1 rounded-md border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-bold text-[#7f1d1d]">
                           ช่างไม่รับงาน: {initialAssignment?.remark || "-"}
                        </div>
                      ) : null}
                      {employee ? (
                        <>
                          <div className="truncate text-sm font-semibold text-[#111827]">
                            {employee.name || employee.username || employee.id}
                          </div>
                          <div className="truncate text-xs text-slate-500">
                            {employee.plantCode ?? employee.teamCode ?? "-"} / {employee.department ?? "-"} / {employee.costCenter ?? "-"}
                          </div>
                        </>
                      ) : (
                         <div className="text-xs font-medium text-slate-600">ยังไม่ได้เลือกพนักงานผู้รับผิดชอบ</div>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col gap-2">
                    {canRecall ? (
                      <button
                        type="button"
                        onClick={() =>
                          setRecallTarget({
                            id: initialAssignment?.id || "",
                            unit: unitCode,
                            empName: initialAssignment?.empName || employee?.name || "-",
                            empNo: initialAssignment?.empNo || employee?.id || "-",
                          })
                        }
                        className="flex h-9 items-center justify-center gap-2 rounded-md border border-red-200 bg-red-600 px-3 text-xs font-extrabold text-white shadow-md hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2"
                      >
                        <RotateCcw size={15} />
                        ดึงงานกลับ
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => openEmployeeLookup(unitCode)}
                      disabled={isLocked || (!allowAllTeams && !teamByUnit[unitCode])}
                      className="flex h-8 items-center justify-center gap-2 rounded-md bg-[#111827] px-3 text-xs font-semibold text-white hover:bg-black disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
                    >
                      {isLocked ? <Clock3 size={15} /> : <UserRound size={15} />}
                      {isLocked ? (
                        lockedStatus === "ACCEPTED" ? "รับงานแล้ว" : "รอตอบรับ"
                      ) : teamByUnit[unitCode] || allowAllTeams ? null : "เลือกทีม"}
                      {teamByUnit[unitCode] || isLocked || allowAllTeams ? "ค้นหาช่าง" : ""}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      <SubmitConfirmButton
        title="ยืนยันการมอบหมายงาน"
        message="ต้องการมอบหมายงานให้หน่วยงานและพนักงานที่เลือกใช่หรือไม่?"
        confirmLabel="มอบหมายงาน"
        icon={<Send size={17} />}
        className="mt-4 ml-auto flex h-10 w-full items-center justify-center gap-2 rounded-md bg-[#7f1d1d] text-sm font-semibold text-white shadow-md hover:bg-[#991b1b] disabled:cursor-not-allowed disabled:bg-slate-300 sm:w-72"
        disabled={
          selectedUnits.filter((unitCode) => !lockedAssignments[unitCode]).length === 0 ||
          selectedUnits
            .filter((unitCode) => !lockedAssignments[unitCode])
            .some(
              (unitCode) =>
                (!allowAllTeams && !teamByUnit[unitCode]) || !responsibleByUnit[unitCode]?.id,
            )
        }
      >
        มอบหมายงานให้หน่วยงานที่เลือก
      </SubmitConfirmButton>

      </form>

      {activeUnit ? (
        <EmployeeLookupModal
          unitCode={activeUnit}
          query={query}
          setQuery={setQuery}
          employees={employees}
          pagination={pagination}
          isLoading={isLoading}
          error={error}
          activeTab={activeTab}
          favoriteCount={favorites.length}
          recentCount={recents.length}
          isLoadingPreferences={isLoadingPreferences}
          savingFavoriteKey={savingFavoriteKey}
          isFavorite={isFavorite}
          onToggleFavorite={(employee) => {
            void toggleFavorite(employee).catch((favoriteError) =>
              setError(favoriteError instanceof Error ? favoriteError.message : "บันทึกรายการโปรดไม่สำเร็จ"),
            );
          }}
          onTabChange={(tab) => {
            setActiveTab(tab);
            setQuery("");
            setEmployees([]);
            setError("");
          }}
          onSearch={() => searchEmployees(query, 1)}
          onGoPage={(targetPage) => searchEmployees(query, targetPage)}
          onClose={closeEmployeeLookup}
          onSelect={selectEmployee}
        />
      ) : null}
      <RecallAssignmentModal
        jrId={jrId}
        target={recallTarget}
        onClose={() => setRecallTarget(null)}
      />
    </>
  );
}

function RecallAssignmentModal({
  jrId,
  target,
  onClose,
}: {
  jrId: string;
  target: {
    id: string;
    unit: string;
    empName: string;
    empNo: string;
  } | null;
  onClose: () => void;
}) {
  if (!target || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[220] flex items-center justify-center bg-black/55 px-4">
      <form
        action="api/jr-assignments/recall"
        method="post"
        className="w-full max-w-lg rounded-xl border border-red-200 bg-white p-5 text-[#111827] shadow-2xl"
      >
        <input type="hidden" name="jrId" value={jrId} />
        <input type="hidden" name="assignmentId" value={target.id} />
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-700">
              <RotateCcw size={24} />
            </div>
            <div>
              <h2 className="text-base font-bold">ยืนยันดึงงานกลับจากช่างคนนี้หรือไม่?</h2>
              <p className="mt-1 text-sm leading-6 text-slate-600">
                {target.unit} · {target.empName} ({target.empNo}) จะถูกดึงกลับมารอมอบหมายใหม่
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="ปิด"
          >
            <X size={18} />
          </button>
        </div>

        <label className="mt-4 block">
          <span className="mb-1 block text-sm font-bold text-[#111827]">
            เหตุผลในการดึงงานกลับ <span className="text-red-600">*</span>
          </span>
          <FormSpeechTextarea
            name="reason"
            required
            minLength={3}
            maxLength={1000}
            rows={4}
            placeholder="เช่น มอบหมายผิดคน"
            className="w-full resize-y rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-[#111827] outline-none focus:border-red-600 focus:ring-2 focus:ring-red-100"
          />
        </label>

        <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            className="flex h-10 items-center justify-center gap-2 rounded-md bg-red-600 px-5 text-sm font-extrabold text-white shadow-md hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2"
          >
            <RotateCcw size={16} />
            ยืนยันดึงงานกลับ
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
}

function EmployeeLookupModal({
  unitCode,
  query,
  setQuery,
  employees,
  pagination,
  isLoading,
  error,
  activeTab,
  favoriteCount,
  recentCount,
  isLoadingPreferences,
  savingFavoriteKey,
  isFavorite,
  onToggleFavorite,
  onTabChange,
  onSearch,
  onGoPage,
  onClose,
  onSelect,
}: {
  unitCode: string;
  query: string;
  setQuery: (value: string) => void;
  employees: Employee[];
  pagination: Pagination;
  isLoading: boolean;
  error: string;
  activeTab: EmployeeLookupTab;
  favoriteCount: number;
  recentCount: number;
  isLoadingPreferences: boolean;
  savingFavoriteKey: string;
  isFavorite: (employee: Employee) => boolean;
  onToggleFavorite: (employee: Employee) => void;
  onTabChange: (tab: EmployeeLookupTab) => void;
  onSearch: () => void;
  onGoPage: (page: number) => void;
  onClose: () => void;
  onSelect: (employee: Employee) => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="assignment-employee-lookup-title"
        className="w-full max-w-3xl rounded-xl bg-[#f4f4f5] p-4 shadow-2xl sm:p-5"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 id="assignment-employee-lookup-title" className="text-sm font-semibold text-[#7f1d1d]">ค้นหาพนักงานรับผิดชอบ {unitCode}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างค้นหาพนักงาน"
            className="flex h-10 w-10 items-center justify-center rounded-md text-slate-600 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7f1d1d]"
          >
            <X size={18} />
          </button>
        </div>

        <EmployeeLookupTabs
          activeTab={activeTab}
          onChange={onTabChange}
          favoriteCount={favoriteCount}
          recentCount={recentCount}
          isLoading={isLoadingPreferences}
        />

        {activeTab === "all" ? <div className="flex h-9">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                onSearch();
              }
            }}
            placeholder="พิมพ์เลขพนักงาน, username, ชื่อ, นามสกุล หรือ Cost Center"
            className="min-w-0 flex-1 rounded-l-md border border-r-0 border-slate-300 px-3 text-sm text-slate-700 outline-none focus:border-[#7f1d1d]"
            autoFocus
          />
          <SpeechSearchButton
            onText={setQuery}
            title="พูดเพื่อค้นหาช่าง"
            className="rounded-r-md"
          />
        </div> : (
          <p className="text-xs text-slate-500">แสดงเฉพาะช่างที่อยู่ในทีมและมีสิทธิ์รับงานของหน่วยงานนี้</p>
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
              <col className="w-[72px]" />
              <col className="w-[150px]" />
              <col className="w-[100px]" />
              <col className="w-[58px]" />
              <col className="w-[82px]" />
            </colgroup>
            <thead className="sticky top-0 bg-[#181b22] text-center text-[11px] font-semibold text-white">
              <tr>
                <th className="border-b border-r border-slate-300 px-2 py-2">รหัส</th>
                <th className="border-b border-r border-slate-300 px-2 py-2">ชื่อ-นามสกุล</th>
                <th className="border-b border-r border-slate-300 px-2 py-2">Plant</th>
                <th className="border-b border-r border-slate-300 px-2 py-2">แผนก</th>
                <th className="border-b border-r border-slate-300 px-2 py-2">Cost Center</th>
                <th className="border-b border-r border-slate-300 px-2 py-2" aria-label="รายการโปรด">ดาว</th>
                <th className="border-b border-slate-300 px-2 py-2">เลือก</th>
              </tr>
            </thead>
            <tbody>
              {employees.length > 0 ? (
                employees.map((employee, index) => (
                  <tr
                    key={employee.rowKey ?? `${employee.id}-${employee.username ?? ""}-${index}`}
                    onClick={() => onSelect(employee)}
                    tabIndex={0}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onSelect(employee);
                      }
                    }}
                    className="cursor-pointer border-t border-slate-200 hover:bg-red-50 focus:bg-red-50 focus:outline-none"
                  >
                    <td className="border-r border-slate-200 px-2 py-2">{employee.id}</td>
                    <td className="border-r border-slate-200 px-2 py-2">{employee.name}</td>
                    <td className="border-r border-slate-200 px-2 py-2 text-center font-semibold text-slate-900">{employee.plantCode ?? employee.teamCode ?? "-"}</td>
                    <td className="border-r border-slate-200 px-2 py-2">{employee.department ?? "-"}</td>
                    <td className="border-r border-slate-200 px-2 py-2">{employee.costCenter ?? "-"}</td>
                    <td className="border-r border-slate-200 px-2 py-1 text-center">
                      <EmployeeFavoriteButton
                        employee={employee}
                        isFavorite={isFavorite(employee)}
                        isSaving={savingFavoriteKey === getEmployeeLookupKey(employee)}
                        onToggle={onToggleFavorite}
                      />
                    </td>
                    <td className="px-2 py-1 text-center">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          onSelect(employee);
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
                  <td colSpan={7} className="px-3 py-5 text-center text-xs text-slate-500">
                    กำลังค้นหา...
                  </td>
                </tr>
              ) : (
                <tr>
                  <td colSpan={7} className="px-3 py-5 text-center text-xs text-slate-500">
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
          onGoPage={onGoPage}
        /> : null}
      </div>
    </div>
  );
}

function getTechnicianRole(
  unitCode: string,
  teamCode: string | undefined,
  allowAllTeams: boolean,
) {
  const prefix = unitCode === "M" ? "MTN" : unitCode;

  if (!teamCode) {
    return allowAllTeams ? `${prefix}_ALL` : "";
  }

  return `${prefix}_${teamCode}`;
}

function isRecallableAssignmentStatus(status: string | null | undefined) {
  const normalized = status?.trim().toUpperCase();

  return normalized === "ASSIGNED" || normalized === "WAIT_ACCEPT";
}

"use client";

import { useState } from "react";
import { Building2, CheckCircle2, Clock3, Search, Send, UserRound, X } from "lucide-react";
import SubmitConfirmButton from "@/components/submit-confirm-button";

type Employee = {
  id: string;
  username: string | null;
  name: string;
  department: string | null;
  costCenter: string | null;
  email: string | null;
};

type AssignmentUnit = {
  code: string;
  name: string;
  description: string;
};

type AssignmentPanelProps = {
  jrId: string;
  initialAssignments?: Array<{
    unit: string;
    empNo: string | null;
    empName: string | null;
    dept: string | null;
    costCenter: string | null;
    email: string | null;
    status: string | null;
  }>;
};

const assignmentUnits: AssignmentUnit[] = [
  { code: "PM", name: "Preventive Maintenance", description: "ทีมดูแลแผน PM และงานบำรุงรักษาเชิงป้องกัน" },
  { code: "UT", name: "Utility", description: "ทีมระบบ Utility, ไฟฟ้า, ลม, น้ำ และระบบสนับสนุน" },
  { code: "ENG", name: "Engineering", description: "ทีมวิศวกรรมและงานแก้ไขปรับปรุงเครื่องจักร" },
];

export default function AssignmentPanel({
  jrId,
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
      },
    ]),
  );
  const [selectedUnits, setSelectedUnits] = useState<string[]>(
    initialAssignments.map((assignment) => assignment.unit),
  );
  const [responsibleByUnit, setResponsibleByUnit] =
    useState<Record<string, Employee | null>>(initialResponsible);
  const [activeUnit, setActiveUnit] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const lockedAssignments = Object.fromEntries(
    initialAssignments
      .filter((assignment) => assignment.status !== "REJECTED")
      .map((assignment) => [assignment.unit, assignment.status || "ASSIGNED"]),
  );

  const toggleUnit = (unitCode: string) => {
    if (lockedAssignments[unitCode]) return;

    setSelectedUnits((current) => {
      if (current.includes(unitCode)) {
        const next = current.filter((code) => code !== unitCode);
        setResponsibleByUnit((currentResponsible) => {
          const nextResponsible = { ...currentResponsible };
          delete nextResponsible[unitCode];
          return nextResponsible;
        });
        return next;
      }

      return [...current, unitCode];
    });
  };

  const searchEmployees = async (searchValue = query) => {
    const searchText = searchValue.trim();

    setIsLoading(true);
    setError("");

    try {
      const response = await fetch(`/api/employees/search?q=${encodeURIComponent(searchText)}`);

      if (!response.ok) {
        throw new Error("search failed");
      }

      const data = (await response.json()) as { employees: Employee[] };
      setEmployees(data.employees);
    } catch {
      setError("ค้นหาพนักงานไม่สำเร็จ");
    } finally {
      setIsLoading(false);
    }
  };

  const openEmployeeLookup = (unitCode: string) => {
    setActiveUnit(unitCode);
    setQuery("");
    setEmployees([]);
    setError("");
    void searchEmployees("");
  };

  const closeEmployeeLookup = () => {
    setActiveUnit(null);
    setQuery("");
    setEmployees([]);
    setError("");
  };

  const selectEmployee = (employee: Employee) => {
    if (!activeUnit) return;

    setResponsibleByUnit((current) => ({
      ...current,
      [activeUnit]: employee,
    }));
    closeEmployeeLookup();
  };

  return (
    <form
      action="/api/jr-assignments"
      method="post"
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
    >
      <input type="hidden" name="jrId" value={jrId} />
      <div className="mb-3 flex items-center gap-2">
        <Building2 size={20} className="text-[#7f1d1d]" />
        <h2 className="text-sm font-bold text-[#111827]">เลือกหน่วยงานผู้รับผิดชอบ</h2>
      </div>

      <div className="grid gap-2 lg:grid-cols-3">
        {assignmentUnits.map((unit) => {
          const checked = selectedUnits.includes(unit.code);
          const lockedStatus = lockedAssignments[unit.code];
          const isLocked = Boolean(lockedStatus);

          return (
            <label
              key={unit.code}
              className={`flex min-h-[74px] gap-2 rounded-lg border p-3 transition ${
                isLocked
                  ? "cursor-not-allowed border-slate-300 bg-slate-100 text-slate-500"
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
                disabled={isLocked}
                onChange={() => toggleUnit(unit.code)}
                className="mt-1 h-4 w-4 accent-[#7f1d1d] disabled:cursor-not-allowed"
              />
              <div>
                <div className="text-sm font-bold text-[#111827]">{unit.code}</div>
                <div className="text-xs font-semibold text-[#7f1d1d]">{unit.name}</div>
                <div className="mt-0.5 line-clamp-1 text-[11px] leading-4 text-slate-500">{unit.description}</div>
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
              </div>
            </label>
          );
        })}
      </div>

      {selectedUnits.length > 0 ? (
        <div className="mt-3 border-t border-slate-200 pt-3">
          <div className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-slate-500">
            Responsible person
          </div>
          <div className="space-y-2">
            {selectedUnits.map((unitCode) => {
              const employee = responsibleByUnit[unitCode];
              const lockedStatus = lockedAssignments[unitCode];
              const isLocked = Boolean(lockedStatus);

              return (
                <div
                  key={unitCode}
                  className="grid gap-2 rounded-md border border-slate-200 bg-slate-50 p-2.5 sm:grid-cols-[52px_1fr_140px] sm:items-center"
                >
                  <div className="text-sm font-bold text-[#7f1d1d]">{unitCode}</div>
                  <input type="hidden" name={`${unitCode}_empNo`} value={employee?.id ?? ""} />
                  <input type="hidden" name={`${unitCode}_empName`} value={employee?.name ?? ""} />
                  <input type="hidden" name={`${unitCode}_dept`} value={employee?.department ?? ""} />
                  <input type="hidden" name={`${unitCode}_costCenter`} value={employee?.costCenter ?? ""} />
                  <input type="hidden" name={`${unitCode}_email`} value={employee?.email ?? ""} />
                  <div className="min-w-0">
                    {employee ? (
                      <>
                        <div className="truncate text-sm font-semibold text-[#111827]">
                          {employee.id} {employee.name}
                        </div>
                        <div className="truncate text-xs text-slate-500">
                          {employee.department ?? "-"} / {employee.costCenter ?? "-"}
                        </div>
                      </>
                    ) : (
                      <div className="text-xs font-medium text-slate-500">ยังไม่ได้เลือกพนักงานรับผิดชอบ</div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => openEmployeeLookup(unitCode)}
                    disabled={isLocked}
                    className="flex h-8 items-center justify-center gap-2 rounded-md bg-[#111827] px-3 text-xs font-semibold text-white hover:bg-black disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
                  >
                    {isLocked ? <Clock3 size={15} /> : <UserRound size={15} />}
                    {isLocked ? (
                      lockedStatus === "ACCEPTED" ? "ช่างตอบรับแล้ว" : "รอช่างตอบรับ"
                    ) : null}
                    ค้นหาพนักงาน
                  </button>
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
            .some((unitCode) => !responsibleByUnit[unitCode]?.id)
        }
      >
        มอบหมายงานให้หน่วยงานที่เลือก
      </SubmitConfirmButton>

      {activeUnit ? (
        <EmployeeLookupModal
          unitCode={activeUnit}
          query={query}
          setQuery={setQuery}
          employees={employees}
          isLoading={isLoading}
          error={error}
          onSearch={() => searchEmployees()}
          onClose={closeEmployeeLookup}
          onSelect={selectEmployee}
        />
      ) : null}
    </form>
  );
}

function EmployeeLookupModal({
  unitCode,
  query,
  setQuery,
  employees,
  isLoading,
  error,
  onSearch,
  onClose,
  onSelect,
}: {
  unitCode: string;
  query: string;
  setQuery: (value: string) => void;
  employees: Employee[];
  isLoading: boolean;
  error: string;
  onSearch: () => void;
  onClose: () => void;
  onSelect: (employee: Employee) => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
      <div className="w-full max-w-3xl rounded-xl border border-slate-700 bg-[#f4f4f5] p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#7f1d1d]">ค้นหาพนักงานรับผิดชอบ {unitCode}</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-white"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex h-9">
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
          <button
            type="button"
            onClick={onSearch}
            className="flex w-24 items-center justify-center gap-2 rounded-r-md bg-[#7f1d1d] text-xs font-semibold text-white hover:bg-[#991b1b]"
          >
            <Search size={16} />
            ค้นหา
          </button>
        </div>

        {error ? <p className="mt-2 text-xs text-red-600">{error}</p> : null}

        <div className="mt-4 max-h-80 overflow-auto rounded-md border border-slate-300 bg-white">
          <table className="w-full table-fixed border-collapse text-xs text-slate-700">
            <colgroup>
              <col className="w-[95px]" />
              <col />
              <col className="w-[150px]" />
              <col className="w-[100px]" />
              <col className="w-[82px]" />
            </colgroup>
            <thead className="sticky top-0 bg-[#181b22] text-center text-[11px] font-semibold text-white">
              <tr>
                <th className="border-b border-r border-slate-300 px-2 py-2">รหัส</th>
                <th className="border-b border-r border-slate-300 px-2 py-2">ชื่อ-นามสกุล</th>
                <th className="border-b border-r border-slate-300 px-2 py-2">แผนก</th>
                <th className="border-b border-r border-slate-300 px-2 py-2">Cost Center</th>
                <th className="border-b border-slate-300 px-2 py-2">เลือก</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-3 py-5 text-center text-xs text-slate-500">
                    กำลังค้นหา...
                  </td>
                </tr>
              ) : employees.length > 0 ? (
                employees.map((employee) => (
                  <tr key={employee.id} className="border-t border-slate-200">
                    <td className="border-r border-slate-200 px-2 py-2">{employee.id}</td>
                    <td className="border-r border-slate-200 px-2 py-2">{employee.name}</td>
                    <td className="border-r border-slate-200 px-2 py-2">{employee.department ?? "-"}</td>
                    <td className="border-r border-slate-200 px-2 py-2">{employee.costCenter ?? "-"}</td>
                    <td className="px-2 py-1 text-center">
                      <button
                        type="button"
                        onClick={() => onSelect(employee)}
                        className="h-7 w-14 rounded-sm bg-[#7f1d1d] text-[11px] font-semibold text-white hover:bg-[#991b1b]"
                      >
                        เลือก
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="px-3 py-5 text-center text-xs text-slate-500">
                    พิมพ์คำค้นหาแล้วกดค้นหา
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

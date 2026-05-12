"use client";

import { Plus, Search, Trash2, User, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

type Employee = {
  id: string;
  username: string | null;
  name: string;
  department: string | null;
  costCenter: string | null;
  email: string | null;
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
  initialApprovers?: string[];
};

export default function WorkTypeApprovalRule({
  workTypes,
  initialApprover,
  initialWorkType,
  initialApprovers = [],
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
  const [selectedWorkType, setSelectedWorkType] = useState(initialWorkType || workTypes[0] || "");
  const [approvers, setApprovers] = useState<ApproverRow[]>(initialRows);
  const [activeRowId, setActiveRowId] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const isBreakdown = selectedWorkType.includes("Breakdown");

  const approverText = useMemo(
    () => approvers.map((approver) => approver.value.trim()).filter(Boolean).join(", "),
    [approvers]
  );

  const selectWorkType = (workType: string) => {
    setSelectedWorkType(workType);

    if (workType.includes("Breakdown")) {
      setApprovers((current) => [current[0] ?? initialRow]);
    }
  };

  useEffect(() => {
    const updateRequesterManager = (event: Event) => {
      const manager = (event as CustomEvent<{ manager?: Employee | null }>).detail?.manager;

      if (!manager) return;

      setApprovers((current) => {
        const firstRow = current[0] ?? initialRow;
        const updatedFirstRow = {
          ...firstRow,
          employee: manager,
          value: formatEmployee(manager),
        };

        return isBreakdown ? [updatedFirstRow] : [updatedFirstRow, ...current.slice(1)];
      });
    };

    window.addEventListener("jr-requester-selected", updateRequesterManager);

    return () => {
      window.removeEventListener("jr-requester-selected", updateRequesterManager);
    };
  }, [initialRow, isBreakdown]);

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
    setActiveRowId(id);
    setQuery("");
    setEmployees([]);
    setError("");
    void searchEmployees("");
  };

  const closeLookup = () => {
    setActiveRowId(null);
    setQuery("");
    setEmployees([]);
    setError("");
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

  const selectEmployee = (employee: Employee) => {
    if (activeRowId === null) return;

    setApprovers((current) =>
      current.map((approver) =>
        approver.id === activeRowId
          ? { ...approver, employee, value: formatEmployee(employee) }
          : approver
      )
    );
    closeLookup();
  };

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-[13px] font-medium leading-5 text-[#374151]">
          ประเภทงาน
        </label>
        <div className="mt-1 rounded-md border border-slate-300 bg-slate-50">
          <WorkTypeRow
            label={workTypes[0]}
            checked={selectedWorkType === workTypes[0]}
            onChange={() => selectWorkType(workTypes[0])}
          />
          <div className="grid grid-cols-[1fr_1fr] border-t border-slate-300">
            <WorkTypeRow
              label={workTypes[1]}
              checked={selectedWorkType === workTypes[1]}
              onChange={() => selectWorkType(workTypes[1])}
              borderless
            />
            <div className="relative flex min-h-9 items-center border-l border-slate-300 px-2 text-xs font-medium text-[#7f1d1d]">
              <span className="absolute -top-3 left-0 h-3 w-28 border-b border-slate-400" />
              *แนบไฟล์ใบแจ้งงานเร่งด่วน
            </div>
          </div>
          <div className="border-t border-slate-300 p-2">
            <div className="grid grid-cols-2 gap-x-3 gap-y-1">
              {workTypes.slice(2).map((type) => (
                <WorkTypeOption
                  key={type}
                  label={type}
                  checked={selectedWorkType === type}
                  onChange={() => selectWorkType(type)}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      <section className="rounded-md border border-slate-200 bg-slate-50 p-3">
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

      <input type="hidden" name="workType" value={selectedWorkType} />
      <input type="hidden" name="approvers" value={approverText} />
      <input type="hidden" name="approverCount" value={approvers.length} />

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

            <div className="flex h-9">
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    searchEmployees();
                  }
                }}
                placeholder="พิมพ์เลขพนักงาน, username, ชื่อ หรือ นามสกุล"
                className="min-w-0 flex-1 rounded-l-md border border-r-0 border-slate-300 px-3 text-sm text-slate-700 outline-none focus:border-[#7f1d1d]"
                autoFocus
              />
              <button
                type="button"
                onClick={() => searchEmployees()}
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
                            onClick={() => selectEmployee(employee)}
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
      ) : null}
    </div>
  );
}

function WorkTypeRow({
  label,
  checked,
  onChange,
  borderless = false,
}: {
  label: string;
  checked: boolean;
  onChange: () => void;
  borderless?: boolean;
}) {
  return (
    <div className={`flex h-9 items-center px-2 ${borderless ? "" : "border-b border-slate-300"}`}>
      <WorkTypeOption label={label} checked={checked} onChange={onChange} />
    </div>
  );
}

function WorkTypeOption({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label className="flex min-h-6 items-center gap-2 text-[13px] text-slate-700">
      <input
        type="radio"
        checked={checked}
        onChange={onChange}
        className="h-4 w-4 accent-[#7f1d1d]"
      />
      {label}
    </label>
  );
}

function formatEmployee(employee?: Employee | null) {
  if (!employee) return "";

  return `${employee.id} ${employee.name}`.trim();
}

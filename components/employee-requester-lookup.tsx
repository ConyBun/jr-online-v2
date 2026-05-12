"use client";

import { useState } from "react";
import { Search, X } from "lucide-react";

type Employee = {
  id: string;
  username: string | null;
  name: string;
  department: string | null;
  costCenter: string | null;
  email: string | null;
  manager?: Employee | null;
};

type EmployeeRequesterLookupProps = {
  initialEmployee: Employee;
};

export default function EmployeeRequesterLookup({
  initialEmployee,
}: EmployeeRequesterLookupProps) {
  const [selectedEmployee, setSelectedEmployee] = useState(initialEmployee);
  const [department, setDepartment] = useState(initialEmployee.department ?? "");
  const [costCenter, setCostCenter] = useState(initialEmployee.costCenter ?? "");
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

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
    setSelectedEmployee(employee);
    setDepartment(employee.department ?? "");
    setCostCenter(employee.costCenter ?? "");
    window.dispatchEvent(
      new CustomEvent("jr-requester-selected", {
        detail: {
          requester: employee,
          manager: employee.manager ?? null,
        },
      }),
    );
    setIsOpen(false);
    setQuery("");
    setEmployees([]);
    setError("");
  };

  const openLookup = () => {
    setIsOpen(true);
    setQuery("");
    void searchEmployees("");
  };

  return (
    <div className="col-span-2 grid grid-cols-2 gap-x-5 gap-y-3">
      <div className="col-span-2">
        <FieldLabel required>ชื่อผู้แจ้งงาน</FieldLabel>
        <div className="flex h-8">
          <input
            value={selectedEmployee.name}
            readOnly
            className="min-w-0 flex-1 rounded-l-sm border border-r-0 border-slate-300 bg-slate-100 px-3 text-center text-xs font-semibold text-slate-700 outline-none"
          />
          <button
            type="button"
            onClick={openLookup}
            className="flex w-8 items-center justify-center rounded-r-sm bg-[#7f1d1d] text-white"
            title="ค้นหาผู้แจ้งงาน"
          >
            <Search size={20} />
          </button>
        </div>
      </div>

      <EditableValue
        label="แผนก/หน่วยงาน"
        name="requesterDepartment"
        value={department}
        onChange={setDepartment}
        required
      />
      <EditableValue
        label="Cost Center"
        name="requesterCostCenter"
        value={costCenter}
        onChange={setCostCenter}
        required
      />

      <input type="hidden" name="requesterId" value={selectedEmployee.id} />
      <input type="hidden" name="requesterUsername" value={selectedEmployee.username ?? ""} />
      <input type="hidden" name="requesterName" value={selectedEmployee.name} />

      {isOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
          <div className="w-full max-w-3xl rounded-xl border border-slate-700 bg-[#f4f4f5] p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#7f1d1d]">ค้นหาผู้แจ้งงาน</h2>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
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

function EditableValue({
  label,
  name,
  value,
  onChange,
  required = false,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
}) {
  return (
    <div>
      <FieldLabel required={required}>{label}</FieldLabel>
      <input
        name={name}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required={required}
        className="h-8 w-full rounded-sm border border-slate-300 bg-white px-3 text-center text-xs font-semibold text-slate-700 outline-none focus:border-[#7f1d1d] focus:ring-1 focus:ring-[#7f1d1d]/20"
      />
    </div>
  );
}

function FieldLabel({
  children,
  required = false,
}: {
  children: React.ReactNode;
  required?: boolean;
}) {
  return (
    <label className="block text-[13px] font-medium leading-5 text-[#374151]">
      {children}
      {required ? <span className="text-red-600">*</span> : null}
    </label>
  );
}

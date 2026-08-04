"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import {
  EmployeeFavoriteButton,
  EmployeeLookupTabs,
  getEmployeeLookupEmptyMessage,
  getEmployeeLookupKey,
  type EmployeeLookupTab,
  useEmployeeLookupPreferences,
} from "@/components/employee-lookup-preferences";
import LookupPagination from "@/components/lookup-pagination";
import SpeechSearchButton from "@/components/speech-search-button";
import { withAppBasePath } from "@/lib/app-paths";

type Employee = {
  rowKey?: string;
  id: string;
  username: string | null;
  name: string;
  department: string | null;
  costCenter: string | null;
  email: string | null;
  manager?: Employee | null;
};

type Pagination = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

type EmployeeRequesterLookupProps = {
  initialEmployee: Employee;
  mobileStack?: boolean;
};

export default function EmployeeRequesterLookup({
  initialEmployee,
  mobileStack = false,
}: EmployeeRequesterLookupProps) {
  const [selectedEmployee, setSelectedEmployee] = useState(initialEmployee);
  const [department, setDepartment] = useState(initialEmployee.department ?? "");
  const [isOpen, setIsOpen] = useState(false);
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
      });
      if (activeTab !== "all") params.set("saved", activeTab);
      const response = await fetch(`${withAppBasePath("/api/employees/search")}?${params.toString()}`, {
        signal: abortController.signal,
      });

      if (response.status === 401) {
        throw new Error("unauthorized");
      }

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
        setError(
          error instanceof Error && error.message === "unauthorized"
            ? "Session หมดอายุ กรุณาเข้าสู่ระบบใหม่"
            : "ค้นหาพนักงานไม่สำเร็จ",
        );
      }
    } finally {
      if (requestId === searchRequestId.current) {
        setIsLoading(false);
      }
    }
  }, [activeTab]);

  useEffect(() => () => searchAbortController.current?.abort(), []);

  useEffect(() => {
    if (!isOpen) return;

    const timer = window.setTimeout(() => {
      void searchEmployees(query, 1);
    }, 350);

    return () => window.clearTimeout(timer);
  }, [isOpen, query, searchEmployees]);

  const selectEmployee = (employee: Employee) => {
    searchAbortController.current?.abort();
    setSelectedEmployee(employee);
    setDepartment(employee.department ?? "");
    recordSelection(employee);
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
    setActiveTab("all");
    setIsOpen(true);
    setQuery("");
  };

  const closeLookup = () => {
    searchAbortController.current?.abort();
    searchRequestId.current += 1;
    setIsOpen(false);
    setIsLoading(false);
  };

  return (
    <div
      className={[
        "col-span-2 grid gap-x-5 gap-y-3",
        mobileStack ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-2",
      ].join(" ")}
    >
      <div>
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
      <input type="hidden" name="requesterId" value={selectedEmployee.id} />
      <input type="hidden" name="requesterUsername" value={selectedEmployee.username ?? ""} />
      <input type="hidden" name="requesterName" value={selectedEmployee.name} />

      {isOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
          <div className="w-full max-w-4xl rounded-xl border border-slate-700 bg-[#f4f4f5] p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#7f1d1d]">ค้นหาผู้แจ้งงาน</h2>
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
                placeholder="พิมพ์เลขพนักงาน, username, ชื่อ หรือ นามสกุล"
                className="min-w-0 flex-1 rounded-l-md border border-r-0 border-slate-300 px-3 text-sm text-slate-700 outline-none focus:border-[#7f1d1d]"
                autoFocus
              />
              <SpeechSearchButton
                onText={setQuery}
                title="พูดเพื่อค้นหาผู้แจ้งงาน"
                className="rounded-r-md"
              />
            </div>
            ) : (
              <p className="text-xs text-slate-500">
                เลือกพนักงานจากรายการ หรือกดดาวเพื่อจัดการรายการโปรด
              </p>
            )}

            {error ? <p className="mt-2 text-xs text-red-600">{error}</p> : null}
            {isLoading && employees.length > 0 ? (
              <p className="mt-2 text-xs font-semibold text-[#7f1d1d]">กำลังอัปเดตข้อมูล...</p>
            ) : null}

            <div className="mt-4 max-h-80 overflow-auto rounded-md border border-slate-300 bg-white">
              <table className="w-full table-fixed border-collapse text-xs text-slate-700">
                <colgroup>
                  <col className="w-[120px]" />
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
                  {employees.length > 0 ? (
                    employees.map((employee, index) => (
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
                        <td className="border-r border-slate-200 px-2 py-2 ">{employee.name}</td>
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

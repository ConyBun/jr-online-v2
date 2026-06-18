"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Pencil, Search, ShieldCheck, X } from "lucide-react";
import SubmitConfirmButton from "@/components/submit-confirm-button";
import type { JrRole, JrRoleUserRow } from "@/lib/roles";

type Employee = {
  rowKey?: string;
  id: string;
  username: string | null;
  name: string;
  department: string | null;
  costCenter: string | null;
  email: string | null;
};

const emptyEmployee: Employee = {
  id: "",
  username: "",
  name: "",
  department: "",
  costCenter: "",
  email: "",
};

const roleOptions = [
  { value: "C_ADMIN", label: "C_ADMIN - Center Admin" },
  { value: "C_NE1", label: "C_NE1 - Center NE1" },
  { value: "C_HK1", label: "C_HK1 - Center HK1" },
  { value: "C_NK1", label: "C_NK1 - Center NK1" },
  { value: "C_NK2", label: "C_NK2 - Center NK2" },
  { value: "MTN_NE1", label: "MTN_NE1 - Maintenance NE1" },
  { value: "MTN_HK1", label: "MTN_HK1 - Maintenance HK1" },
  { value: "MTN_NK1", label: "MTN_NK1 - Maintenance NK1" },
  { value: "MTN_NK2", label: "MTN_NK2 - Maintenance NK2" },
  { value: "UT_NE1", label: "UT_NE1 - Utility NE1" },
  { value: "UT_HK1", label: "UT_HK1 - Utility HK1" },
  { value: "UT_NK1", label: "UT_NK1 - Utility NK1" },
  { value: "UT_NK2", label: "UT_NK2 - Utility NK2" },
  { value: "ENG_NE1", label: "ENG_NE1 - Engineering NE1" },
  { value: "ENG_HK1", label: "ENG_HK1 - Engineering HK1" },
  { value: "ENG_NK1", label: "ENG_NK1 - Engineering NK1" },
  { value: "ENG_NK2", label: "ENG_NK2 - Engineering NK2" },
  { value: "ADMIN", label: "ADMIN - Legacy admin" },
  { value: "DISPATCHER", label: "DISPATCHER - Legacy dispatcher" },
  { value: "TECHNICIAN", label: "TECHNICIAN - Legacy technician" },
];

export default function AdminRoleUserForm({
  initialRoleUser,
}: {
  initialRoleUser?: JrRoleUserRow | null;
}) {
  const isEditing = Boolean(initialRoleUser);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee>(() =>
    initialRoleUser
      ? {
          id: initialRoleUser.jr_role_emp_no,
          username: initialRoleUser.jr_role_username,
          name: initialRoleUser.jr_role_name || initialRoleUser.jr_role_username || "-",
          department: null,
          costCenter: null,
          email: initialRoleUser.jr_role_email,
        }
      : emptyEmployee,
  );
  const [role, setRole] = useState(initialRoleUser?.jr_role_role ?? "C_ADMIN");
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const searchRequestId = useRef(0);
  const searchAbortController = useRef<AbortController | null>(null);

  const searchEmployees = useCallback(async (searchValue: string) => {
    const searchText = searchValue.trim();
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
        pageSize: "10",
        fast: "1",
      });
      const response = await fetch(`/api/employees/search?${params.toString()}`, {
        signal: abortController.signal,
      });

      if (!response.ok) {
        throw new Error("search failed");
      }

      const data = (await response.json()) as { employees: Employee[] };
      if (requestId !== searchRequestId.current) {
        return;
      }
      setEmployees(data.employees);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      if (requestId === searchRequestId.current) {
        setError("Search employee failed");
      }
    } finally {
      if (requestId === searchRequestId.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => () => searchAbortController.current?.abort(), []);

  useEffect(() => {
    if (!isOpen) return;

    const timer = window.setTimeout(() => {
      void searchEmployees(query);
    }, 350);

    return () => window.clearTimeout(timer);
  }, [isOpen, query, searchEmployees]);

  const openLookup = () => {
    setIsOpen(true);
    setQuery("");
  };

  const selectEmployee = (employee: Employee) => {
    searchAbortController.current?.abort();
    setSelectedEmployee(employee);
    setIsOpen(false);
    setQuery("");
    setEmployees([]);
    setError("");
  };

  const closeLookup = () => {
    searchAbortController.current?.abort();
    searchRequestId.current += 1;
    setIsLoading(false);
    setIsOpen(false);
  };

  return (
    <>
      <form action="/api/admin/role-users" method="post" className="space-y-4">
        <input type="hidden" name="action" value={isEditing ? "edit" : "save"} />
        {initialRoleUser ? (
          <input type="hidden" name="roleId" value={initialRoleUser.jr_role_id} />
        ) : null}
        <input type="hidden" name="empNo" value={selectedEmployee.id} />
        <input type="hidden" name="username" value={selectedEmployee.username ?? ""} />
        <input type="hidden" name="name" value={selectedEmployee.name} />
        <input type="hidden" name="email" value={selectedEmployee.email ?? ""} />

        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-slate-600">
            Employee<span className="text-[#7f1d1d]">*</span>
          </span>
          <div className="flex h-11">
            <input
              value={
                selectedEmployee.id
                  ? `${selectedEmployee.id} / ${selectedEmployee.name}`
                  : "Select employee from SQL"
              }
              readOnly
              className={`min-w-0 flex-1 border border-slate-300 bg-slate-100 px-3 text-sm font-semibold text-[#111827] outline-none ${
                isEditing ? "rounded-md" : "rounded-l-md border-r-0"
              }`}
            />
            {!isEditing ? (
              <button
                type="button"
                onClick={openLookup}
                className="flex w-12 items-center justify-center rounded-r-md bg-[#7f1d1d] text-white hover:bg-[#991b1b]"
                title="Search employee"
              >
                <Search size={20} />
              </button>
            ) : null}
          </div>
        </label>

        <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
          <ReadOnlyLine label="Employee No." value={selectedEmployee.id} />
          <ReadOnlyLine label="Username" value={selectedEmployee.username} />
          <ReadOnlyLine label="Name" value={selectedEmployee.name} />
          <ReadOnlyLine label="Department" value={selectedEmployee.department} />
          <ReadOnlyLine label="Cost Center" value={selectedEmployee.costCenter} />
          <ReadOnlyLine label="Email" value={selectedEmployee.email} />
        </div>

        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-slate-600">Role</span>
          <select
            name="role"
            value={role}
            onChange={(event) => setRole(event.target.value as JrRole)}
            className="h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-[#111827] outline-none focus:border-[#7f1d1d]"
          >
            {roleOptions.map((role) => (
              <option key={role.value} value={role.value}>
                {role.label}
              </option>
            ))}
          </select>
        </label>

        {isEditing && initialRoleUser ? (
          <div className="flex gap-3">
            <Link
              href="/admin/users"
              className="flex h-11 flex-1 items-center justify-center rounded-md border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 hover:bg-slate-50"
            >
              Cancel edit
            </Link>
            <SubmitConfirmButton
              title="Confirm role change"
              message={`Change ${selectedEmployee.id} from ${initialRoleUser.jr_role_role} to ${role}? Access will change immediately.`}
              confirmLabel="Save role change"
              cancelLabel="Keep editing"
              disabled={!selectedEmployee.id || role === initialRoleUser.jr_role_role}
              className="flex h-11 flex-1 items-center justify-center gap-2 rounded-md bg-[#7f1d1d] px-4 text-sm font-bold text-white hover:bg-[#991b1b] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
              icon={<Pencil size={16} />}
            >
              Save role change
            </SubmitConfirmButton>
          </div>
        ) : (
          <button
            disabled={!selectedEmployee.id}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-md bg-[#7f1d1d] px-5 text-sm font-bold text-white shadow-md hover:bg-[#991b1b] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
          >
            <ShieldCheck size={16} />
            Save Role
          </button>
        )}
      </form>

      {isOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
          <div className="w-full max-w-4xl rounded-xl border border-slate-700 bg-[#f4f4f5] p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#7f1d1d]">
                Search Employee From SQL
              </h2>
              <button
                type="button"
                onClick={closeLookup}
                className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex h-10">
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void searchEmployees(query);
                  }
                }}
                placeholder="Employee no, username, name, lastname, or cost center"
                className="min-w-0 flex-1 rounded-l-md border border-r-0 border-slate-300 px-3 text-sm text-slate-700 outline-none focus:border-[#7f1d1d]"
                autoFocus
              />
              <button
                type="button"
                onClick={() => searchEmployees(query)}
                className="flex w-28 items-center justify-center gap-2 rounded-r-md bg-[#7f1d1d] text-xs font-semibold text-white hover:bg-[#991b1b]"
              >
                <Search size={16} />
                Search
              </button>
            </div>

            {error ? <p className="mt-2 text-xs text-red-600">{error}</p> : null}
            {isLoading && employees.length > 0 ? (
              <p className="mt-2 text-xs font-semibold text-[#7f1d1d]">Updating results...</p>
            ) : null}

            <div className="mt-4 max-h-96 overflow-auto rounded-md border border-slate-300 bg-white">
              <table className="w-full table-fixed border-collapse text-xs text-slate-700">
                <colgroup>
                  <col className="w-[110px]" />
                  <col className="w-[120px]" />
                  <col />
                  <col className="w-[160px]" />
                  <col className="w-[110px]" />
                  <col className="w-[84px]" />
                </colgroup>
                <thead className="sticky top-0 bg-[#181b22] text-center text-[11px] font-semibold text-white">
                  <tr>
                    <th className="border-b border-r border-slate-300 px-2 py-2">Emp No.</th>
                    <th className="border-b border-r border-slate-300 px-2 py-2">Username</th>
                    <th className="border-b border-r border-slate-300 px-2 py-2">Name</th>
                    <th className="border-b border-r border-slate-300 px-2 py-2">Department</th>
                    <th className="border-b border-r border-slate-300 px-2 py-2">Cost Center</th>
                    <th className="border-b border-slate-300 px-2 py-2">Select</th>
                  </tr>
                </thead>
                <tbody>
                  {employees.length > 0 ? (
                    employees.map((employee, index) => (
                      <tr
                        key={employee.rowKey ?? `${employee.id}-${employee.username ?? ""}-${index}`}
                        onClick={() => selectEmployee(employee)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            selectEmployee(employee);
                          }
                        }}
                        tabIndex={0}
                        className="cursor-pointer border-t border-slate-200 transition hover:bg-red-50 focus:bg-red-50 focus:outline-none"
                      >
                        <td className="border-r border-slate-200 px-2 py-2">{employee.id}</td>
                        <td className="border-r border-slate-200 px-2 py-2">
                          {employee.username ?? "-"}
                        </td>
                        <td className="border-r border-slate-200 px-2 py-2">{employee.name}</td>
                        <td className="border-r border-slate-200 px-2 py-2">
                          {employee.department ?? "-"}
                        </td>
                        <td className="border-r border-slate-200 px-2 py-2">
                          {employee.costCenter ?? "-"}
                        </td>
                        <td className="px-2 py-1 text-center">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              selectEmployee(employee);
                            }}
                            className="h-7 w-16 rounded-sm bg-[#7f1d1d] text-[11px] font-semibold text-white hover:bg-[#991b1b]"
                          >
                            Select
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : isLoading ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-5 text-center text-xs text-slate-500">
                        Searching...
                      </td>
                    </tr>
                  ) : (
                    <tr>
                      <td colSpan={6} className="px-3 py-5 text-center text-xs text-slate-500">
                        Type a keyword and press Search.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function ReadOnlyLine({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="grid grid-cols-[110px_1fr] gap-3">
      <span className="font-semibold text-slate-500">{label}</span>
      <span className="font-bold text-[#111827]">{value || "-"}</span>
    </div>
  );
}

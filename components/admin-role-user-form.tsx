"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Pencil, Search, ShieldCheck, UserRound, X } from "lucide-react";
import {
  EmployeeFavoriteButton,
  EmployeeLookupTabs,
  getEmployeeLookupEmptyMessage,
  getEmployeeLookupKey,
  type EmployeeLookupTab,
  useEmployeeLookupPreferences,
} from "@/components/employee-lookup-preferences";
import SpeechSearchButton from "@/components/speech-search-button";
import SubmitConfirmButton from "@/components/submit-confirm-button";
import { PLANT_OPTIONS } from "@/lib/plant-codes";
import type { JrRole, JrRoleUserRow } from "@/lib/roles";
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

const emptyEmployee: Employee = {
  id: "",
  username: "",
  name: "",
  department: "",
  costCenter: "",
  email: "",
};

type RoleOptionGroup = {
  label: string;
  description: string;
  options: ReadonlyArray<{ value: JrRole; label: string }>;
};

const roleOptionGroups: readonly RoleOptionGroup[] = [
  {
    label: "CENTER · ทีมจ่ายงาน",
    description: "ทีมรับเรื่องและมอบหมายงาน แยกตามโรงงาน",
    options: [
      { value: "C_ADMIN", label: "C_ADMIN · Center Admin (ทุกทีม)" },
      { value: "C_MTN_ADMIN", label: "C_MTN_ADMIN · Center Maintenance (ทุกโรงงาน)" },
      { value: "C_UT_ADMIN", label: "C_UT_ADMIN · Center Utility (ทุกโรงงาน)" },
      { value: "C_ENG_ADMIN", label: "C_ENG_ADMIN · Center Engineering (ทุกโรงงาน)" },
      ...PLANT_OPTIONS.map((plant) => ({
        value: `C_${plant.teamCode}`,
        label: `C_${plant.teamCode} · Center Maintenance ${plant.label}`,
      })),
      ...(["UT", "ENG"] as const).flatMap((unit) =>
        PLANT_OPTIONS.map((plant) => ({
          value: `C_${unit}_${plant.teamCode}`,
          label: `C_${unit}_${plant.teamCode} · Center ${unit === "UT" ? "Utility" : "Engineering"} ${plant.label}`,
        })),
      ),
    ],
  },
  {
    label: "TECHNICIAN · ทีมช่าง",
    description: "ทีมช่าง Maintenance, Utility และ Engineering แยกตามโรงงาน",
    options: [
      ...["MTN", "UT", "ENG"].flatMap((rolePrefix) =>
        PLANT_OPTIONS.map((plant) => ({
          value: `${rolePrefix}_${plant.teamCode}`,
          label: `${rolePrefix}_${plant.teamCode} · ${formatRolePrefixLabel(rolePrefix)} · ${plant.label}`,
        })),
      ),
    ],
  },
  {
    label: "DASHBOARD · ดูรายงาน",
    description: "ดู Dashboard ได้เท่านั้น ไม่สามารถจัดการงานหรือผู้ใช้งาน",
    options: [
      { value: "DASHBOARD_VIEWER", label: "DASHBOARD_VIEWER · Dashboard view only" },
    ],
  },
  {
    label: "LEGACY / GLOBAL · สิทธิ์เดิม",
    description: "Role เดิมแบบรวมตามประเภทงาน ควรใช้เฉพาะผู้ใช้เดิมที่ยังจำเป็น",
    options: [
      { value: "ADMIN", label: "ADMIN · Legacy Admin" },
      { value: "DISPATCHER", label: "DISPATCHER · Legacy Dispatcher" },
      { value: "TECHNICIAN", label: "TECHNICIAN · Legacy Technician" },
    ],
  },
];

function formatRolePrefixLabel(rolePrefix: string) {
  switch (rolePrefix) {
    case "MTN":
      return "Maintenance";
    case "UT":
      return "Utility";
    case "ENG":
      return "Engineering";
    default:
      return rolePrefix;
  }
}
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
  const selectedRoleGroup = roleOptionGroups.find((group) =>
    group.options.some((option) => option.value === role),
  );

  const searchEmployees = useCallback(async (searchValue: string) => {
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
        pageSize: activeTab === "all" ? "10" : "30",
        fast: "1",
      });
      if (activeTab !== "all") params.set("saved", activeTab);
      const response = await fetch(`${withAppBasePath("/api/employees/search")}?${params.toString()}`, {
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
  }, [activeTab]);

  useEffect(() => () => searchAbortController.current?.abort(), []);

  useEffect(() => {
    if (!isOpen || activeTab !== "all") return;

    const timer = window.setTimeout(() => {
      void searchEmployees(query);
    }, 350);

    return () => window.clearTimeout(timer);
  }, [activeTab, isOpen, query, searchEmployees]);

  const openLookup = () => {
    setActiveTab("all");
    setIsOpen(true);
    setQuery("");
  };

  const selectEmployee = (employee: Employee) => {
    searchAbortController.current?.abort();
    setSelectedEmployee(employee);
    recordSelection(employee);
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

  const visibleEmployees: Employee[] =
    activeTab === "favorite"
      ? favorites
      : activeTab === "recent"
        ? recents
        : employees;

  return (
    <>
      <form action={withAppBasePath("/api/admin/role-users")} method="post" className="space-y-4">
        <input type="hidden" name="action" value={isEditing ? "edit" : "save"} />
        {initialRoleUser ? (
          <input type="hidden" name="roleId" value={initialRoleUser.jr_role_id} />
        ) : null}
        <input type="hidden" name="empNo" value={selectedEmployee.id} />
        <input type="hidden" name="username" value={selectedEmployee.username ?? ""} />
        <input type="hidden" name="name" value={selectedEmployee.name} />
        <input type="hidden" name="email" value={selectedEmployee.email ?? ""} />

        {isEditing && initialRoleUser ? (
          <>
            <section className="rounded-xl bg-[#181b22] p-4 text-white">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#7f1d1d] text-white">
                  <UserRound size={21} aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-400">กำลังแก้ไขสิทธิ์ของ</p>
                  <h3 className="mt-0.5 truncate text-base font-bold">
                    {selectedEmployee.name}
                  </h3>
                  <dl className="mt-2 grid grid-cols-[82px_1fr] gap-x-2 gap-y-1 text-xs">
                    <dt className="text-slate-400">รหัสพนักงาน</dt>
                    <dd className="truncate font-semibold text-slate-200">
                      {selectedEmployee.id}
                    </dd>
                    <dt className="text-slate-400">Username</dt>
                    <dd className="truncate font-semibold text-slate-200">
                      {selectedEmployee.username || "-"}
                    </dd>
                  </dl>
                  {selectedEmployee.email ? (
                    <p className="mt-2 truncate text-xs text-slate-400">{selectedEmployee.email}</p>
                  ) : null}
                </div>
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="mb-3">
                <h3 className="text-sm font-bold text-[#111827]">เปลี่ยน Role</h3>
                <p className="mt-0.5 text-xs leading-5 text-slate-500">
                  ตรวจสอบ Role ปัจจุบัน แล้วเลือก Role ใหม่ก่อนบันทึก
                </p>
              </div>

              <div className="grid items-end gap-3 sm:grid-cols-[1fr_32px_1.6fr]">
                <div>
                  <span className="mb-1.5 block text-xs font-semibold text-slate-500">
                    Current Role
                  </span>
                  <div className="flex h-11 items-center rounded-md bg-slate-200 px-3 text-sm font-bold text-slate-700">
                    {initialRoleUser.jr_role_role}
                  </div>
                </div>

                <div className="hidden h-11 items-center justify-center text-[#7f1d1d] sm:flex">
                  <ArrowRight size={20} aria-hidden="true" />
                </div>

                <RoleSelectField
                  value={role}
                  onChange={setRole}
                  label="New Role"
                  showDescription={false}
                />
              </div>

              <p className="mt-2 text-xs font-medium leading-5 text-slate-500">
                {selectedRoleGroup?.description}
              </p>

              {role === initialRoleUser.jr_role_role ? (
                <p className="mt-3 text-xs font-medium text-slate-500">
                  เลือก Role ใหม่เพื่อเปิดปุ่มบันทึก
                </p>
              ) : (
                <div className="mt-3 flex items-center gap-2 rounded-md bg-red-50 px-3 py-2 text-xs font-bold text-[#7f1d1d]">
                  <span>{initialRoleUser.jr_role_role}</span>
                  <ArrowRight size={14} aria-hidden="true" />
                  <span>{role}</span>
                </div>
              )}
            </section>
          </>
        ) : (
          <>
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
                  className="min-w-0 flex-1 rounded-l-md border border-r-0 border-slate-300 bg-slate-100 px-3 text-sm font-semibold text-[#111827] outline-none"
                />
                <button
                  type="button"
                  onClick={openLookup}
                  className="flex w-12 items-center justify-center rounded-r-md bg-[#7f1d1d] text-white hover:bg-[#991b1b]"
                  title="Search employee"
                >
                  <Search size={20} />
                </button>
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

            <RoleSelectField value={role} onChange={setRole} label="Role" />
          </>
        )}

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

            {activeTab === "all" ? <div className="flex h-10">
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
              <SpeechSearchButton
                onText={setQuery}
                title="พูดเพื่อค้นหาพนักงาน"
                className="h-10 rounded-r-md"
              />
            </div> : (
              <p className="text-xs text-slate-500">Select an employee from the list, or use the star to manage favorites.</p>
            )}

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
                  <col className="w-[58px]" />
                  <col className="w-[84px]" />
                </colgroup>
                <thead className="sticky top-0 bg-[#181b22] text-center text-[11px] font-semibold text-white">
                  <tr>
                    <th className="border-b border-r border-slate-300 px-2 py-2">Emp No.</th>
                    <th className="border-b border-r border-slate-300 px-2 py-2">Username</th>
                    <th className="border-b border-r border-slate-300 px-2 py-2">Name</th>
                    <th className="border-b border-r border-slate-300 px-2 py-2">Department</th>
                    <th className="border-b border-r border-slate-300 px-2 py-2">Cost Center</th>
                    <th className="border-b border-r border-slate-300 px-2 py-2" aria-label="Favorite">Star</th>
                    <th className="border-b border-slate-300 px-2 py-2">Select</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleEmployees.length > 0 ? (
                    visibleEmployees.map((employee, index) => (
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
                        <td className="border-r border-slate-200 px-2 py-1 text-center">
                          <EmployeeFavoriteButton
                            employee={employee}
                            isFavorite={isFavorite(employee)}
                            isSaving={savingFavoriteKey === getEmployeeLookupKey(employee)}
                            onToggle={(item) => {
                              void toggleFavorite(item).catch((favoriteError) =>
                                setError(favoriteError instanceof Error ? favoriteError.message : "Save favorite failed"),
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
                            className="h-7 w-16 rounded-sm bg-[#7f1d1d] text-[11px] font-semibold text-white hover:bg-[#991b1b]"
                          >
                            Select
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : isLoading ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-5 text-center text-xs text-slate-500">
                        Searching...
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

function RoleSelectField({
  value,
  onChange,
  label,
  showDescription = true,
}: {
  value: JrRole;
  onChange: (role: JrRole) => void;
  label: string;
  showDescription?: boolean;
}) {
  const selectedGroup = roleOptionGroups.find((group) =>
    group.options.some((option) => option.value === value),
  );

  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-xs font-semibold text-slate-500">{label}</span>
      <select
        name="role"
        value={value}
        onChange={(event) => onChange(event.target.value as JrRole)}
        className="h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-[#111827] outline-none focus:border-[#7f1d1d]"
      >
        {roleOptionGroups.map((group) => (
          <optgroup key={group.label} label={group.label}>
            {group.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      {showDescription ? (
        <span className="mt-1.5 block text-xs font-medium leading-5 text-slate-500">
          {selectedGroup?.description}
        </span>
      ) : null}
    </label>
  );
}

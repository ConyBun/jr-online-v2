"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { CheckCircle2, Plus, Trash2, Users, X } from "lucide-react";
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
import SubmitConfirmButton from "@/components/submit-confirm-button";

type Employee = {
  rowKey?: string;
  id: string;
  username: string | null;
  name: string;
  department: string | null;
  costCenter: string | null;
  email: string | null;
};

type TeamMember = Employee & {
  teamId?: string;
};

type Pagination = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

type TechnicianTeamPanelProps = {
  assignmentId: string;
  initialMembers: TeamMember[];
  technicianRoleCode?: string;
  readOnly?: boolean;
  acceptOnSubmit?: boolean;
  footerActions?: ReactNode;
};

export default function TechnicianTeamPanel({
  assignmentId,
  initialMembers,
  technicianRoleCode = "",
  readOnly = false,
  acceptOnSubmit = false,
  footerActions,
}: TechnicianTeamPanelProps) {
  const [members, setMembers] = useState<TeamMember[]>(initialMembers);
  const [isOpen, setIsOpen] = useState(false);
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
  const [lastAddedName, setLastAddedName] = useState("");
  const searchRequestId = useRef(0);
  const searchAbortController = useRef<AbortController | null>(null);
  const membersJson = useMemo(() => JSON.stringify(members), [members]);
  const submitTitle = acceptOnSubmit ? "ยืนยันการรับงาน" : "ยืนยันการบันทึกทีม";
  const submitMessage = acceptOnSubmit
    ? members.length > 0
      ? "รับงานนี้และบันทึกทีมร่วมงานที่เลือกไว้ใช่หรือไม่?"
      : "รับงานนี้โดยไม่มีทีมร่วมงานเพิ่มเติมใช่หรือไม่?"
    : members.length > 0
      ? "บันทึกทีมร่วมงานที่เลือกไว้ใช่หรือไม่?"
      : "ยืนยันว่าไม่มีทีมร่วมงานเพิ่มเติมใช่หรือไม่?";
  const submitConfirmLabel = acceptOnSubmit ? "รับงาน" : "บันทึกทีม";


  const openLookup = () => {
    setActiveTab("all");
    setIsOpen(true);
    setQuery("");
    setPagination({
      page: 1,
      pageSize: 10,
      total: 0,
      totalPages: 1,
    });
    setError("");
  };

  const closeLookup = () => {
    searchAbortController.current?.abort();
    searchRequestId.current += 1;
    setIsLoading(false);
    setIsOpen(false);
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
        role: technicianRoleCode,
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
      setPagination(
        data.pagination ?? {
          page,
          pageSize: 10,
          total: data.employees.length,
          totalPages: 1,
        },
      );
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
  }, [technicianRoleCode, activeTab]);

  useEffect(() => {
    if (!isOpen) return;

    const timer = window.setTimeout(() => {
      void searchEmployees(query, 1);
    }, 350);

    return () => window.clearTimeout(timer);
  }, [isOpen, query, searchEmployees]);

  useEffect(() => () => searchAbortController.current?.abort(), []);

  const addMember = (employee: Employee) => {
    recordSelection(employee);
    setMembers((current) => {
      if (current.some((member) => member.id === employee.id)) {
        setLastAddedName(`${employee.name || employee.id} อยู่ในทีมแล้ว`);
        return current;
      }

      setLastAddedName(`เพิ่ม ${employee.name || employee.id} เข้าทีมแล้ว`);
      return [...current, employee];
    });
  };

  const removeMember = (employeeId: string) => {
    setMembers((current) =>
      current.filter((member) => member.id !== employeeId),
    );
    setLastAddedName("");
  };

  return (
    <section className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Users size={18} className="text-[#7f1d1d]" />
          <div>
            <h3 className="text-sm font-bold text-[#111827]">ทีมช่างร่วมงาน</h3>
            <p className="text-xs text-slate-500">
              เพิ่มช่างที่เข้าร่วมงานนี้ได้หลายคน
            </p>
          </div>
        </div>
        {!readOnly && (
          <button
            type="button"
            onClick={openLookup}
            disabled={!technicianRoleCode}
            className="flex h-8 items-center gap-2 rounded-md bg-[#111827] px-3 text-xs font-bold text-white hover:bg-black disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
          >
            <Plus size={14} />
            เพิ่มทีมร่วมงาน
          </button>
        )}
      </div>

      {members.length > 0 ? (
        <div className="space-y-2">
          {members.map((member, index) => (
            <div
              key={getMemberKey(member, index)}
              className="grid gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm sm:grid-cols-[1fr_120px_40px] sm:items-center"
            >
              <div className="min-w-0">
                <div className="truncate font-semibold text-[#111827]">
                  {member.id} {member.name}
                </div>
                <div className="truncate text-xs text-slate-500">
                  {member.department || "-"} / {member.costCenter || "-"}
                </div>
              </div>
              <div className="truncate text-xs text-slate-500">
                {member.email || "-"}
              </div>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => removeMember(member.id)}
                  className="flex h-8 w-8 items-center justify-center rounded-sm bg-[#7f1d1d] text-white hover:bg-[#991b1b]"
                  title={`ลบ ${member.name}`}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-md border border-dashed border-slate-300 bg-white px-3 py-4 text-center text-xs font-semibold text-slate-500">
          ยังไม่ได้เพิ่มทีมร่วมงาน
        </div>
      )}

      {!readOnly ? (
        <div className="mt-3 flex flex-wrap justify-end gap-3">
          <form
            action={acceptOnSubmit ? "api/jr-assignments/accept" : "api/jr-assignments/team"}
            method="post"
          >
            <input type="hidden" name="assignmentId" value={assignmentId} />
            <input type="hidden" name="teamMembers" value={membersJson} />

            <SubmitConfirmButton
              title={submitTitle}
              message={submitMessage}
              confirmLabel={submitConfirmLabel}
              icon={null}
              className="h-10 rounded-md bg-[#7f1d1d] px-5 text-sm font-bold text-white shadow-md hover:bg-[#991b1b]"
            >
              {submitConfirmLabel}
            </SubmitConfirmButton>
          </form>
          {footerActions ? <div className="contents">{footerActions}</div> : null}
        </div>
      ) : null}

      {isOpen ? (
        <EmployeeLookupModal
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
          onClose={closeLookup}
          onAdd={addMember}
          selectedMembers={members}
          lastAddedName={lastAddedName}
          onRemoveSelected={removeMember}
        />
      ) : null}
    </section>
  );
}

function getMemberKey(member: TeamMember, index: number) {
  return (
    member.teamId ||
    member.rowKey ||
    [member.id, member.username, member.email, index].filter(Boolean).join("-") ||
    `member-${index}`
  );
}

function EmployeeLookupModal({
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
  onAdd,
  selectedMembers,
  lastAddedName,
  onRemoveSelected,
}: {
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
  onAdd: (employee: Employee) => void;
  selectedMembers: TeamMember[];
  lastAddedName: string;
  onRemoveSelected: (employeeId: string) => void;
}) {
  const selectedIds = new Set(selectedMembers.map((member) => member.id));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="technician-team-lookup-title"
        className="w-full max-w-3xl rounded-xl bg-[#f4f4f5] p-4 shadow-2xl sm:p-5"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 id="technician-team-lookup-title" className="text-sm font-semibold text-[#7f1d1d]">
            ค้นหาพนักงานเข้าทีม
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างค้นหาพนักงาน"
            className="flex h-10 w-10 items-center justify-center rounded-md text-slate-600 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7f1d1d]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mb-3 rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#111827]">
              <Users size={16} className="text-[#7f1d1d]" />
              ทีมที่เลือกแล้ว {selectedMembers.length} คน
            </div>
            {lastAddedName ? (
              <div className="flex items-center gap-1 rounded-full bg-green-50 px-2.5 py-1 text-xs font-bold text-green-700">
                <CheckCircle2 size={14} />
                {lastAddedName}
              </div>
            ) : null}
          </div>
          {selectedMembers.length > 0 ? (
            <div className="mt-3 flex max-h-24 flex-wrap gap-2 overflow-auto">
              {selectedMembers.map((member, index) => (
                <span
                  key={getMemberKey(member, index)}
                  className="inline-flex max-w-full items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-bold text-slate-700"
                >
                  <span className="max-w-52 truncate">
                    {member.name || member.id}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveSelected(member.id)}
                    className="flex h-5 w-5 items-center justify-center rounded-full text-slate-400 hover:bg-red-50 hover:text-[#7f1d1d]"
                    aria-label={`ลบ ${member.name || member.id}`}
                    title={`ลบ ${member.name || member.id}`}
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <div className="mt-2 text-xs font-semibold text-slate-500">
              กดเพิ่มจากตารางด้านล่าง แล้วรายชื่อจะแสดงตรงนี้ก่อนบันทึก
            </div>
          )}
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
            title="พูดเพื่อค้นหาพนักงานเข้าทีม"
            className="rounded-r-md"
          />
        </div> : (
          <p className="text-xs text-slate-500">แสดงเฉพาะช่างในทีมเดียวกันที่สามารถเพิ่มเข้าร่วมงานได้</p>
        )}

        {error ? <p className="mt-2 text-xs text-red-600">{error}</p> : null}
        {isLoading && employees.length > 0 ? (
          <p className="mt-2 text-xs font-semibold text-[#7f1d1d]">
            กำลังอัปเดตข้อมูล...
          </p>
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
                <th className="border-b border-r border-slate-300 px-2 py-2">
                  รหัส
                </th>
                <th className="border-b border-r border-slate-300 px-2 py-2">
                  ชื่อ-นามสกุล
                </th>
                <th className="border-b border-r border-slate-300 px-2 py-2">
                  แผนก
                </th>
                <th className="border-b border-r border-slate-300 px-2 py-2">
                  Cost Center
                </th>
                <th className="border-b border-r border-slate-300 px-2 py-2" aria-label="รายการโปรด">ดาว</th>
                <th className="border-b border-slate-300 px-2 py-2">เพิ่ม</th>
              </tr>
            </thead>
            <tbody>
              {employees.length > 0 ? (
                employees.map((employee, index) => {
                  const isSelected = selectedIds.has(employee.id);

                  return (
                    <tr
                      key={
                        employee.rowKey ??
                        `${employee.id}-${employee.username ?? ""}-${index}`
                      }
                      onClick={() => onAdd(employee)}
                      tabIndex={0}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          onAdd(employee);
                        }
                      }}
                      className={[
                        "cursor-pointer border-t border-slate-200 focus:outline-none",
                        isSelected
                          ? "bg-green-50 hover:bg-green-100 focus:bg-green-100"
                          : "hover:bg-red-50 focus:bg-red-50",
                      ].join(" ")}
                    >
                      <td className="border-r border-slate-200 px-2 py-2">
                        {employee.id}
                      </td>
                      <td className="border-r border-slate-200 px-2 py-2">
                        {employee.name}
                      </td>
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
                          onToggle={onToggleFavorite}
                        />
                      </td>
                      <td className="px-2 py-1 text-center">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            onAdd(employee);
                          }}
                          disabled={isSelected}
                          className="h-7 w-16 rounded-sm bg-[#7f1d1d] text-[11px] font-semibold text-white hover:bg-[#991b1b] disabled:cursor-default disabled:bg-green-600"
                        >
                          {isSelected ? "เพิ่มแล้ว" : "เพิ่ม"}
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : isLoading ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-3 py-5 text-center text-xs text-slate-500"
                  >
                    กำลังค้นหา...
                  </td>
                </tr>
              ) : (
                <tr>
                  <td
                    colSpan={6}
                    className="px-3 py-5 text-center text-xs text-slate-500"
                  >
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

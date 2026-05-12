"use client";

import { useMemo, useState } from "react";
import { Plus, Search, Trash2, Users, X } from "lucide-react";
import SubmitConfirmButton from "@/components/submit-confirm-button";

type Employee = {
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

type TechnicianTeamPanelProps = {
  assignmentId: string;
  initialMembers: TeamMember[];
};

export default function TechnicianTeamPanel({
  assignmentId,
  initialMembers,
}: TechnicianTeamPanelProps) {
  const [members, setMembers] = useState<TeamMember[]>(initialMembers);
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const membersJson = useMemo(() => JSON.stringify(members), [members]);

  const openLookup = () => {
    setIsOpen(true);
    setQuery("");
    setError("");
    void searchEmployees("");
  };

  const closeLookup = () => {
    setIsOpen(false);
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

  const addMember = (employee: Employee) => {
    setMembers((current) => {
      if (current.some((member) => member.id === employee.id)) {
        return current;
      }

      return [...current, employee];
    });
  };

  const removeMember = (employeeId: string) => {
    setMembers((current) => current.filter((member) => member.id !== employeeId));
  };

  return (
    <section className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Users size={18} className="text-[#7f1d1d]" />
          <div>
            <h3 className="text-sm font-bold text-[#111827]">ทีมช่างร่วมงาน</h3>
            <p className="text-xs text-slate-500">
              เพิ่มช่างที่เข้าร่วมงานนี้ได้หลายคน หลังจากรับงานแล้ว
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={openLookup}
          className="flex h-8 items-center gap-2 rounded-md bg-[#111827] px-3 text-xs font-bold text-white hover:bg-black"
        >
          <Plus size={14} />
          เพิ่มทีม
        </button>
      </div>

      {members.length > 0 ? (
        <div className="space-y-2">
          {members.map((member) => (
            <div
              key={member.id}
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
              <button
                type="button"
                onClick={() => removeMember(member.id)}
                className="flex h-8 w-8 items-center justify-center rounded-sm bg-[#7f1d1d] text-white hover:bg-[#991b1b]"
                title={`ลบ ${member.name}`}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-md border border-dashed border-slate-300 bg-white px-3 py-4 text-center text-xs font-semibold text-slate-500">
          ยังไม่ได้เพิ่มทีมร่วมงาน
        </div>
      )}

      <form action="/api/jr-assignments/team" method="post" className="mt-3 flex justify-end">
        <input type="hidden" name="assignmentId" value={assignmentId} />
        <input type="hidden" name="teamMembers" value={membersJson} />
        <SubmitConfirmButton
          title={members.length > 0 ? "ยืนยันบันทึกทีมงาน" : "ยืนยันไม่เพิ่มทีมงาน"}
          message={
            members.length > 0
              ? "ต้องการบันทึกทีมช่างร่วมงานตามรายชื่อที่เลือกใช่หรือไม่?"
              : "ต้องการยืนยันรับงานโดยไม่มีทีมงานเพิ่มเติมใช่หรือไม่?"
          }
          confirmLabel={members.length > 0 ? "บันทึกทีม" : "ยืนยันรับงาน"}
          icon={null}
          className="h-9 rounded-md bg-[#7f1d1d] px-4 text-xs font-bold text-white shadow-md hover:bg-[#991b1b] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
        >
          บันทึกทีม
        </SubmitConfirmButton>
      </form>

      {isOpen ? (
        <EmployeeLookupModal
          query={query}
          setQuery={setQuery}
          employees={employees}
          isLoading={isLoading}
          error={error}
          onSearch={() => searchEmployees()}
          onClose={closeLookup}
          onAdd={addMember}
        />
      ) : null}
    </section>
  );
}

function EmployeeLookupModal({
  query,
  setQuery,
  employees,
  isLoading,
  error,
  onSearch,
  onClose,
  onAdd,
}: {
  query: string;
  setQuery: (value: string) => void;
  employees: Employee[];
  isLoading: boolean;
  error: string;
  onSearch: () => void;
  onClose: () => void;
  onAdd: (employee: Employee) => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
      <div className="w-full max-w-3xl rounded-xl border border-slate-700 bg-[#f4f4f5] p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#7f1d1d]">ค้นหาพนักงานเข้าทีม</h2>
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
                <th className="border-b border-slate-300 px-2 py-2">เพิ่ม</th>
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
                    <td className="border-r border-slate-200 px-2 py-2">
                      {employee.department ?? "-"}
                    </td>
                    <td className="border-r border-slate-200 px-2 py-2">
                      {employee.costCenter ?? "-"}
                    </td>
                    <td className="px-2 py-1 text-center">
                      <button
                        type="button"
                        onClick={() => onAdd(employee)}
                        className="h-7 w-14 rounded-sm bg-[#7f1d1d] text-[11px] font-semibold text-white hover:bg-[#991b1b]"
                      >
                        เพิ่ม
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

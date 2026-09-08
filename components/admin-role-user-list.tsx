"use client";

import { type FormEvent, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Pencil, Search, UserCheck, UserX } from "lucide-react";
import LookupPagination from "@/components/lookup-pagination";
import SpeechSearchButton from "@/components/speech-search-button";
import SubmitConfirmButton from "@/components/submit-confirm-button";
import type { JrRoleUserRow } from "@/lib/roles";
import { withAppBasePath } from "@/lib/app-paths";

type RoleGroupKey = "ALL" | "CENTER" | "MTN" | "UT" | "ENG" | "LEGACY";
type SortKey = "empNo" | "user" | "role" | "status";
type SortDirection = "asc" | "desc";

type RoleGroup = {
  key: RoleGroupKey;
  label: string;
  hint: string;
  match: (role: string) => boolean;
};

const roleGroups: RoleGroup[] = [
  {
    key: "ALL",
    label: "All",
    hint: "ทุก Role",
    match: () => true,
  },
  {
    key: "CENTER",
    label: "Center",
    hint: "C_ADMIN / C_*",
    match: (role) => role.startsWith("C_"),
  },
  {
    key: "MTN",
    label: "MTN",
    hint: "Maintenance",
    match: (role) => role.startsWith("MTN_"),
  },
  {
    key: "UT",
    label: "UT",
    hint: "Utility",
    match: (role) => role.startsWith("UT_"),
  },
  {
    key: "ENG",
    label: "ENG",
    hint: "Engineering",
    match: (role) => role.startsWith("ENG_"),
  },
  {
    key: "LEGACY",
    label: "Legacy",
    hint: "ADMIN / DISPATCHER / TECHNICIAN",
    match: (role) => ["ADMIN", "DISPATCHER", "TECHNICIAN"].includes(role),
  },
];

const PAGE_SIZE = 10;
const textCollator = new Intl.Collator("th", { numeric: true, sensitivity: "base" });

export default function AdminRoleUserList({ roleUsers }: { roleUsers: JrRoleUserRow[] }) {
  const router = useRouter();
  const [activeGroup, setActiveGroup] = useState<RoleGroupKey>("ALL");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [sortKey, setSortKey] = useState<SortKey>("empNo");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [submitError, setSubmitError] = useState("");

  async function submitRoleStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError("");
    const form = event.currentTarget;
    const formAction = form.getAttribute("action");

    if (!formAction) {
      setSubmitError("ไม่พบปลายทางสำหรับบันทึกสถานะสิทธิ์");
      return;
    }

    try {
      const response = await fetch(formAction, {
        method: "POST",
        body: new FormData(form),
        headers: { Accept: "application/json", "x-jr-client-request": "1" },
      });
      const responseText = await response.text();
      const result = response.headers.get("content-type")?.includes("application/json") && responseText
        ? (JSON.parse(responseText) as { success?: boolean; error?: string })
        : null;

      if (!response.ok || !result?.success) {
        throw new Error(result?.error || "ระบบตอบกลับไม่ถูกต้อง กรุณาลองทำรายการอีกครั้ง");
      }

      router.refresh();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "ไม่สามารถบันทึกสถานะสิทธิ์ได้");
    }
  }

  const groupCounts = useMemo(() => {
    return roleGroups.reduce<Record<RoleGroupKey, number>>(
      (counts, group) => {
        counts[group.key] = roleUsers.filter((roleUser) => group.match(roleUser.jr_role_role)).length;
        return counts;
      },
      {
        ALL: 0,
        CENTER: 0,
        MTN: 0,
        UT: 0,
        ENG: 0,
        LEGACY: 0,
      },
    );
  }, [roleUsers]);

  const currentGroup = roleGroups.find((group) => group.key === activeGroup) ?? roleGroups[0];
  const normalizedQuery = query.trim().toLowerCase();
  const filteredRoleUsers = useMemo(() => {
    return roleUsers.filter((roleUser) => {
      if (!currentGroup.match(roleUser.jr_role_role)) return false;
      if (!normalizedQuery) return true;

      const searchable = [
        roleUser.jr_role_emp_no,
        roleUser.jr_role_username,
        roleUser.jr_role_name,
        roleUser.jr_role_email,
        roleUser.jr_role_role,
        roleUser.jr_role_status,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return searchable.includes(normalizedQuery);
    });
  }, [currentGroup, normalizedQuery, roleUsers]);
  const sortedRoleUsers = useMemo(() => {
    return [...filteredRoleUsers].sort((left, right) => {
      const comparison = textCollator.compare(
        getRoleUserSortValue(left, sortKey),
        getRoleUserSortValue(right, sortKey),
      );

      return sortDirection === "asc" ? comparison : -comparison;
    });
  }, [filteredRoleUsers, sortDirection, sortKey]);
  const pageInfo = useMemo(() => {
    const totalPages = Math.max(1, Math.ceil(sortedRoleUsers.length / PAGE_SIZE));
    const safePage = Math.min(Math.max(page, 1), totalPages);
    const start = (safePage - 1) * PAGE_SIZE;

    return {
      page: safePage,
      totalPages,
      total: sortedRoleUsers.length,
      items: sortedRoleUsers.slice(start, start + PAGE_SIZE),
    };
  }, [page, sortedRoleUsers]);

  function changeSort(nextSortKey: SortKey) {
    setSortDirection((currentDirection) =>
      sortKey === nextSortKey && currentDirection === "asc" ? "desc" : "asc",
    );
    setSortKey(nextSortKey);
    setPage(1);
  }

  return (
    <div className="space-y-4">
      {submitError ? (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">
          {submitError}
        </div>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {roleGroups.map((group) => {
          const isActive = activeGroup === group.key;

          return (
            <button
              key={group.key}
              type="button"
              onClick={() => {
                setActiveGroup(group.key);
                setQuery("");
                setPage(1);
              }}
              className={[
                "rounded-xl border px-4 py-3 text-left transition",
                isActive
                  ? "border-[#7f1d1d] bg-[#7f1d1d] text-white"
                  : "border-slate-200 bg-slate-50 text-[#111827] hover:border-[#7f1d1d]/40 hover:bg-red-50",
              ].join(" ")}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-extrabold">{group.label}</div>
                  <div
                    className={[
                      "mt-1 text-[11px] font-semibold",
                      isActive ? "text-red-100" : "text-slate-500",
                    ].join(" ")}
                  >
                    {group.hint}
                  </div>
                </div>
                <span
                  className={[
                    "rounded-full px-2 py-1 text-xs font-extrabold",
                    isActive ? "bg-white text-[#7f1d1d]" : "bg-white text-slate-700",
                  ].join(" ")}
                >
                  {groupCounts[group.key]}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-sm font-extrabold text-[#111827]">{currentGroup.label}</div>
          <div className="text-xs font-semibold text-slate-500">
            Showing {pageInfo.items.length} of {filteredRoleUsers.length} filtered users
          </div>
        </div>
        <label className="flex h-10 min-w-0 rounded-md sm:w-80">
          <span className="flex min-w-0 flex-1 rounded-l-md border border-r-0 border-slate-300 bg-white">
            <span className="flex w-10 items-center justify-center text-slate-400">
              <Search size={16} />
            </span>
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
              placeholder={`Search ${currentGroup.label}`}
              className="min-w-0 flex-1 bg-transparent pr-3 text-sm font-semibold text-[#111827] outline-none placeholder:text-slate-500"
            />
          </span>
          <SpeechSearchButton
            onText={(text) => {
              setQuery(text);
              setPage(1);
            }}
            title="พูดเพื่อค้นหาผู้ใช้งาน"
            className="h-10 rounded-r-md"
          />
        </label>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <div className="grid min-w-[850px] grid-cols-[130px_1fr_150px_100px_220px] bg-[#181b22] px-4 py-3 text-xs font-bold text-white">
          <SortHeader label="Emp No." sortKey="empNo" activeSortKey={sortKey} direction={sortDirection} onSort={changeSort} />
          <SortHeader label="User" sortKey="user" activeSortKey={sortKey} direction={sortDirection} onSort={changeSort} />
          <SortHeader label="Role" sortKey="role" activeSortKey={sortKey} direction={sortDirection} onSort={changeSort} />
          <SortHeader label="Status" sortKey="status" activeSortKey={sortKey} direction={sortDirection} onSort={changeSort} />
          <div className="text-center">Action</div>
        </div>
        {pageInfo.items.length > 0 ? (
          pageInfo.items.map((roleUser) => (
            <article
              key={roleUser.jr_role_id}
              className="grid min-w-[850px] grid-cols-[130px_1fr_150px_100px_220px] items-center border-t border-slate-200 px-4 py-3 text-sm"
            >
              <div className="font-bold text-[#111827]">{roleUser.jr_role_emp_no}</div>
              <div className="min-w-0">
                <div className="truncate font-semibold">
                  {roleUser.jr_role_name || roleUser.jr_role_username || "-"}
                </div>
                <div className="truncate text-xs text-slate-500">
                  {roleUser.jr_role_username || "-"} / {roleUser.jr_role_email || "-"}
                </div>
                {roleUser.jr_role_status !== "ACTIVE" ? (
                  <div className="mt-1 truncate text-[11px] font-semibold text-slate-400">
                    Disabled by {roleUser.jr_role_disabled_by || "-"}
                    {roleUser.jr_role_disabled_dt ? ` at ${roleUser.jr_role_disabled_dt}` : ""}
                  </div>
                ) : null}
              </div>
              <div className="font-bold text-[#7f1d1d]">{roleUser.jr_role_role}</div>
              <div>
                <span
                  className={[
                    "rounded-full px-2 py-1 text-xs font-bold",
                    roleUser.jr_role_status === "ACTIVE"
                      ? "bg-green-100 text-green-700"
                      : "bg-slate-100 text-slate-500",
                  ].join(" ")}
                >
                  {roleUser.jr_role_status}
                </span>
              </div>
              <div className="flex justify-center gap-2">
                <Link
                  href={`/admin/users?editRoleId=${encodeURIComponent(roleUser.jr_role_id)}`}
                  className="flex h-9 items-center gap-1 rounded-md border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 hover:border-[#7f1d1d]/40 hover:bg-red-50 hover:text-[#7f1d1d]"
                >
                  <Pencil size={14} />
                  Edit
                </Link>
                {roleUser.jr_role_status === "ACTIVE" ? (
                  <form action={withAppBasePath("/api/admin/role-users")} method="post" onSubmit={submitRoleStatus}>
                    <input type="hidden" name="action" value="deactivate" />
                    <input type="hidden" name="roleId" value={roleUser.jr_role_id} />
                    <SubmitConfirmButton
                      title="Confirm role disable"
                      message={`Disable ${roleUser.jr_role_emp_no} from ${roleUser.jr_role_role}? Access will be removed immediately.`}
                      confirmLabel="Disable role"
                      cancelLabel="Keep role active"
                      className="flex h-9 items-center gap-1 rounded-md bg-[#3f3f46] px-3 text-xs font-bold text-white hover:bg-[#27272a]"
                      icon={<UserX size={14} />}
                    >
                      Disable
                    </SubmitConfirmButton>
                  </form>
                ) : (
                  <form action={withAppBasePath("/api/admin/role-users")} method="post" onSubmit={submitRoleStatus}>
                    <input type="hidden" name="action" value="activate" />
                    <input type="hidden" name="roleId" value={roleUser.jr_role_id} />
                    <button className="flex h-9 items-center gap-1 rounded-md bg-green-600 px-3 text-xs font-bold text-white hover:bg-green-700">
                      <UserCheck size={14} />
                      Enable
                    </button>
                  </form>
                )}
              </div>
            </article>
          ))
        ) : (
          <div className="border-t border-slate-200 px-4 py-8 text-center text-sm font-semibold text-slate-500">
            No role users found in this team.
          </div>
        )}
      </div>

      <LookupPagination
        page={pageInfo.page}
        totalPages={pageInfo.totalPages}
        total={pageInfo.total}
        onGoPage={setPage}
      />
    </div>
  );
}

function getRoleUserSortValue(roleUser: JrRoleUserRow, sortKey: SortKey) {
  switch (sortKey) {
    case "empNo":
      return roleUser.jr_role_emp_no || "";
    case "user":
      return roleUser.jr_role_name || roleUser.jr_role_username || "";
    case "role":
      return roleUser.jr_role_role || "";
    case "status":
      return roleUser.jr_role_status || "";
  }
}

function SortHeader({
  label,
  sortKey,
  activeSortKey,
  direction,
  onSort,
}: {
  label: string;
  sortKey: SortKey;
  activeSortKey: SortKey;
  direction: SortDirection;
  onSort: (sortKey: SortKey) => void;
}) {
  const isActive = activeSortKey === sortKey;
  const Icon = direction === "asc" ? ArrowUp : ArrowDown;

  return (
    <button
      type="button"
      onClick={() => onSort(sortKey)}
      className="flex items-center gap-1 text-left text-white transition hover:text-red-200 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-red-300"
      aria-label={`เรียง ${label} ${isActive && direction === "asc" ? "จากมากไปน้อย" : "จากน้อยไปมาก"}`}
    >
      <span>{label}</span>
      {isActive ? <Icon size={14} aria-hidden="true" /> : null}
    </button>
  );
}

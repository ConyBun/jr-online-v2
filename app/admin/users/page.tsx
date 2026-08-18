import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { unstable_noStore as noStore } from "next/cache";
import Link from "next/link";
import AdminRoleUserList from "@/components/admin-role-user-list";
import AdminRoleUserForm from "@/components/admin-role-user-form";
import AdminJrVisibilityManager from "@/components/admin-jr-visibility-manager";
import AppSidebar from "@/components/app-sidebar";
import UserIdentityBlock from "@/components/user-identity-block";
import { getRoleLogs, getRoleUsers, isAdminUser } from "@/lib/roles";
import { getAdminJrVisibilityRows } from "@/lib/jr-visibility";
import { verifySessionToken } from "@/lib/session";
import { MailCheck, PencilLine, UserPlus } from "lucide-react";

type AdminUsersPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function AdminUsersPage({ searchParams }: AdminUsersPageProps) {
  noStore();
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) redirect("/login");

  const user = await verifySessionToken(token);
  const isAdmin = await isAdminUser(user);

  if (!isAdmin) redirect("/main");

  const params = (await searchParams) ?? {};
  const saved = getValue(params.saved) === "1";
  const updated = getValue(params.updated) === "1";
  const edited = getValue(params.edited) === "1";
  const error = getValue(params.error);
  const jrVisibility = getValue(params.jrVisibility);
  const jrVisibilityError = getValue(params.jrVisibilityError);
  const editRoleId = getValue(params.editRoleId);
  const roleLogPage = parsePositiveInt(getValue(params.roleLogPage), 1);
  const [roleUsers, roleLogPageInfo, jrVisibilityRows] = await Promise.all([
    getRoleUsers(),
    getRoleLogs(roleLogPage, 10),
    getAdminJrVisibilityRows(),
  ]);
  const roleLogs = roleLogPageInfo.rows;
  const editingRoleUser = roleUsers.find((roleUser) => roleUser.jr_role_id === editRoleId) ?? null;

  return (
    <main className="flex min-h-screen bg-[#0f1115] text-[#111827]">
      <AppSidebar active="admin" />

      <section className="flex-1 bg-[#f4f4f5] p-8">
        <header className="mb-6 flex flex-col gap-5 rounded-xl border border-slate-200 bg-[#181b22] p-5 shadow-xl lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-red-300">
              Admin
            </p>
            <h1 className="mt-1 text-2xl font-bold text-white">Admin Users</h1>
            <p className="text-sm text-slate-400">
              Manage JR Online admin and operation roles.
            </p>
          </div>

          <div className="flex w-full flex-col gap-3 lg:w-auto lg:flex-row lg:items-center">
            <Link
              href="/admin/mail-test"
              className="flex h-10 items-center justify-center gap-2 rounded-md border border-red-900/40 bg-[#7f1d1d]/20 px-4 text-sm font-bold text-red-100 hover:bg-[#7f1d1d]/30"
            >
              <MailCheck size={16} />
              Mail Test
            </Link>
            <UserIdentityBlock
              name={user.name as string}
              username={user.username as string}
              department={user.department}
              plantCode={user.plantCode}
              role="admin"
            />
          </div>
        </header>

        {saved ? (
          <Alert tone="success" text="Role user saved successfully." />
        ) : null}
        {updated ? (
          <Alert tone="success" text="Role user status updated successfully." />
        ) : null}
        {edited ? <Alert tone="success" text="Role changed successfully." /> : null}
        {jrVisibility === "hidden" ? (
          <Alert tone="success" text="ซ่อนเอกสาร JR จากหน้าผู้ใช้เรียบร้อยแล้ว" />
        ) : null}
        {jrVisibility === "shown" ? (
          <Alert tone="success" text="แสดงเอกสาร JR บนเว็บเรียบร้อยแล้ว" />
        ) : null}
        {jrVisibilityError ? (
          <Alert tone="danger" text="ไม่สามารถเปลี่ยนการแสดงผลเอกสาร JR ได้" />
        ) : null}
        {error ? (
          <Alert tone="danger" text={`Save failed: ${error}`} />
        ) : null}

        <div className="space-y-6">
          <AdminJrVisibilityManager rows={jrVisibilityRows} />

          <div className="grid gap-6 xl:grid-cols-[420px_1fr]">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-5 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#7f1d1d] text-white">
                {editingRoleUser ? <PencilLine size={22} /> : <UserPlus size={22} />}
              </div>
              <div>
                {editingRoleUser ? (
                  <p className="mb-0.5 text-xs font-bold text-[#7f1d1d]">EDITING ROLE</p>
                ) : null}
                <h2 className="text-xl font-bold text-[#111827]">
                  {editingRoleUser ? "Edit Role User" : "Add Role User"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {editingRoleUser
                    ? "ตรวจสอบผู้ใช้และเปรียบเทียบ Role เดิมกับ Role ใหม่ก่อนบันทึก"
                    : "Employee number is enough. Name, username, and email can be auto-filled from employee master."}
                </p>
              </div>
            </div>

            <AdminRoleUserForm
              key={editingRoleUser?.jr_role_id ?? "add-role-user"}
              initialRoleUser={editingRoleUser}
            />
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-5">
              <h2 className="text-xl font-bold text-[#111827]">Current Role Users</h2>
              <p className="mt-1 text-sm text-slate-500">
                Active role users control admin, dispatcher, and technician access.
              </p>
            </div>

            <AdminRoleUserList roleUsers={roleUsers} />
          </section>
          </div>
        </div>

        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5">
            <h2 className="text-xl font-bold text-[#111827]">Role History</h2>
            <p className="mt-1 text-sm text-slate-500">
              Latest admin-only role changes, 10 records per page.
            </p>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200">
            <div className="grid grid-cols-[120px_130px_1fr_140px_140px_120px] bg-[#181b22] px-4 py-3 text-xs font-bold text-white">
              <div>Time</div>
              <div>Action</div>
              <div>User</div>
              <div>From</div>
              <div>To</div>
              <div>By</div>
            </div>
            {roleLogs.length > 0 ? (
              roleLogs.map((log) => (
                <article
                  key={log.jr_role_log_id}
                  className="grid grid-cols-[120px_130px_1fr_140px_140px_120px] items-center border-t border-slate-200 px-4 py-3 text-sm"
                >
                  <div className="text-xs font-semibold text-slate-500">
                    {log.jr_role_log_dt}
                  </div>
                  <div>
                    <span className="rounded-full bg-red-50 px-2 py-1 text-xs font-extrabold text-[#7f1d1d]">
                      {log.jr_role_log_action}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <div className="truncate font-bold text-[#111827]">
                      {log.jr_role_log_emp_no || "-"} {log.jr_role_log_name || ""}
                    </div>
                    <div className="truncate text-xs font-semibold text-slate-500">
                      {log.jr_role_log_username || "-"}
                    </div>
                  </div>
                  <div className="font-bold text-slate-500">
                    {log.jr_role_log_from_role || "-"}
                  </div>
                  <div className="font-bold text-[#7f1d1d]">
                    {log.jr_role_log_to_role || "-"}
                  </div>
                  <div className="truncate text-xs font-bold text-slate-600">
                    {log.jr_role_log_by || "-"}
                  </div>
                </article>
              ))
            ) : (
              <div className="border-t border-slate-200 px-4 py-8 text-center text-sm font-semibold text-slate-500">
                No role history yet.
              </div>
            )}
          </div>

          <RoleHistoryPagination
            page={roleLogPageInfo.page}
            totalPages={roleLogPageInfo.totalPages}
            total={roleLogPageInfo.total}
            params={params}
          />
        </section>
      </section>
    </main>
  );
}

function Alert({ tone, text }: { tone: "success" | "danger"; text: string }) {
  const className =
    tone === "success"
      ? "border-green-200 bg-green-50 text-green-800"
      : "border-red-200 bg-red-50 text-red-800";

  return (
    <div className={`mb-6 rounded-xl border px-4 py-3 text-sm font-semibold ${className}`}>
      {text}
    </div>
  );
}

function getValue(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }

  return value ?? "";
}

function parsePositiveInt(value: string, fallback: number) {
  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed < 1) {
    return fallback;
  }

  return parsed;
}

function RoleHistoryPagination({
  page,
  totalPages,
  total,
  params,
}: {
  page: number;
  totalPages: number;
  total: number;
  params: Record<string, string | string[] | undefined>;
}) {
  const safeTotalPages = Math.max(1, totalPages);
  const pages = getVisiblePages(page, safeTotalPages);

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
      <div className="font-semibold text-slate-500">
        Page {page} / {safeTotalPages} ({total} records)
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <PaginationLink
          params={params}
          targetPage={1}
          disabled={page <= 1}
          label="<<"
        />
        <PaginationLink
          params={params}
          targetPage={page - 1}
          disabled={page <= 1}
          label="<"
        />
        {pages.map((item, index) =>
          item === "gap" ? (
            <span
              key={`gap-${index}`}
              className="flex h-9 min-w-9 items-center justify-center text-slate-400"
            >
              ...
            </span>
          ) : (
            <PaginationLink
              key={item}
              params={params}
              targetPage={item}
              disabled={false}
              label={String(item)}
              active={item === page}
            />
          ),
        )}
        <PaginationLink
          params={params}
          targetPage={page + 1}
          disabled={page >= safeTotalPages}
          label=">"
        />
        <PaginationLink
          params={params}
          targetPage={safeTotalPages}
          disabled={page >= safeTotalPages}
          label=">>"
        />
      </div>
    </div>
  );
}

function PaginationLink({
  params,
  targetPage,
  disabled,
  label,
  active = false,
}: {
  params: Record<string, string | string[] | undefined>;
  targetPage: number;
  disabled: boolean;
  label: string;
  active?: boolean;
}) {
  const href = buildAdminUsersHref(params, targetPage);
  const className = [
    "flex h-9 min-w-9 items-center justify-center rounded-md border px-3 text-sm font-bold transition",
    active
      ? "border-[#7f1d1d] bg-[#7f1d1d] text-white"
      : "border-slate-200 bg-white text-[#111827] hover:border-[#7f1d1d] hover:text-[#7f1d1d]",
    disabled ? "pointer-events-none opacity-40" : "",
  ].join(" ");

  return (
    <Link href={href} className={className} aria-disabled={disabled}>
      {label}
    </Link>
  );
}

function buildAdminUsersHref(
  params: Record<string, string | string[] | undefined>,
  page: number,
) {
  const search = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (key === "roleLogPage") continue;
    const firstValue = Array.isArray(value) ? value[0] : value;
    if (firstValue) search.set(key, firstValue);
  }

  search.set("roleLogPage", String(Math.max(1, page)));

  return `/admin/users?${search.toString()}`;
}

function getVisiblePages(page: number, totalPages: number) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const pages = new Set<number>([1, totalPages]);
  const start = Math.max(2, page - 1);
  const end = Math.min(totalPages - 1, page + 1);

  for (let item = start; item <= end; item += 1) {
    pages.add(item);
  }

  const sorted = Array.from(pages).sort((a, b) => a - b);
  const visible: Array<number | "gap"> = [];

  sorted.forEach((item, index) => {
    const previous = sorted[index - 1];
    if (previous && item - previous > 1) {
      visible.push("gap");
    }
    visible.push(item);
  });

  return visible;
}

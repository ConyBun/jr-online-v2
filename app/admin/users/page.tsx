import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import AdminRoleUserForm from "@/components/admin-role-user-form";
import AppSidebar from "@/components/app-sidebar";
import UserAvatar from "@/components/user-avatar";
import { getRoleUsers, isAdminUser } from "@/lib/roles";
import { verifySessionToken } from "@/lib/session";
import { MailCheck, UserCheck, UserPlus, UserX } from "lucide-react";

type AdminUsersPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function AdminUsersPage({ searchParams }: AdminUsersPageProps) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) redirect("/login");

  const user = await verifySessionToken(token);
  const isAdmin = await isAdminUser(user);

  if (!isAdmin) redirect("/main");

  const params = (await searchParams) ?? {};
  const saved = getValue(params.saved) === "1";
  const updated = getValue(params.updated) === "1";
  const error = getValue(params.error);
  const roleUsers = await getRoleUsers();

  return (
    <main className="flex min-h-screen bg-[#0f1115] text-[#111827]">
      <AppSidebar active="admin" />

      <section className="flex-1 bg-[#f4f4f5] p-8">
        <header className="mb-6 flex items-center justify-between rounded-xl border border-slate-200 bg-[#181b22] p-5 shadow-xl">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-red-300">
              Admin
            </p>
            <h1 className="mt-1 text-2xl font-bold text-white">Admin Users</h1>
            <p className="text-sm text-slate-400">
              Manage JR Online admin and operation roles.
            </p>
          </div>

          <div className="flex items-center gap-4">
            <Link
              href="/admin/mail-test"
              className="flex h-10 items-center gap-2 rounded-md border border-red-900/40 bg-[#7f1d1d]/20 px-4 text-sm font-bold text-red-100 hover:bg-[#7f1d1d]/30"
            >
              <MailCheck size={16} />
              Mail Test
            </Link>
            <UserAvatar name={user.name as string} username={user.username as string} />
            <div className="text-right">
              <p className="text-sm font-bold uppercase tracking-wide text-white">{user.username as string}</p>
              <p className="text-xs font-medium text-slate-300">{user.name as string}</p>
              <p className="mt-0.5 text-[13px] font-semibold leading-4 text-slate-400">
                {user.department || "No department"}
              </p>
            </div>
          </div>
        </header>

        {saved ? (
          <Alert tone="success" text="Role user saved successfully." />
        ) : null}
        {updated ? (
          <Alert tone="success" text="Role user status updated successfully." />
        ) : null}
        {error ? (
          <Alert tone="danger" text={`Save failed: ${error}`} />
        ) : null}

        <div className="grid gap-6 xl:grid-cols-[420px_1fr]">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-5 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#7f1d1d] text-white">
                <UserPlus size={22} />
              </div>
              <div>
                <h2 className="text-xl font-bold text-[#111827]">Add Role User</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Employee number is enough. Name, username, and email can be auto-filled from employee master.
                </p>
              </div>
            </div>

            <AdminRoleUserForm />
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-5">
              <h2 className="text-xl font-bold text-[#111827]">Current Role Users</h2>
              <p className="mt-1 text-sm text-slate-500">
                Active ADMIN users can access this page and admin tools.
              </p>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200">
              <div className="grid grid-cols-[130px_1fr_110px_100px_128px] bg-[#181b22] px-4 py-3 text-xs font-bold text-white">
                <div>Emp No.</div>
                <div>User</div>
                <div>Role</div>
                <div>Status</div>
                <div className="text-center">Action</div>
              </div>
              {roleUsers.length > 0 ? (
                roleUsers.map((roleUser) => (
                  <article
                    key={roleUser.jr_role_id}
                    className="grid grid-cols-[130px_1fr_110px_100px_128px] items-center border-t border-slate-200 px-4 py-3 text-sm"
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
                    <div className="flex justify-center">
                      {roleUser.jr_role_status === "ACTIVE" ? (
                        <form action="/api/admin/role-users" method="post">
                          <input type="hidden" name="action" value="deactivate" />
                          <input type="hidden" name="roleId" value={roleUser.jr_role_id} />
                          <button className="flex h-9 items-center gap-1 rounded-md bg-[#3f3f46] px-3 text-xs font-bold text-white hover:bg-[#27272a]">
                            <UserX size={14} />
                            Disable
                          </button>
                        </form>
                      ) : (
                        <form action="/api/admin/role-users" method="post">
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
                  No role users yet.
                </div>
              )}
            </div>
          </section>
        </div>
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

import Link from "next/link";
import { cookies } from "next/headers";
import { unstable_noStore as noStore } from "next/cache";
import { verifySessionToken } from "@/lib/session";
import {
  ClipboardList,
  FilePlus2,
  Home,
  LogOut,
  MessageCircleQuestion,
  ShieldCheck,
  Stamp,
  Users,
  Wrench,
} from "lucide-react";
import { canAlwaysViewApprovalQueue, hasPendingApprovalForViewer } from "@/lib/jr-approval";
import { getActiveRoleCodesForUser, isAdminUser } from "@/lib/roles";

type ActiveMenu =
  | "home"
  | "create"
  | "list"
  | "approval"
  | "assigned"
  | "technician"
  | "admin"
  | "qa";

type AppSidebarProps = {
  active: ActiveMenu;
};

const menuItems = [
  { key: "home", href: "/main", label: "หน้าหลัก", icon: <Home size={34} /> },
  { key: "create", href: "/create-jr", label: "Create Request", icon: <FilePlus2 size={34} /> },
  { key: "list", href: "/my-jr", label: "My JR", icon: <ClipboardList size={34} /> },
  { key: "approval", href: "/approval-jr", label: "รออนุมัติ", icon: <Stamp size={34} /> },
  { key: "assigned", href: "/assigned-jr", label: "มอบหมายงาน", icon: <Users size={34} /> },
  { key: "technician", href: "/technician-jr", label: "งานช่าง", icon: <Wrench size={34} /> },
  { key: "admin", href: "/admin/users", label: "Admin", icon: <ShieldCheck size={34} /> },
  { key: "qa", label: "ถาม-ตอบ", icon: <MessageCircleQuestion size={34} /> },
] satisfies Array<{
  key: ActiveMenu;
  href?: string;
  label: string;
  icon: React.ReactNode;
}>;

export default async function AppSidebar({ active }: AppSidebarProps) {
  noStore();
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;
  const user = token ? await verifySessionToken(token).catch(() => null) : null;
  const accessResults = await Promise.allSettled([
    isAdminUser(user),
    getActiveRoleCodesForUser(user),
    user ? hasPendingApprovalForViewer(user) : false,
  ]);
  const [isAdminResult, roleCodesResult, hasPendingApprovalResult] = accessResults;

  logSidebarAccessError("admin role", isAdminResult);
  logSidebarAccessError("active roles", roleCodesResult);
  logSidebarAccessError("pending approvals", hasPendingApprovalResult);

  // Navigation is supplementary. If the database is temporarily unavailable,
  // keep the page usable and fail closed instead of crashing the whole layout.
  const isAdmin = isAdminResult.status === "fulfilled" ? isAdminResult.value : false;
  const roleCodes = roleCodesResult.status === "fulfilled" ? roleCodesResult.value : [];
  const hasPendingApproval =
    hasPendingApprovalResult.status === "fulfilled" ? hasPendingApprovalResult.value : false;
  const canViewApproval = Boolean(
    user && (isAdmin || hasPendingApproval || canAlwaysViewApprovalQueue(user)),
  );
  const canViewAssigned = isAdmin || hasAnyRole(roleCodes, [
    "DISPATCHER",
    "C_ADMIN",
    "C_NE1",
    "C_HK1",
    "C_NK1",
    "C_NK2",
  ]);
  const canViewTechnician = isAdmin || roleCodes.some((role) =>
    role === "TECHNICIAN" ||
    role.startsWith("MTN_") ||
    role.startsWith("UT_") ||
    role.startsWith("ENG_"),
  );
  const visibleMenuItems = menuItems.filter((item) => {
    if (item.key === "admin") return isAdmin;
    if (item.key === "approval") return canViewApproval;
    if (item.key === "assigned") return canViewAssigned;
    if (item.key === "technician") return canViewTechnician;

    return true;
  });

  return (
    <aside className="w-40 min-h-screen flex justify-center bg-[#0f1115] py-8">
      <nav className="w-28 rounded-[26px] border border-white/10 bg-[#181b22] py-5 flex flex-col items-center gap-5 shadow-2xl">
        {visibleMenuItems.map((item) => (
          <SidebarItem
            key={item.key}
            active={active === item.key}
            href={item.href}
            icon={item.icon}
            label={item.label}
          />
        ))}
        {user ? (
          <form action="/api/logout" method="post" className="mt-2 w-full px-2">
            <button
              type="submit"
              className="flex w-full flex-col items-center rounded-2xl border border-white/10 px-2 py-3 text-center text-slate-300 transition hover:border-red-900/50 hover:bg-[#7f1d1d] hover:text-white"
            >
              <LogOut size={28} />
              <span className="mt-1 text-xs font-bold leading-tight">Logout</span>
            </button>
          </form>
        ) : null}
      </nav>
    </aside>
  );
}

function hasAnyRole(roles: readonly string[], allowedRoles: readonly string[]) {
  return roles.some((role) => allowedRoles.includes(role));
}

function logSidebarAccessError<T>(label: string, result: PromiseSettledResult<T>) {
  if (result.status === "rejected") {
    console.error(`[AppSidebar] Unable to resolve ${label}`, result.reason);
  }
}

function SidebarItem({
  active,
  href,
  icon,
  label,
}: {
  active: boolean;
  href?: string;
  icon: React.ReactNode;
  label: string;
}) {
  const content = (
    <div
      className={`flex flex-col items-center text-center transition hover:scale-105 ${
        active
          ? "w-36 rounded-2xl border border-red-900/40 bg-[#7f1d1d] py-4 text-white shadow-lg shadow-red-950/30"
          : "w-full px-2 text-slate-300 hover:text-white"
      }`}
    >
      <div className="mb-1">{icon}</div>
      <p className={`${active ? "text-sm font-bold" : "text-xs"} leading-tight`}>
        {label}
      </p>
    </div>
  );

  if (!href) {
    return content;
  }

  return (
    <Link href={href} className="w-full flex justify-center">
      {content}
    </Link>
  );
}

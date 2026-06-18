import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import AppSidebar from "@/components/app-sidebar";
import HelpCenter from "@/components/help-center";
import { canAlwaysViewApprovalQueue, hasPendingApprovalForViewer } from "@/lib/jr-approval";
import { helpSections, type HelpAudience } from "@/lib/help-content";
import { getUserRoleAccess, hasDispatcherRoleCode, hasTechnicianRoleCode } from "@/lib/roles";
import { verifySessionToken } from "@/lib/session";

export const metadata: Metadata = {
  title: "คู่มือการใช้งาน | JR Online",
  description: "คู่มือและคำถามที่พบบ่อยสำหรับการใช้งาน JR Online",
};

type HelpPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

const sectionAliases: Record<string, string> = {
  home: "overview",
  create: "create",
  list: "list",
  approval: "approval",
  assigned: "assigned",
  technician: "technician",
  admin: "admin",
  qa: "overview",
};

export default async function HelpPage({ searchParams }: HelpPageProps) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) redirect("/login");

  const user = await verifySessionToken(token);
  const [roleAccess, hasPendingApproval] = await Promise.all([
    getUserRoleAccess(user).catch(() => ({ isAdmin: false, roleCodes: [] })),
    hasPendingApprovalForViewer(user).catch(() => false),
  ]);
  const { isAdmin, roleCodes } = roleAccess;
  const audiences = new Set<HelpAudience>(["all"]);

  if (isAdmin) audiences.add("admin");
  if (isAdmin || hasDispatcherRoleCode(roleCodes)) audiences.add("dispatcher");
  if (isAdmin || hasTechnicianRoleCode(roleCodes)) audiences.add("technician");
  const canApprove = isAdmin || hasPendingApproval || canAlwaysViewApprovalQueue(user);

  if (canApprove) audiences.add("approval");

  const visibleSections = helpSections.filter((section) =>
    section.audiences.some((audience) => audiences.has(audience)),
  );
  const params = (await searchParams) ?? {};
  const requestedSection = getValue(params.section);
  const initialSection = requestedSection
    ? sectionAliases[requestedSection] ?? requestedSection
    : "overview";
  const safeInitialSection = visibleSections.some((section) => section.key === initialSection)
    ? initialSection
    : "overview";
  const roleLabels = getRoleLabels(isAdmin, roleCodes, canApprove);

  return (
    <main className="flex min-h-screen bg-[#0f1115]">
      <AppSidebar active="qa" />
      <section className="min-w-0 flex-1 bg-[#f4f4f5] p-4 sm:p-6 lg:p-8">
        <HelpCenter
          sections={visibleSections}
          initialSection={safeInitialSection}
          roleLabels={roleLabels}
        />
      </section>
    </main>
  );
}

function getValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function getRoleLabels(isAdmin: boolean, roleCodes: readonly string[], canApprove: boolean) {
  const labels = new Set<string>(["Requester"]);

  if (isAdmin) labels.add("Admin");
  if (canApprove) labels.add("Approver");
  if (hasDispatcherRoleCode(roleCodes)) labels.add("Dispatcher");
  if (hasTechnicianRoleCode(roleCodes)) labels.add("Technician");

  return Array.from(labels);
}

import {
  Files,
  House,
  ShieldCheck,
  Stamp,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import UserAvatar from "@/components/user-avatar";

type UserIdentityRole =
  | "home"
  | "my-jr"
  | "approval"
  | "dispatcher"
  | "technician"
  | "admin";

type UserIdentityBlockProps = {
  name: string;
  username: string;
  department?: string | null;
  plantCode?: string | null;
  role: UserIdentityRole;
};

const roleConfig: Record<UserIdentityRole, { label: string; icon: LucideIcon }> = {
  home: { label: "หน้าหลัก", icon: House },
  "my-jr": { label: "เอกสารของฉัน", icon: Files },
  approval: { label: "ผู้อนุมัติ", icon: Stamp },
  dispatcher: { label: "ผู้จ่ายงาน", icon: Users },
  technician: { label: "งานช่าง", icon: Wrench },
  admin: { label: "ผู้ดูแลระบบ", icon: ShieldCheck },
};

export default function UserIdentityBlock({
  name,
  username,
  department,
  plantCode,
  role,
}: UserIdentityBlockProps) {
  const { label, icon: RoleIcon } = roleConfig[role];

  return (
    <div className="flex w-full items-center gap-3 border-t border-white/10 pt-4 lg:w-auto lg:min-w-[280px] lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
      <UserAvatar name={name} username={username} size={48} />
      <div className="min-w-0 flex-1 text-left">
        <div className="flex items-center gap-1.5 text-sm font-semibold text-red-200">
          <RoleIcon size={15} aria-hidden="true" />
          {label}
        </div>
        <div className="mt-1 truncate text-lg font-bold leading-tight text-white">
          {name || username}
        </div>
        <div className="mt-1 truncate text-sm font-medium text-slate-300">
          รหัสผู้ใช้: {username || "-"}
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold text-slate-200">
            {department || "ไม่ระบุหน่วยงาน"}
          </span>
          <span className="rounded-full bg-[#7f1d1d]/60 px-2.5 py-1 text-xs font-bold text-red-100">
            Plant {plantCode || "-"}
          </span>
        </div>
      </div>
    </div>
  );
}

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import AppSidebar from "@/components/app-sidebar";
import UserAvatar from "@/components/user-avatar";
import { prisma } from "@/lib/db";
import { isAdminUser } from "@/lib/roles";
import { verifySessionToken } from "@/lib/session";
import { MailCheck, Send } from "lucide-react";

type MailTestPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

type JrOptionRow = {
  jr_req_id: string;
  jr_req_no: string;
  jr_req_emp_name: string | null;
  jr_req_status: string | null;
  jr_req_cr_dt: string;
};

export default async function MailTestPage({ searchParams }: MailTestPageProps) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) redirect("/login");

  const user = await verifySessionToken(token);

  if (!(await isAdminUser(user))) {
    redirect("/main");
  }

  const params = (await searchParams) ?? {};
  const sent = getValue(params.sent) === "1";
  const error = getValue(params.error);
  const jrRows = await getRecentJrRows();

  return (
    <main className="flex min-h-screen bg-[#0f1115] text-[#111827]">
      <AppSidebar active="admin" />

      <section className="flex-1 bg-[#f4f4f5] p-8">
        <header className="mb-6 flex items-center justify-between rounded-xl border border-slate-200 bg-[#181b22] p-5 shadow-xl">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-red-300">
              Admin
            </p>
            <h1 className="mt-1 text-2xl font-bold text-white">Mail Test</h1>
            <p className="text-sm text-slate-400">
              ส่งเมลทดสอบจาก JR เดิม โดยไม่เปลี่ยนสถานะเอกสาร
            </p>
          </div>

          <div className="flex items-center gap-4">
            <UserAvatar
              name={user.name as string}
              username={user.username as string}
              size={56}
            />
            <div className="min-w-[190px] text-right">
              <p className="text-base font-extrabold leading-tight text-white">{user.name as string}</p>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-300">{user.username as string}</p>
              <div className="mt-2 flex flex-wrap justify-end gap-1.5">
                <span className="rounded-full border border-white/10 bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-slate-200">
                  {user.department || "No department"}
                </span>
                <span className="rounded-full border border-red-400/20 bg-[#7f1d1d]/35 px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.08em] text-red-100">
                  Plant: {user.plantCode || "-"}
                </span>
              </div>
            </div>
          </div>
        </header>

        {sent ? (
          <div className="mb-6 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-semibold text-green-800">
            ส่งเมลทดสอบเรียบร้อยแล้ว
          </div>
        ) : null}
        {error ? (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
            ส่งเมลทดสอบไม่สำเร็จ: {error}
          </div>
        ) : null}

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#7f1d1d] text-white">
              <MailCheck size={22} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-[#111827]">
                ส่งเมลทดสอบจาก JR ที่มีอยู่
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                ใช้สำหรับดู template เมลใน Ethereal/SMTP เท่านั้น ไม่ออกเลขใหม่และไม่แก้สถานะ
              </p>
            </div>
          </div>

          <form action="/api/admin/mail-test" method="post" className="grid gap-4 md:grid-cols-[1fr_auto]">
            <label>
              <span className="mb-1 block text-sm font-semibold text-slate-600">
                เลือก JR
              </span>
              <select
                name="jrId"
                required
                className="h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-[#111827] outline-none focus:border-[#7f1d1d]"
              >
                <option value="">เลือกเอกสาร JR</option>
                {jrRows.map((jr) => (
                  <option key={jr.jr_req_id} value={jr.jr_req_id}>
                    {jr.jr_req_no} / {jr.jr_req_emp_name || "-"} / {jr.jr_req_status || "-"} / {jr.jr_req_cr_dt}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-end">
              <button className="flex h-11 items-center gap-2 rounded-md bg-[#7f1d1d] px-5 text-sm font-bold text-white shadow-md hover:bg-[#991b1b]">
                <Send size={16} />
                ส่งเมลทดสอบ
              </button>
            </div>
          </form>
        </section>
      </section>
    </main>
  );
}

async function getRecentJrRows() {
  return await prisma.$queryRaw<JrOptionRow[]>`
    SELECT TOP (50)
      CONVERT(varchar(30), jr_req_id) AS jr_req_id,
      jr_req_no,
      jr_req_emp_name,
      jr_req_status,
      CONVERT(varchar(16), jr_req_cr_dt, 120) AS jr_req_cr_dt
    FROM dbo.jr_req
    ORDER BY jr_req_cr_dt DESC, jr_req_id DESC
  `;
}

function getValue(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }

  return value ?? "";
}

import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import AppSidebar from "@/components/app-sidebar";
import SubmitConfirmButton from "@/components/submit-confirm-button";
import UserAvatar from "@/components/user-avatar";
import { canAlwaysViewApprovalQueue, getPendingApprovalsForViewer } from "@/lib/jr-approval";
import { verifySessionToken } from "@/lib/session";
import { CheckCircle2, Eye, LogOut, RotateCcw, Stamp, XCircle } from "lucide-react";

export default async function ApprovalJrPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) redirect("/login");

  const user = await verifySessionToken(token);
  const approvals = await getPendingApprovalsForViewer(user);
  const canViewApproval = canAlwaysViewApprovalQueue(user);

  if (approvals.length === 0 && !canViewApproval) {
    redirect("/main");
  }

  return (
    <main className="flex min-h-screen bg-[#0f1115] text-[#111827]">
      <AppSidebar active="approval" />

      <section className="flex-1 bg-[#f4f4f5] p-8">
        <header className="mb-6 flex items-center justify-between rounded-xl border border-slate-200 bg-[#181b22] p-5 shadow-xl">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-red-300">
              Approval
            </p>
            <h1 className="mt-1 text-2xl font-bold text-white">รออนุมัติ</h1>
            <p className="text-sm text-slate-400">
              เอกสาร JR ที่ถึงลำดับอนุมัติของคุณแล้ว
            </p>
          </div>

          <div className="flex items-center gap-4">
            <UserAvatar name={user.name as string} username={user.username as string} />
            <div className="text-right">
              <p className="text-sm font-bold uppercase tracking-wide text-white">
                {user.username as string}
              </p>
              <p className="text-xs font-medium text-slate-300">{user.name as string}</p>
              <p className="mt-0.5 text-[13px] font-semibold leading-4 text-slate-400">
                {user.department || "No department"}
              </p>
            </div>
            <form action="/api/logout" method="post">
              <button className="flex items-center gap-2 rounded-md bg-[#7f1d1d] px-4 py-2 text-sm text-white shadow-md hover:bg-[#991b1b]">
                <LogOut size={16} />
                Logout
              </button>
            </form>
          </div>
        </header>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#7f1d1d] text-white">
                <Stamp size={22} />
              </div>
              <div>
                <h2 className="text-xl font-bold text-[#111827]">รายการที่ต้องอนุมัติ</h2>
                <p className="mt-1 text-sm text-slate-500">
                  ทั้งหมด {approvals.length} รายการ
                </p>
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200">
            <div className="grid grid-cols-[150px_150px_1fr_130px_90px_310px] bg-[#181b22] px-4 py-3 text-xs font-bold text-white">
              <div>JR No.</div>
              <div>วันที่สร้าง</div>
              <div>ผู้แจ้งงาน</div>
              <div>ประเภทงาน</div>
              <div>Step</div>
              <div className="text-center">Action</div>
            </div>

            {approvals.length > 0 ? (
              approvals.map((approval) => (
                <article
                  key={`${approval.jr_req_id}-${approval.jr_appr_seq}`}
                  className="grid grid-cols-[150px_150px_1fr_130px_90px_310px] items-center border-t border-slate-200 px-4 py-3 text-sm"
                >
                  <div className="font-bold text-[#7f1d1d]">{approval.jr_req_no}</div>
                  <div className="font-semibold text-slate-600">{approval.jr_req_date}</div>
                  <div className="min-w-0">
                    <div className="truncate font-bold text-[#111827]">
                      {approval.jr_req_emp_no || "-"} {approval.jr_req_emp_name || ""}
                    </div>
                    <div className="truncate text-xs text-slate-500">
                      {approval.jr_req_dept || "-"} / {approval.jr_req_mc_code || "-"}
                    </div>
                  </div>
                  <div className="truncate font-semibold text-slate-700">
                    {approval.jr_req_work_type || "-"}
                  </div>
                  <div>
                    <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                      Step {approval.jr_appr_seq}
                    </span>
                  </div>
                  <div className="flex flex-wrap justify-center gap-2">
                    <Link
                      href={`/preview-jr?jrId=${encodeURIComponent(approval.jr_req_id)}`}
                      className="flex h-9 items-center gap-2 rounded-md bg-[#7f1d1d] px-3 text-xs font-bold text-white shadow-md hover:bg-[#991b1b]"
                    >
                      <Eye size={14} />
                      View
                    </Link>
                    <ApprovalTokenButton
                      jrId={approval.jr_req_id}
                      action="APPROVED"
                      label="Approve"
                      title="ยืนยันการอนุมัติ"
                      message="ต้องการเปิดหน้า Approve เพื่อกรอกความคิดเห็นก่อนยืนยันอนุมัติใช่หรือไม่?"
                      icon={<CheckCircle2 size={14} />}
                      className="flex h-9 items-center gap-1.5 rounded-md bg-green-600 px-3 text-xs font-bold text-white shadow-md hover:bg-green-700"
                    />
                    <ApprovalTokenButton
                      jrId={approval.jr_req_id}
                      action="REVISE"
                      label="Revise"
                      title="ยืนยันการส่งกลับแก้ไข"
                      message="ต้องการเปิดหน้า Revise เพื่อกรอกเหตุผลส่งกลับแก้ไขใช่หรือไม่?"
                      icon={<RotateCcw size={14} />}
                      className="flex h-9 items-center gap-1.5 rounded-md bg-amber-500 px-3 text-xs font-bold text-white shadow-md hover:bg-amber-600"
                    />
                    <ApprovalTokenButton
                      jrId={approval.jr_req_id}
                      action="REJECTED"
                      label="Reject"
                      title="ยืนยันการไม่อนุมัติ"
                      message="ต้องการเปิดหน้า Reject เพื่อกรอกเหตุผลไม่อนุมัติใช่หรือไม่?"
                      icon={<XCircle size={14} />}
                      className="flex h-9 items-center gap-1.5 rounded-md bg-[#111827] px-3 text-xs font-bold text-white shadow-md hover:bg-black"
                    />
                  </div>
                </article>
              ))
            ) : (
              <div className="border-t border-slate-200 px-4 py-10 text-center text-sm font-semibold text-slate-500">
                ยังไม่มีเอกสารที่ถึงลำดับอนุมัติของคุณ
              </div>
            )}
          </div>
        </section>
      </section>
    </main>
  );
}

function ApprovalTokenButton({
  jrId,
  action,
  label,
  title,
  message,
  icon,
  className,
}: {
  jrId: string;
  action: "APPROVED" | "REVISE" | "REJECTED";
  label: string;
  title: string;
  message: string;
  icon: React.ReactNode;
  className: string;
}) {
  return (
    <form action="/api/jr-approval-link" method="post">
      <input type="hidden" name="jrId" value={jrId} />
      <input type="hidden" name="action" value={action} />
      <SubmitConfirmButton
        title={title}
        message={message}
        confirmLabel={label}
        icon={icon}
        className={className}
      >
        {label}
      </SubmitConfirmButton>
    </form>
  );
}

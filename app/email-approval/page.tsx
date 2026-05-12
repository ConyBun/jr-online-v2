import Link from "next/link";
import { redirect } from "next/navigation";
import { getApprovalToken } from "@/lib/jr-approval-token";

type EmailApprovalPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function EmailApprovalPage({ searchParams }: EmailApprovalPageProps) {
  const params = (await searchParams) ?? {};
  const token = getValue(params.token);
  const error = getValue(params.error);
  const tokenRow = token ? await getApprovalToken(token) : null;

  if (!tokenRow) {
    redirect("/email-approval/result?status=invalid");
  }

  if (tokenRow.jr_tok_action === "APPROVED") {
    redirect(`/api/email-approval?token=${encodeURIComponent(token)}`);
  }

  const actionLabel = tokenRow.jr_tok_action === "REVISE" ? "Revise" : "Reject";
  const actionThai = tokenRow.jr_tok_action === "REVISE" ? "ส่งกลับแก้ไข" : "ไม่อนุมัติ";
  const actionClass =
    tokenRow.jr_tok_action === "REVISE"
      ? "bg-amber-500 hover:bg-amber-600"
      : "bg-[#7f1d1d] hover:bg-[#991b1b]";

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0f1115] px-6 py-10 text-[#111827]">
      <section className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="border-b border-slate-200 pb-4">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#7f1d1d]">
            JR Online Email Approval
          </p>
          <h1 className="mt-2 text-2xl font-bold text-[#111827]">
            {actionLabel} JR {tokenRow.jr_req_no}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            ผู้อนุมัติลำดับ {tokenRow.jr_appr_seq}: {tokenRow.jr_appr_emp_no} {tokenRow.jr_appr_name}
          </p>
        </div>

        {error === "remark" ? (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
            กรุณาใส่เหตุผลก่อนยืนยัน
          </div>
        ) : null}

        <form action="/api/email-approval" method="post" className="mt-5 space-y-4">
          <input type="hidden" name="token" value={token} />
          <div>
            <label className="block text-sm font-bold text-[#111827]">
              เหตุผลสำหรับการ{actionThai}
            </label>
            <textarea
              name="remark"
              required
              rows={5}
              className="mt-2 w-full resize-none rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-[#7f1d1d] focus:bg-white"
              placeholder="กรุณาระบุเหตุผล"
            />
          </div>
          <div className="flex flex-wrap justify-end gap-3">
            <Link
              href={`/preview-jr?jrId=${encodeURIComponent(tokenRow.jr_tok_req_id)}`}
              className="flex h-11 items-center rounded-md border border-slate-300 bg-white px-5 text-sm font-bold text-[#111827] hover:bg-slate-100"
            >
              เปิดดูเอกสาร
            </Link>
            <button
              className={`h-11 rounded-md px-5 text-sm font-bold text-white shadow-md ${actionClass}`}
            >
              ยืนยัน {actionLabel}
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}

function getValue(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }

  return value ?? "";
}

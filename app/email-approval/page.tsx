import Link from "next/link";
import { redirect } from "next/navigation";
import { getApprovalAction } from "@/lib/jr-approval";
import { getApprovalToken, getApprovalTokenState } from "@/lib/jr-approval-token";
import { withAppBasePath } from "@/lib/app-paths";
import FormSubmitButton from "@/components/form-submit-button";
import FormSpeechTextarea from "@/components/form-speech-textarea";

type EmailApprovalPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function EmailApprovalPage({
  searchParams,
}: EmailApprovalPageProps) {
  const params = (await searchParams) ?? {};
  const token = getValue(params.token);
  const action = getApprovalAction(getValue(params.action));
  const error = getValue(params.error);
  const returnTo = normalizeReturnTo(getValue(params.returnTo));
  const tokenRow = token ? await getApprovalToken(token) : null;

  if (!tokenRow) {
    const tokenState = token ? await getApprovalTokenState(token) : null;

    if (tokenState && isAlreadyProcessedToken(tokenState)) {
      redirect(
        withAppBasePath(
          `/email-approval/result?status=processed&jrNo=${encodeURIComponent(tokenState.jr_tok_req_no || "")}`,
        ),
      );
    }

    redirect(withAppBasePath("/email-approval/result?status=invalid"));
  }

  const approvalAction = action || tokenRow.jr_tok_action;
  const actionLabel =
    approvalAction === "APPROVED"
      ? "Approve"
      : approvalAction === "REVISE"
        ? "Revise"
        : "Reject";
  const actionThai =
    approvalAction === "APPROVED"
      ? "อนุมัติ"
      : approvalAction === "REVISE"
        ? "ส่งกลับแก้ไข"
        : "ไม่อนุมัติ";
  const actionClass =
    approvalAction === "APPROVED"
      ? "bg-green-600 hover:bg-green-700"
      : approvalAction === "REVISE"
        ? "bg-amber-500 hover:bg-amber-600"
        : "bg-[#7f1d1d] hover:bg-[#991b1b]";
  const remarkRequired = approvalAction !== "APPROVED";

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
            ผู้อนุมัติลำดับ {tokenRow.jr_appr_seq}:
            {formatPersonDisplay(tokenRow.jr_appr_name, tokenRow.jr_appr_emp_no)}
          </p>
        </div>

        {error === "remark" ? (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
            กรุณาใส่เหตุผลก่อนยืนยัน Revise / Reject
          </div>
        ) : null}

        <form action={withAppBasePath("/api/email-approval")} method="post" className="mt-5 space-y-4">
          <input type="hidden" name="token" value={token} />
          <input type="hidden" name="action" value={approvalAction} />
          <input type="hidden" name="returnTo" value={returnTo} />
          <div>
            <label className="block text-sm font-bold text-[#111827]">
              เหตุผลสำหรับการ{actionThai}
              {!remarkRequired ? (
                <span className="ml-2 text-xs font-semibold text-slate-500">
                  (ไม่บังคับ)
                </span>
              ) : null}
            </label>
            <FormSpeechTextarea
              name="remark"
              required={remarkRequired}
              rows={5}
              className="w-full resize-none rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-[#7f1d1d] focus:bg-white"
              placeholder={
                remarkRequired
                  ? "กรุณาระบุเหตุผล"
                  : "ระบุความคิดเห็นเพิ่มเติมได้ถ้ามี"
              }
            />
          </div>
          <div className="flex flex-wrap justify-end gap-3">
            {returnTo ? (
              <Link
                href={returnTo}
                className="flex h-11 items-center rounded-md border border-slate-300 bg-white px-5 text-sm font-bold text-[#111827] hover:bg-slate-100"
              >
                ย้อนกลับรออนุมัติ
              </Link>
            ) : null}
            <Link
              href={withAppBasePath(`/preview-jr?jrId=${encodeURIComponent(tokenRow.jr_tok_req_id)}`)}
              className="flex h-11 items-center rounded-md border border-slate-300 bg-white px-5 text-sm font-bold text-[#111827] hover:bg-slate-100"
            >
              เปิดดูเอกสาร
            </Link>
            <FormSubmitButton
              className={`h-11 rounded-md px-5 text-sm font-bold text-white shadow-md ${actionClass}`}
            >
              ยืนยัน {actionLabel}
            </FormSubmitButton>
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

function formatPersonDisplay(
  name: string | null | undefined,
  fallback: string | null | undefined = "",
) {
  const cleanName = name?.trim();
  if (cleanName) return cleanName;

  return fallback?.trim() || "-";
}

function normalizeReturnTo(value: string) {
  if (value === "/approval-jr") {
    return value;
  }

  return "";
}

function isAlreadyProcessedToken(tokenState: Awaited<ReturnType<typeof getApprovalTokenState>>) {
  if (!tokenState) return false;

  return Boolean(
    tokenState.jr_tok_used_dt ||
      tokenState.jr_tok_status === "USED" ||
      tokenState.jr_req_status !== "WAIT_APPROVE" ||
      tokenState.jr_appr_status !== "WAIT",
  );
}

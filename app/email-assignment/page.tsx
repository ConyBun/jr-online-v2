import Link from "next/link";
import { redirect } from "next/navigation";
import { getAssignmentToken } from "@/lib/jr-assignment-token";
import { withAppBasePath } from "@/lib/app-paths";
import FormSubmitButton from "@/components/form-submit-button";
import FormSpeechTextarea from "@/components/form-speech-textarea";

type EmailAssignmentPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function EmailAssignmentPage({
  searchParams,
}: EmailAssignmentPageProps) {
  const params = (await searchParams) ?? {};
  const token = getValue(params.token);
  const action = normalizeAction(getValue(params.action));
  const error = getValue(params.error);
  const tokenRow = token ? await getAssignmentToken(token) : null;

  if (!tokenRow) {
    redirect("/email-assignment/result?status=invalid");
  }

  const isAccept = action === "ACCEPT";
  const actionLabel = isAccept ? "Accept Job" : "Reject Job";

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0f1115] px-6 py-10 text-[#111827]">
      <section className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="border-b border-slate-200 pb-4">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#7f1d1d]">
            JR Online Email Assignment
          </p>
          <h1 className="mt-2 text-2xl font-bold text-[#111827]">
            {actionLabel} JR {tokenRow.jr_atok_req_no}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            หน่วยงาน {tokenRow.jr_asg_unit || "-"}: {tokenRow.jr_asg_emp_no}{" "}
            {tokenRow.jr_asg_emp_name}
          </p>
        </div>

        {error === "remark" ? (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
            กรุณาระบุเหตุผลก่อนยืนยันไม่รับงาน
          </div>
        ) : null}

        <form action={withAppBasePath("/api/email-assignment")} method="post" className="mt-5 space-y-4">
          <input type="hidden" name="token" value={token} />
          <input type="hidden" name="action" value={action} />
          {isAccept ? (
            <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-4 text-sm font-semibold text-green-800">
              กรุณายืนยันการรับงานนี้ เมื่อยืนยันแล้วระบบจะบันทึกใบ JR ลงใน CMMS
            </div>
          ) : (
            <div>
              <label className="block text-sm font-bold text-[#111827]">
                เหตุผลที่ไม่รับงาน
              </label>
              <FormSpeechTextarea
                name="remark"
                required
                rows={5}
                className="w-full resize-none rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-[#7f1d1d] focus:bg-white"
                placeholder="กรุณาระบุเหตุผล"
              />
            </div>
          )}
          <div className="flex flex-wrap justify-end gap-3">
            <Link
              href={`/preview-jr?jrId=${encodeURIComponent(tokenRow.jr_atok_req_id)}`}
              className="flex h-11 items-center rounded-md border border-slate-300 bg-white px-5 text-sm font-bold text-[#111827] hover:bg-slate-100"
            >
              เปิดดูเอกสาร
            </Link>
            <FormSubmitButton
              className={`h-11 rounded-md px-5 text-sm font-bold text-white shadow-md ${
                isAccept ? "bg-green-600 hover:bg-green-700" : "bg-[#7f1d1d] hover:bg-[#991b1b]"
              }`}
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

function normalizeAction(value: string) {
  return value === "REJECT" ? "REJECT" : "ACCEPT";
}

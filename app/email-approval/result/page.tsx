import Link from "next/link";

type EmailApprovalResultPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

const resultText: Record<string, { title: string; detail: string; color: string }> = {
  approved: {
    title: "อนุมัติเรียบร้อยแล้ว",
    detail: "ท่านได้ทำการอนุมัติเอกสารนี้เรียบร้อยแล้วหากต้องการดูเอกสาร สามารถคลิกที่ปุ่มด้านล่างเพื่อเข้าสู่ระบบและดูรายละเอียดได้",
    color: "text-green-700",
  },
  revise: {
    title: "ส่งกลับแก้ไขเรียบร้อยแล้ว",
    detail: "ระบบบันทึกเหตุผลและเปลี่ยนสถานะเอกสารแล้ว",
    color: "text-amber-700",
  },
  rejected: {
    title: "Reject เรียบร้อยแล้ว",
    detail: "ระบบบันทึกเหตุผลและปิดขั้นตอนอนุมัติแล้ว",
    color: "text-red-700",
  },
  invalid: {
    title: "ท่านได้ทำการอนุมัติเอกสารนี้ไปแล้ว",
    detail: "หากท่านต้องการดูเอกสาร สามารถคลิกที่ปุ่มด้านล่างเพื่อเข้าสู่ระบบและดูรายละเอียดได้",
    color: "text-red-700",
  },
  failed: {
    title: "ดำเนินการไม่สำเร็จ",
    detail: "ระบบไม่สามารถบันทึกผลอนุมัติได้",
    color: "text-red-700",
  },
};

export default async function EmailApprovalResultPage({
  searchParams,
}: EmailApprovalResultPageProps) {
  const params = (await searchParams) ?? {};
  const status = getValue(params.status);
  const jrNo = getValue(params.jrNo);
  const message = getValue(params.message);
  const returnTo = normalizeReturnTo(getValue(params.returnTo));
  const result = resultText[status] ?? resultText.failed;

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0f1115] px-6 py-10 text-[#111827]">
      <section className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-2xl">
        <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#7f1d1d]">
          JR Online
        </p>
        <h1 className={`mt-3 text-2xl font-bold ${result.color}`}>
          {result.title}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          {message || result.detail}
        </p>
        {jrNo ? (
          <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-lg font-bold text-[#111827]">
            JR No. {jrNo}
          </div>
        ) : null}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {returnTo ? (
            <Link
              href={returnTo}
              className="inline-flex h-11 items-center rounded-md bg-[#7f1d1d] px-5 text-sm font-bold text-white hover:bg-[#991b1b]"
            >
              กลับไปรออนุมัติ
            </Link>
          ) : null}
          <Link
            href="/login"
            className="inline-flex h-11 items-center rounded-md bg-[#111827] px-5 text-sm font-bold text-white hover:bg-black"
          >
            เข้า JR Online
          </Link>
        </div>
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

function normalizeReturnTo(value: string) {
  if (value === "/approval-jr") {
    return value;
  }

  return "";
}

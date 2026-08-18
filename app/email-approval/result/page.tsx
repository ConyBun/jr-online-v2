import Link from "next/link";
import { withAppBasePath } from "@/lib/app-paths";

type EmailApprovalResultPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

const resultText: Record<string, { title: string; detail: string; color: string }> = {
  approved: {
    title: "อนุมัติเรียบร้อยแล้ว",
    detail:
      "ระบบบันทึกผลการอนุมัติเอกสารนี้เรียบร้อยแล้ว หากต้องการดูเอกสารเพิ่มเติมสามารถเข้าสู่ระบบ JR Online ได้",
    color: "text-green-700",
  },
  revise: {
    title: "ส่งกลับแก้ไขเรียบร้อยแล้ว",
    detail: "ระบบบันทึกเหตุผลและเปลี่ยนสถานะเอกสารเรียบร้อยแล้ว",
    color: "text-amber-700",
  },
  rejected: {
    title: "Reject เรียบร้อยแล้ว",
    detail: "ระบบบันทึกเหตุผลและปิดขั้นตอนอนุมัติเรียบร้อยแล้ว",
    color: "text-red-700",
  },
  invalid: {
    title: "ลิงก์นี้ถูกใช้งานแล้วหรือไม่ถูกต้อง",
    detail: "หากต้องการดูเอกสาร กรุณาเข้าสู่ระบบ JR Online เพื่อตรวจสอบรายการอีกครั้ง",
    color: "text-red-700",
  },
  processed: {
    title: "เอกสารนี้ดำเนินการไปแล้ว",
    detail:
      "ลิงก์อนุมัตินี้ไม่สามารถใช้งานซ้ำได้ เนื่องจากเอกสารถูกอนุมัติ ส่งกลับแก้ไข หรือเปลี่ยนสถานะไปแล้ว",
    color: "text-green-700",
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
          <Link
            href={withAppBasePath("/main")}
            className="inline-flex h-11 items-center rounded-md bg-green-600 px-8 text-sm font-bold text-white hover:bg-green-700"
          >
            กลับหน้าเมน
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

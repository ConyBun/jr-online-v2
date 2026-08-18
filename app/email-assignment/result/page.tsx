import Link from "next/link";
import { withAppBasePath } from "@/lib/app-paths";

const CMMS_URL =
  process.env.CMMS_BASE_URL?.trim() ||
  process.env.NEXT_PUBLIC_CMMS_BASE_URL?.trim() ||
  "https://smartappce03.scgceramics.com/cmmsadmin2025/";

type EmailAssignmentResultPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

const resultText: Record<
  string,
  {
    title: string;
    detail: string;
    color: string;
  }
> = {
  accepted: {
    title: "รับงานเรียบร้อยแล้ว",
    detail: "ท่านได้รับงานเรียบร้อย ใบ JR ได้บันทึกลงใน CMMS แล้ว",
    color: "text-green-700",
  },
  rejected: {
    title: "ไม่รับงานเรียบร้อยแล้ว",
    detail:
      "ระบบบันทึกเหตุผลการไม่รับงานและแจ้งผู้เกี่ยวข้องเรียบร้อยแล้ว",
    color: "text-red-700",
  },
  invalid: {
    title: "ลิงก์นี้ถูกใช้งานแล้วหรือไม่ถูกต้อง",
    detail:
      "กรุณาเข้าสู่ระบบ JR Online เพื่อตรวจสอบสถานะงานล่าสุดอีกครั้ง",
    color: "text-red-700",
  },
  failed: {
    title: "ดำเนินการไม่สำเร็จ",
    detail: "ระบบไม่สามารถบันทึกผลการรับงานได้",
    color: "text-red-700",
  },
};

export default async function EmailAssignmentResultPage({
  searchParams,
}: EmailAssignmentResultPageProps) {
  const params = (await searchParams) ?? {};
  const status = getValue(params.status);
  const jrNo = getValue(params.jrNo);
  const message = getValue(params.message);
  const cmmsSyncFailed = getValue(params.cmmsSync) === "failed";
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

        {cmmsSyncFailed ? (
          <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-left text-sm font-semibold leading-6 text-amber-900">
            รับงานใน JR Online แล้ว แต่ระบบยังส่งข้อมูลไป CMMS ไม่สำเร็จ กรุณาแจ้ง Admin/IT ตรวจสอบ
          </div>
        ) : null}

        {jrNo ? (
          <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-lg font-bold text-[#111827]">
            JR No. {jrNo}
          </div>
        ) : null}

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {status === "accepted" && !cmmsSyncFailed ? (
            <Link
              href={CMMS_URL}
              className="inline-flex h-11 items-center rounded-md bg-[#111827] px-6 text-sm font-bold text-white hover:bg-black"
            >
              Open CMMS
            </Link>
          ) : null}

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

import { cookies } from "next/headers";
import { unstable_noStore as noStore } from "next/cache";
import { redirect } from "next/navigation";
import AppSidebar from "@/components/app-sidebar";
import AttachmentPicker from "@/components/attachment-picker";
import CancelConfirmLink from "@/components/cancel-confirm-link";
import CapexBudgetField from "@/components/capex-budget-field";
import CcRecipientLookup, {
  type CcRecipient,
} from "@/components/cc-recipient-lookup";
import CostElementLookup from "@/components/cost-element-lookup";
import DateInputField from "@/components/date-input-field";
import EmployeeRequesterLookup from "@/components/employee-requester-lookup";
import JrSubmitReadiness from "@/components/jr-submit-readiness";
import JrFormChangeStatus from "@/components/jr-form-change-status";
import SubmitConfirmButton from "@/components/submit-confirm-button";
import SuccessNoticeModal from "@/components/success-notice-modal";
import WorkTypeApprovalRule from "@/components/work-type-approval-rule";
import WorkDetailDictationField from "@/components/work-detail-dictation-field";
import { emptyJrDraftData, getJrDraft } from "@/lib/jr-draft";
import { getTodayJrNoPreview } from "@/lib/jr-number";
import { getRevisableJrRequest } from "@/lib/jr-request";
import MachineLookup from "@/components/machine-lookup";
import ProblemLookup from "@/components/problem-lookup";
import RankingSelectGate from "@/components/ranking-select-gate";
import RequesterCostCenterField from "@/components/requester-cost-center-field";
import Image from "next/image";
import { verifySessionToken } from "@/lib/session";
import { prisma } from "@/lib/db";
import {
  CheckCircle2,
  ClipboardList,
  FileUp,
  RotateCcw,
  Save,
  Send,
  Trash2,
} from "lucide-react";
import { withAppBasePath } from "@/lib/app-paths";

export const dynamic = "force-dynamic";

const workTypes = [
  "Repair งานแจ้งซ่อมทั่วไป",
  "งาน Breakdown",
  "CAPEX งานงบประมาณ",
  "งานเร่งด่วน",
  "งานความปลอดภัย",
  "อื่นๆ",
];

const rankingOptions = [
  { value: "B1", label: "B1=ภายในวันที่รับ" },
  { value: "B2", label: "B2=ภายใน 2 วัน" },
  { value: "P1", label: "P1=ภายใน 15 วัน" },
  { value: "P2", label: "P2=ภายใน 30 วัน" },
  { value: "P3", label: "P3=ภายใน 90 วัน" },
  { value: "E1", label: "E1=ภายใน 120 วัน" },
  { value: "E2", label: "E2=ภายใน 180 วัน" },
];

type CreateJrPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

type ReviseReason = {
  actorNo: string | null;
  actorName: string | null;
  actionAt: string | null;
  remark: string | null;
};

export default async function CreateJrPage({
  searchParams,
}: CreateJrPageProps) {
  noStore();
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) redirect("/login");

  const user = await verifySessionToken(token);
  const params = (await searchParams) ?? {};
  const draftId = getValue(params.draftId);
  const jrId = getValue(params.jrId);
  const saved = getValue(params.saved) === "1";
  const recalled = getValue(params.recalled) === "1";
  const saveError = getValue(params.error);
  const isEditDraft = Boolean(draftId);
  const isEditRevise = Boolean(jrId);
  const isSubmitMode = isEditDraft || isEditRevise;
  const draft = draftId ? await getJrDraft(draftId, user) : null;
  const revisableJr = jrId ? await getRevisableJrRequest(jrId, user) : null;
  const reviseReason = revisableJr ? await getLatestReviseReason(jrId) : null;

  if (draftId && (!draft || draft.status !== "ACTIVE")) {
    redirect("/my-jr");
  }

  if (jrId && !revisableJr) {
    redirect("/my-jr");
  }

  const draftData = revisableJr?.data ?? draft?.data ?? emptyJrDraftData();
  const currentJrNo = revisableJr?.jrNo ?? getTodayJrNoPreview(user.plantCode);
  const currentEmployeeWhere = {
    OR: [
      { emp_person_num: user.id },
      { emp_scg_emp_id: user.id },
      { emp_user_id: user.id },
      ...(user.username ? [{ emp_user_id: user.username }] : []),
      ...(user.email ? [{ emp_email_bus: user.email }] : []),
    ],
  };
  const [manager, currentEmployee] = await Promise.all([
    prisma.emp_mstr.findFirst({
      where: currentEmployeeWhere,
      select: {
        emp_manager_per_num: true,
        emp_manager_name: true,
        emp_manager_user_id: true,
        emp_manager_email: true,
      },
    }),
    prisma.emp_mstr.findFirst({
      where: currentEmployeeWhere,
      select: {
        emp_en_div: true,
        emp_th_div: true,
        emp_en_dept: true,
        emp_th_dept: true,
        emp_en_sec: true,
        emp_th_sec: true,
        emp_cc_code: true,
      },
    }),
  ]);
  const currentEmployeeDepartment = currentEmployee
    ? getEmployeeDepartment(currentEmployee)
    : user.department;
  const managerEmployee = await getManagerEmployee(manager);
  const initialApprover =
    manager?.emp_manager_name ||
    manager?.emp_manager_per_num ||
    manager?.emp_manager_user_id
      ? {
          id:
            managerEmployee?.emp_scg_emp_id ||
            managerEmployee?.emp_person_num ||
            manager.emp_manager_per_num ||
            manager.emp_manager_user_id ||
            "",
          username: managerEmployee?.emp_user_id || manager.emp_manager_user_id || null,
          name:
            getEmployeeThaiName(managerEmployee) ||
            manager?.emp_manager_name ||
            manager?.emp_manager_user_id ||
            "",
          department: managerEmployee ? getEmployeeDepartment(managerEmployee) : null,
          costCenter: managerEmployee?.emp_cc_code || null,
          email: managerEmployee?.emp_email_bus || manager.emp_manager_email || null,
        }
      : null;

  return (
    <main className="flex min-h-screen bg-[#0f1115] text-[13px] text-[#111827]">
      <SuccessNoticeModal
        key={recalled ? "create-jr-recalled-open" : saved ? "create-jr-saved-open" : "create-jr-closed"}
        open={saved || recalled}
        title={recalled ? "ดึง JR กลับมาแก้ไขแล้ว" : "บันทึกเรียบร้อยแล้ว"}
        message={
          recalled
            ? "ระบบดึง JR กลับมาเป็นสถานะ Revise แล้ว และแจ้งเมลผู้เกี่ยวข้องเรียบร้อย กรุณาแก้ไขเอกสารแล้ว Submit ใหม่อีกครั้ง"
            : "ระบบบันทึกข้อมูลที่แก้ไขไว้เรียบร้อยแล้ว"
        }
      />
      <AppSidebar active="create" />

      <form
        action={isSubmitMode ? withAppBasePath("/api/jr-requests") : withAppBasePath("/api/jr-drafts")}
        method="post"
        className="jr-create-form flex-1 space-y-5 bg-[#f4f4f5] px-4 py-5 sm:px-8 sm:py-6"
      >
        <input type="hidden" name="draftId" value={draftId} />
        <input type="hidden" name="jrId" value={jrId} />
        <div className="jr-form-header flex flex-col gap-5 rounded-xl border border-slate-800 bg-[#181b22] p-4 text-white shadow-xl sm:p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="jr-form-header-summary flex min-w-0 flex-col gap-4 sm:flex-row sm:items-end">
            <ReadOnlyField
              name="jrNo"
              label="JR NO."
              value={currentJrNo}
              required
              featured
            />
            <div className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white/10 text-red-200 sm:flex">
              <ClipboardList size={19} />
            </div>
            <p className="max-w-2xl pb-1 text-[12px] font-medium leading-5 text-slate-300">
              เลข JR จะออกอัตโนมัติหลังจากบันทึกใบ JR ส่งให้นายอนุมัติ
            </p>
          </div>
          <div className="jr-form-brand flex justify-start rounded-lg bg-white px-4 py-3 shadow-sm lg:justify-end">
            <Image
              src={withAppBasePath("/logo_scg.png")}
              alt="SCG Decor"
              width={180}
              height={64}
              className="h-auto w-[180px] object-contain"
            />
          </div>
        </div>

        {isEditRevise ? <ReviseReasonNotice reason={reviseReason} /> : null}

        <JrSubmitReadiness />

        <div className="jr-form-main-grid grid gap-x-12 gap-y-4 lg:grid-cols-[1.05fr_0.95fr]">
          <section className="flex h-full flex-col gap-4">
            <FieldGroup id="jr-section-requester" title="Form JR Online">
              <div className="jr-form-two-column-grid grid grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-2">
                <div
                  className="jr-form-full-row rounded-lg sm:col-span-2"
                  data-jr-field="requesterId requesterName requesterDepartment"
                >
                  <EmployeeRequesterLookup
                    initialEmployee={{
                      id: draftData.requesterId || user.id,
                      username: user.username,
                      name: draftData.requesterName || user.name || user.username,
                      department:
                        draftData.requesterDepartment || currentEmployeeDepartment,
                      costCenter:
                        draftData.requesterCostCenter || currentEmployee?.emp_cc_code || user.costCenter,
                      email: user.email,
                    }}
                  />
                </div>
                <MachineLookup
                  initialCode={draftData.machineCode}
                  initialName={draftData.machineName}
                />
                <div className="jr-form-full-row sm:col-span-2">
                  <ProblemLookup initialCode={draftData.problemCode} />
                </div>
                <CcRecipientLookup
                  initialRecipients={parseCcRecipients(draftData.ccRecipients)}
                />
              </div>
            </FieldGroup>

            <FieldGroup id="jr-section-work-type" title="หน่วยงานผู้รับผิดชอบ" className="flex-0.5">
              <div>
                <WorkTypeApprovalRule
                  workTypes={workTypes}
                  initialApprover={initialApprover}
                  initialWorkType={draftData.workType}
                  initialTargetUnit={draftData.targetUnit}
                  initialApprovers={splitCsv(draftData.approvers)}
                  rankingSlot={
                    <RankingSelectGate
                      options={rankingOptions}
                      defaultValue={draftData.ranking}
                      initialWorkType={draftData.workType || workTypes[0]}
                      initialTargetUnit={draftData.targetUnit}
                    />
                  }
                />
              </div>
            </FieldGroup>
          </section>

          <section className="flex h-full flex-col gap-4">
            <div className="flex flex-1 flex-col gap-4">
              <FieldGroup id="jr-section-details" title="งบประมาณและรายละเอียด">
                <div className="jr-form-two-column-grid grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
                  <div className="rounded-md" data-jr-field="requestDate">
                    <DateInputField
                      name="requestDate"
                      label="วันที่ผู้ขอต้องการ"
                      defaultValue={draftData.requestDate}
                    />
                  </div>
                  <div className="rounded-md" data-jr-field="accountingCostType">
                    <AccountingCostTypeField
                      defaultValue={draftData.accountingCostType}
                    />
                  </div>

                  <RequesterCostCenterField
                    initialValue={
                      draftData.requesterCostCenter || currentEmployee?.emp_cc_code || user.costCenter
                    }
                  />
                  <CostElementLookup
                    initialCode={draftData.costElement}
                    initialName={draftData.costElementName}
                  />
                  <div className="rounded-md" data-jr-field="budgetNo">
                    <CapexBudgetField defaultValue={draftData.budgetNo} />
                  </div>
                  <div className="jr-form-grid-spacer hidden sm:block" aria-hidden="true" />
                </div>

                <div className="mt-4 rounded-md" data-jr-field="workDetail">
                  <div className="flex items-end justify-between gap-3">
                    <Label required>รายละเอียดงาน</Label>
                    <span className="text-[12px] text-slate-500">
                      (วัตถุประสงค์ / รายละเอียด / อาการ / หมายเหตุ)
                    </span>
                  </div>
                  <WorkDetailDictationField
                    name="workDetail"
                    required
                    defaultValue={draftData.workDetail}
                    placeholder={"พิมพ์รายละเอียดได้หลายบรรทัด เช่น\n1. อาการที่พบ\n2. จุดที่ต้องการให้ตรวจสอบ\n3. หมายเหตุเพิ่มเติม"}
                  />
                </div>

                <div className="mt-3 rounded-md" data-jr-field="operationStatus">
                  <Label required>Operation status</Label>
                  <div className="mt-2 flex gap-8">
                    <RadioOption
                      name="operationStatus"
                      value="Downtime"
                      label="Downtime"
                      checked={draftData.operationStatus === "Downtime"}
                    />
                    <RadioOption
                      name="operationStatus"
                      value="NO-Downtime"
                      label="NO-Downtime"
                      checked={
                        !draftData.operationStatus ||
                        draftData.operationStatus === "NO-Downtime"
                      }
                    />
                  </div>
                </div>
              </FieldGroup>

              <div id="jr-section-attachments" className="scroll-mt-28" data-jr-field="attachmentCount">
                <AttachmentPicker
                  initialAttachments={parseAttachmentMeta(
                    draftData.attachmentMeta,
                  )}
                  allowRemoveExisting={isEditRevise}
                />
              </div>
            </div>

            {saved ? (
              <div className="flex items-center gap-2 rounded-md border border-green-200 bg-green-50 px-4 py-2 text-xs font-semibold text-green-800">
                <CheckCircle2 size={16} />
                บันทึกการแก้ไข JR เรียบร้อยแล้ว
              </div>
            ) : null}

            {saveError ? (
              <div className="rounded-md border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-800">
                {saveError === "invalid_draft"
                  ? "บันทึกไม่สำเร็จ: ข้อมูล Draft ไม่ถูกต้องหรือมีขนาดใหญ่เกินไป"
                  : "บันทึกไม่สำเร็จ: กรุณาลองใหม่อีกครั้ง"}
              </div>
            ) : null}

            <div className="jr-form-actions mt-6 flex flex-wrap items-center justify-end gap-3 rounded-xl border border-slate-800 bg-[#181b22] p-3 shadow-xl">
              <JrFormChangeStatus isEditMode={isEditDraft || isEditRevise} />
              {isEditDraft || isEditRevise ? (
                <SubmitConfirmButton
                  formAction={
                    isEditRevise
                      ? withAppBasePath("/api/jr-requests/save-revise")
                      : withAppBasePath("/api/jr-drafts/save-edit")
                  }
                  formNoValidate
                  title="ยืนยันการบันทึก"
                  message="ต้องการบันทึกข้อมูลที่แก้ไขไว้ก่อน โดยยังไม่ Submit ใช่หรือไม่?"
                  confirmLabel="บันทึก"
                  icon={<Save size={16} />}
                  className="jr-form-action-button flex h-11 min-w-28 items-center justify-center gap-2 rounded-md bg-[#7f1d1d] px-4 text-xs font-semibold text-white shadow-md hover:bg-[#991b1b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-200"
                >
                  บันทึก
                </SubmitConfirmButton>
              ) : null}
              {isSubmitMode ? (
                <SubmitConfirmButton
                  title="ยืนยันการ Submit"
                  message="ต้องการ Submit JR และส่งเมลไปหาผู้อนุมัติเลยหรือไม่?"
                  confirmLabel="Submit"
                  icon={<Send size={16} />}
                  className="jr-form-action-button flex h-11 min-w-32 items-center justify-center gap-2 rounded-md bg-[#16a34a] px-4 text-xs font-semibold text-white shadow-md hover:bg-[#15803d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-200"
                  validateJrBeforeConfirm
                />
              ) : (
                <SubmitConfirmButton
                  formNoValidate
                  title="ยืนยันการบันทึก"
                  message="ต้องการบันทึกเป็น Draft เพื่อเก็บไว้ก่อนใช่หรือไม่?"
                  confirmLabel="บันทึก"
                  icon={<Save size={16} />}
                  className="jr-form-action-button flex h-11 min-w-28 items-center justify-center gap-2 rounded-md bg-[#7f1d1d] px-4 text-xs font-semibold text-white shadow-md hover:bg-[#991b1b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-200"
                >
                  บันทึก
                </SubmitConfirmButton>
              )}
              <CancelConfirmLink
                href={isSubmitMode ? "/my-jr" : "/main"}
                className="jr-form-action-button flex h-11 min-w-28 items-center justify-center gap-2 rounded-md bg-white px-4 text-xs font-bold text-[#111827] hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                ยกเลิก
              </CancelConfirmLink>
            </div>
          </section>
        </div>
      </form>
    </main>
  );
}

function ReviseReasonNotice({ reason }: { reason: ReviseReason | null }) {
  const actor = [reason?.actorNo, reason?.actorName].filter(Boolean).join(" ");
  const remark = reason?.remark?.trim();

  return (
    <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 shadow-sm">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-[#7f1d1d]">
          <RotateCcw size={20} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="text-sm font-bold text-[#7f1d1d]">
              เอกสารถูกส่งกลับให้แก้ไข
            </h2>
            {reason?.actionAt ? (
              <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
                {reason.actionAt}
              </span>
            ) : null}
          </div>
          <div className="mt-2 grid gap-2 text-[13px] text-slate-700 md:grid-cols-[220px_1fr]">
            <div>
              <span className="font-semibold text-slate-900">ผู้ส่งกลับ: </span>
              {actor || "-"}
            </div>
            <div className="rounded-lg border border-amber-200 bg-white px-3 py-2">
              <div className="mb-1 text-[11px] font-bold uppercase tracking-[0.16em] text-amber-700">
                Reason
              </div>
              <p className="whitespace-pre-wrap font-semibold text-slate-900">
                {remark || "ไม่ได้ระบุเหตุผล กรุณาตรวจสอบรายละเอียดกับผู้ส่งกลับแก้ไข"}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function FieldGroup({
  id,
  title,
  children,
  className = "",
}: {
  id?: string;
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      className={`rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 ${className}`}
    >
      <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
        <span className="h-2 w-2 rounded-full bg-[#7f1d1d]" aria-hidden="true" />
        <h2 className="text-sm font-bold text-[#111827]">{title}</h2>
      </div>
      {children}
    </section>
  );
}

function Label({
  children,
  required = false,
}: {
  children: React.ReactNode;
  required?: boolean;
}) {
  return (
    <label className="block text-[13px] font-medium leading-5 text-[#374151]">
      {children}
      {required ? <span className="text-red-600">*</span> : null}
    </label>
  );
}

function ReadOnlyField({
  name,
  label,
  value,
  required = false,
  className = "w-56",
  featured = false,
}: {
  name?: string;
  label: string;
  value: string;
  required?: boolean;
  className?: string;
  featured?: boolean;
}) {
  return (
    <div className={className}>
      {featured ? (
        <label className="block text-[13px] font-semibold leading-5 text-slate-200">
          {label}
          {required ? <span className="text-red-300">*</span> : null}
        </label>
      ) : (
        <Label required={required}>{label}</Label>
      )}
      <input
        name={name}
        value={value}
        readOnly
        className={`w-full rounded-md border px-3 text-center font-bold outline-none ${
          featured
            ? "h-11 border-[#7f1d1d] bg-[#111827] text-base tracking-wide text-white shadow-md"
            : "h-8 border-slate-300 bg-slate-100 text-xs text-slate-700"
        }`}
      />
    </div>
  );
}

function RadioOption({
  name,
  value,
  label,
  checked = false,
  required = false,
}: {
  name: string;
  value: string;
  label: string;
  checked?: boolean;
  required?: boolean;
}) {
  return (
    <label className="flex min-h-6 items-center gap-2 text-[13px] text-slate-700">
      <input
        type="radio"
        name={name}
        value={value}
        defaultChecked={checked}
        required={required}
        className="h-4 w-4 accent-[#7f1d1d]"
      />
      {label}
    </label>
  );
}

function AccountingCostTypeField({ defaultValue = "" }: { defaultValue?: string }) {
  return (
    <div>
      <Label required>ประเภทค่าใช้จ่ายทางบัญชี</Label>
      <div className="flex min-h-8 flex-wrap items-center gap-x-8 gap-y-1 rounded-sm border border-slate-300 bg-white px-3 py-1">
        <RadioOption
          name="accountingCostType"
          value="FC"
          label="FC"
          checked={defaultValue === "FC"}
          required
        />
        <RadioOption
          name="accountingCostType"
          value="VC"
          label="VC"
          checked={defaultValue === "VC"}
        />
        <RadioOption
          name="accountingCostType"
          value="CAPEX"
          label="CAPEX"
          checked={defaultValue === "CAPEX"}
        />
      </div>
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function RankingSelect({ defaultValue = "" }: { defaultValue?: string }) {
  return (
    <div className="mt-1 rounded-md border border-slate-200 bg-slate-50 p-4">
      <select
        name="ranking"
        defaultValue={defaultValue}
        required
        className="h-8 w-56 rounded-sm border border-slate-300 bg-white px-2 text-xs text-slate-700 outline-none focus:border-[#7f1d1d]"
      >
        <option value="" disabled>
          เลือก Ranking
        </option>
        {rankingOptions.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

async function getLatestReviseReason(jrId: string): Promise<ReviseReason | null> {
  const approvalRows = await prisma.$queryRaw<ReviseReason[]>`
    SELECT TOP (1)
      ap.jr_appr_emp_no AS actorNo,
      COALESCE(
        NULLIF(LTRIM(RTRIM(ap.jr_appr_name)), ''),
        NULLIF(LTRIM(RTRIM(CONCAT(
          COALESCE(actor.emp_th_firstname, actor.emp_en_firstname, ''),
          ' ',
          COALESCE(actor.emp_th_lastname, actor.emp_en_lastname, '')
        ))), '')
      ) AS actorName,
      CONVERT(varchar(16), ap.jr_appr_dt, 120) AS actionAt,
      ap.jr_appr_remark AS remark
    FROM dbo.jr_appr ap
    LEFT JOIN dbo.emp_mstr actor
      ON actor.emp_person_num = ap.jr_appr_emp_no
      OR actor.emp_scg_emp_id = ap.jr_appr_emp_no
      OR actor.emp_user_id = ap.jr_appr_emp_no
    WHERE ap.jr_appr_req_id = ${jrId}
      AND ap.jr_appr_status = ${"REVISE"}
    ORDER BY ap.jr_appr_dt DESC, ap.jr_appr_seq DESC
  `;

  if (approvalRows[0]) {
    return approvalRows[0];
  }

  const reviseActionPattern = "%REVISE%";
  const logRows = await prisma.$queryRaw<ReviseReason[]>`
    SELECT TOP (1)
      l.jr_log_by AS actorNo,
      NULLIF(LTRIM(RTRIM(CONCAT(
        COALESCE(actor.emp_th_firstname, actor.emp_en_firstname, ''),
        ' ',
        COALESCE(actor.emp_th_lastname, actor.emp_en_lastname, '')
      ))), '') AS actorName,
      CONVERT(varchar(16), l.jr_log_dt, 120) AS actionAt,
      l.jr_log_remark AS remark
    FROM dbo.jr_log l
    LEFT JOIN dbo.emp_mstr actor
      ON actor.emp_person_num = l.jr_log_by
      OR actor.emp_scg_emp_id = l.jr_log_by
      OR actor.emp_user_id = l.jr_log_by
    WHERE l.jr_log_req_id = ${jrId}
      AND l.jr_log_action LIKE ${reviseActionPattern}
    ORDER BY l.jr_log_dt DESC
  `;

  return logRows[0] ?? null;
}

function getValue(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }

  return value ?? "";
}

function parseCcRecipients(value?: string | null): CcRecipient[] {
  if (!value?.trim()) return [];

  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
      .map((item) => ({
        id: typeof item.id === "string" ? item.id : "",
        username: typeof item.username === "string" ? item.username : null,
        name: typeof item.name === "string" ? item.name : "",
        department: typeof item.department === "string" ? item.department : null,
        costCenter: typeof item.costCenter === "string" ? item.costCenter : null,
        email: typeof item.email === "string" ? item.email : null,
      }))
      .filter((item) => item.id && item.name)
      .slice(0, 20);
  } catch {
    return [];
  }
}

function splitCsv(value: string) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function getEmployeeDepartment(employee: {
  emp_en_div?: string | null;
  emp_th_div?: string | null;
  emp_en_dept?: string | null;
  emp_th_dept?: string | null;
  emp_en_sec?: string | null;
  emp_th_sec?: string | null;
}) {
  return (
    employee.emp_en_div ||
    employee.emp_th_div ||
    employee.emp_en_dept ||
    employee.emp_th_dept ||
    employee.emp_en_sec ||
    employee.emp_th_sec ||
    null
  );
}

async function getManagerEmployee(manager: {
  emp_manager_per_num?: string | null;
  emp_manager_user_id?: string | null;
  emp_manager_email?: string | null;
} | null) {
  const managerEmpNo = manager?.emp_manager_per_num?.trim();
  const managerUserId = manager?.emp_manager_user_id?.trim();
  const managerEmail = manager?.emp_manager_email?.trim();

  if (!managerEmpNo && !managerUserId && !managerEmail) {
    return null;
  }

  return await prisma.emp_mstr.findFirst({
    where: {
      OR: [
        ...(managerEmpNo
          ? [
              { emp_person_num: managerEmpNo },
              { emp_scg_emp_id: managerEmpNo },
            ]
          : []),
        ...(managerUserId ? [{ emp_user_id: managerUserId }] : []),
        ...(managerEmail ? [{ emp_email_bus: managerEmail }] : []),
      ],
    },
    select: {
      emp_person_num: true,
      emp_scg_emp_id: true,
      emp_user_id: true,
      emp_th_firstname: true,
      emp_th_lastname: true,
      emp_en_firstname: true,
      emp_en_lastname: true,
      emp_en_div: true,
      emp_th_div: true,
      emp_en_dept: true,
      emp_th_dept: true,
      emp_en_sec: true,
      emp_th_sec: true,
      emp_cc_code: true,
      emp_email_bus: true,
    },
  });
}

function getEmployeeThaiName(employee: {
  emp_th_firstname?: string | null;
  emp_th_lastname?: string | null;
  emp_en_firstname?: string | null;
  emp_en_lastname?: string | null;
} | null) {
  if (!employee) return "";

  const thaiName = `${employee.emp_th_firstname ?? ""} ${employee.emp_th_lastname ?? ""}`.trim();
  const englishName = `${employee.emp_en_firstname ?? ""} ${employee.emp_en_lastname ?? ""}`.trim();

  return thaiName || englishName;
}

function parseAttachmentMeta(value: string) {
  if (!value) return [];

  try {
    const attachments = JSON.parse(value) as Array<{
      tempId?: string;
      id?: string;
      name: string;
      type: string;
      size: number;
      source?: "temp" | "existing";
    }>;

    return attachments
      .filter((attachment) => (attachment.tempId || attachment.id) && attachment.name)
      .map((attachment) => ({
        ...attachment,
        source: attachment.source ?? (attachment.id ? "existing" : "temp"),
      }));
  } catch {
    return [];
  }
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function AttachmentBox() {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-2 flex items-center gap-2">
        <Label>ไฟล์แนบ</Label>
        <FileUp size={20} className="text-[#7f1d1d]" />
        <span className="text-[12px] text-slate-500">
          (รูปภาพประกอบ, Drawing, ใบแจ้งงานเร่งด่วน, รายละเอียด, อื่นๆ)
        </span>
      </div>
      <div className="flex items-center gap-4">
        <div className="flex h-8 flex-1 items-center justify-center rounded-sm border border-slate-300 bg-slate-50 text-slate-500 shadow-sm">
          ได้ทุก File
        </div>
        <button
          type="button"
          className="flex h-9 w-9 items-center justify-center rounded-md bg-[#7f1d1d] text-white shadow-md"
        >
          <FileUp size={19} />
        </button>
        <button
          type="button"
          className="flex h-9 w-9 items-center justify-center rounded-md bg-[#111827] text-white shadow-md"
        >
          <Trash2 size={18} />
        </button>
      </div>

      <div className="mt-3 overflow-hidden border border-slate-300">
        <div className="grid grid-cols-[42px_1fr_90px_88px_80px] bg-[#181b22] text-center text-[11px] font-semibold text-white">
          <div className="border-r border-slate-300 px-2 py-2">No.</div>
          <div className="border-r border-slate-300 px-2 py-2">ชื่อไฟล์</div>
          <div className="border-r border-slate-300 px-2 py-2">ประเภท</div>
          <div className="border-r border-slate-300 px-2 py-2">ขนาด</div>
          <div className="px-2 py-2">จัดการ</div>
        </div>
        <div className="px-3 py-4 text-center text-[11px] text-slate-500">
          ยังไม่มีไฟล์แนบ
        </div>
      </div>
    </section>
  );
}

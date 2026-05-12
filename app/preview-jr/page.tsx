import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import PrintButton from "@/components/print-button";
import { prisma } from "@/lib/db";
import { getJrDraft } from "@/lib/jr-draft";
import { getTodayJrNoPreview } from "@/lib/jr-number";
import { verifySessionToken, type SessionUser } from "@/lib/session";
import { ArrowLeftCircle, Download, Edit3, Eye, Paperclip } from "lucide-react";

type PreviewJrPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

type JrPreviewRow = {
  jr_req_id: string;
  jr_req_no: string;
  jr_req_need_dt: string | null;
  jr_req_emp_no: string | null;
  jr_req_emp_name: string | null;
  jr_req_dept: string | null;
  jr_req_cc: string | null;
  jr_req_mc_code: string | null;
  jr_req_cost_type: string | null;
  jr_req_work_type: string | null;
  jr_req_rank: string | null;
  jr_req_budget_no: string | null;
  jr_req_ac_code: string | null;
  jr_req_ac_name: string | null;
  jr_req_detail: string | null;
  jr_req_op_status: string | null;
  jr_req_cr_by: string | null;
  jr_req_status: string | null;
  jr_status_name: string | null;
};

type JrAttachmentRow = {
  jr_attach_id: string;
  jr_attach_org_name: string;
  jr_attach_type: string | null;
  jr_attach_size: string;
};

type JrApproverRow = {
  jr_appr_seq: number;
  jr_appr_emp_no: string | null;
  jr_appr_name: string | null;
  jr_appr_status: string | null;
  jr_appr_dt: string | null;
  jr_appr_remark: string | null;
};

type CurrentApprovalRow = {
  jr_appr_seq: number;
  jr_appr_emp_no: string | null;
};

const rankingLabels: Record<string, string> = {
  P1: "P1=ภายใน 15 วัน",
  P2: "P2=ภายใน 30 วัน",
  P3: "P3=ภายใน 90 วัน",
  E1: "E1=ภายใน 120 วัน",
  E2: "E2=ภายใน 180 วัน",
};

export default async function PreviewJrPage({ searchParams }: PreviewJrPageProps) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) redirect("/login");

  const user = await verifySessionToken(token);
  const params = (await searchParams) ?? {};
  const draftId = getValue(params.draftId);
  const jrId = getValue(params.jrId);
  const intent = getApprovalIntent(getValue(params.intent));
  const draft = draftId ? await getJrDraft(draftId, user) : null;
  const submitted = jrId ? await getSubmittedJr(jrId, user) : null;
  const currentApproval = jrId ? await getCurrentApproval(jrId) : null;
  const draftData = draft?.data;
  const data = submitted
    ? submitted.data
    : {
        mode: "draft",
        jrNo: draftData?.jrNo || getTodayJrNoPreview(),
        requesterId: draftData?.requesterId || "",
        requesterName: draftData?.requesterName || "",
        requesterDepartment: draftData?.requesterDepartment || "",
        requesterCostCenter: draftData?.requesterCostCenter || "",
        machineCode: draftData?.machineCode || "",
        requestDate: draftData?.requestDate || "",
        accountingCostType: draftData?.accountingCostType || "",
        budgetNo: draftData?.budgetNo || "",
        costElement: draftData?.costElement || "",
        costElementName: draftData?.costElementName || "",
        workType: draftData?.workType || "",
        attachmentNames: draftData?.attachmentNames || "",
        approvers: draftData?.approvers || "",
        ranking: draftData?.ranking || "",
        workDetail: draftData?.workDetail || "",
        operationStatus: draftData?.operationStatus || "",
        statusName: "Draft",
        preparedBy: `${user.id} / ${user.name}`,
        attachments: [],
        approverRows: [],
      };

  if ((draftId && !draft) || (jrId && !submitted)) {
    redirect("/my-jr");
  }

  const approverList = data.approvers
    .split(",")
    .map((approver) => approver.trim())
    .filter(Boolean);
  const canApprove =
    Boolean(jrId) &&
    data.statusName !== "Draft" &&
    Boolean(currentApproval) &&
    (currentApproval?.jr_appr_emp_no === user.id || user.id === "LOCAL-ADMIN");

  return (
    <main className="min-h-screen bg-[#0f1115] px-10 py-8 text-[#111827] print:bg-white print:px-0 print:py-0">
      <div className="no-print mx-auto mb-5 flex max-w-5xl items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-red-300">
            JR Online
          </p>
          <h1 className="text-2xl font-semibold text-white">
            {submitted ? "View JR Document" : "Preview Draft JR"}
          </h1>
        </div>
        <PrintButton />
      </div>

      <section className="jr-print-page mx-auto max-w-5xl rounded-xl border border-slate-300 bg-white px-8 py-7 shadow-2xl print:max-w-none print:rounded-none print:border-0 print:px-0 print:py-0 print:shadow-none">
        <div className="mb-5 grid grid-cols-[1fr_auto_1fr] items-center gap-5 border-b-2 border-[#111827] pb-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.24em] text-[#7f1d1d]">
              JR Online
            </div>
            <div className="mt-1 text-sm font-semibold text-slate-600">
              Job Request Form
            </div>
          </div>
          <h2 className="text-3xl font-bold text-[#111827]">
            {submitted ? "JR Document" : "Preview JR"}
          </h2>
          <div className="text-right text-sm">
            <div className="font-semibold text-slate-500">JR NO.</div>
            <div className="text-xl font-bold text-[#7f1d1d]">{data.jrNo}</div>
            <div className="mt-1 text-xs font-semibold text-slate-500">
              {data.statusName}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-[1fr_250px] gap-6 print:grid-cols-[1fr_210px]">
          <div className="space-y-3 text-[15px] leading-tight">
            <PreviewLine
              label="ชื่อผู้แจ้งงาน"
              value={`${data.requesterId || "-"} ${data.requesterName || ""}`.trim()}
            />
            <PreviewLine label="รหัสเครื่องจักร" value={data.machineCode} />
            <PreviewLine label="แผนก/หน่วยงาน" value={data.requesterDepartment} />
            <PreviewLine label="วันที่ผู้ขอต้องการ" value={data.requestDate} />
            <PreviewLine label="ประเภทค่าใช้จ่าย" value={data.accountingCostType} />
            <PreviewLine label="Cost Center" value={data.requesterCostCenter} />
            <PreviewLine label="เลขที่งบประมาณ" value={data.budgetNo} />
            <PreviewLine
              label="Cost Element"
              value={data.costElement}
              note={data.costElementName}
            />
            <PreviewLine label="ประเภทงาน" value={data.workType} />
            <AttachmentPreview
              attachmentNames={data.attachmentNames}
              attachments={data.attachments}
            />
            <PreviewLine label="Ranking" value={rankingLabels[data.ranking] ?? data.ranking} />
            <PreviewLine label="รายละเอียดงาน" value={data.workDetail} multiline />
            <div className="pt-4">
              <PreviewLine label="Operation status" value={data.operationStatus} />
              <PreviewLine label="ผู้บันทึก" value={data.preparedBy} mutedValue />
            </div>
            <ApproverPreview approvers={approverList} />
            <ApprovalTimeline approvers={data.approverRows} />
          </div>

          <aside className="space-y-4 rounded-lg border border-slate-300 bg-slate-50 p-4 text-sm leading-relaxed text-slate-600 print:bg-white">
            <InfoBlock title="Requester" value={data.requesterName} note={data.requesterId} />
            <InfoBlock title="Department" value={data.requesterDepartment} />
            <InfoBlock title="Cost Center" value={data.requesterCostCenter} />
            <InfoBlock title="Requested Date" value={data.requestDate} />
            <InfoBlock title="Status" value={data.statusName} />
          </aside>
        </div>

        <div className="mt-7 grid grid-cols-3 gap-4 border-t border-slate-300 pt-5 text-center text-xs text-slate-500">
          <SignatureBox title="Prepared By" value={data.preparedBy} />
          <SignatureBox title="Approved By" value={approverList[0] ?? "-"} />
          <SignatureBox title="Received By" value="-" />
        </div>
      </section>

      <div className="no-print mx-auto mt-5 flex max-w-5xl justify-end gap-4">
        {canApprove ? (
          <ApprovalActions
            jrId={jrId}
            approverSeq={currentApproval?.jr_appr_seq ?? 1}
            approverName={approverList[(currentApproval?.jr_appr_seq ?? 1) - 1] ?? ""}
            intent={intent}
          />
        ) : null}
        {draftId ? (
          <Link
            href={`/create-jr?draftId=${encodeURIComponent(draftId)}`}
            className="flex h-11 w-40 items-center justify-center gap-2 rounded-md bg-[#7f1d1d] text-sm font-semibold text-white shadow-md hover:bg-[#991b1b]"
          >
            <Edit3 size={18} />
            Edit Draft
          </Link>
        ) : null}
        <Link
          href="/my-jr"
          className="flex h-11 w-40 items-center justify-center gap-2 rounded-md bg-[#111827] text-sm font-semibold text-white shadow-md hover:bg-black"
        >
          <ArrowLeftCircle size={20} />
          กลับ My JR
        </Link>
      </div>
    </main>
  );
}

async function getCurrentApproval(jrId: string) {
  const rows = await prisma.$queryRaw<CurrentApprovalRow[]>`
    SELECT TOP (1)
      jr_appr_seq,
      jr_appr_emp_no
    FROM dbo.jr_appr ap
    JOIN dbo.jr_req r
      ON r.jr_req_id = ap.jr_appr_req_id
    WHERE ap.jr_appr_req_id = ${jrId}
      AND ap.jr_appr_status = ${"WAIT"}
      AND r.jr_req_status = ${"WAIT_APPROVE"}
    ORDER BY jr_appr_seq ASC
  `;

  return rows[0] ?? null;
}

async function getSubmittedJr(jrId: string, user: SessionUser) {
  const rows = await prisma.$queryRaw<JrPreviewRow[]>`
    SELECT TOP (1)
      CONVERT(varchar(30), r.jr_req_id) AS jr_req_id,
      r.jr_req_no,
      CONVERT(varchar(10), r.jr_req_need_dt, 23) AS jr_req_need_dt,
      r.jr_req_emp_no,
      r.jr_req_emp_name,
      r.jr_req_dept,
      r.jr_req_cc,
      r.jr_req_mc_code,
      r.jr_req_cost_type,
      r.jr_req_work_type,
      r.jr_req_rank,
      r.jr_req_budget_no,
      r.jr_req_ac_code,
      r.jr_req_ac_name,
      r.jr_req_detail,
      r.jr_req_op_status,
      r.jr_req_cr_by,
      r.jr_req_status,
      COALESCE(s.jr_status_name, r.jr_req_status) AS jr_status_name
    FROM dbo.jr_req r
    LEFT JOIN dbo.jr_status s
      ON s.jr_status_code = r.jr_req_status
    WHERE r.jr_req_id = ${jrId}
      AND (
        ${user.id} = 'LOCAL-ADMIN'
        OR r.jr_req_emp_no = ${user.id}
        OR EXISTS (
          SELECT 1
          FROM dbo.jr_appr ap
          WHERE ap.jr_appr_req_id = r.jr_req_id
            AND ap.jr_appr_emp_no = ${user.id}
        )
      )
  `;
  const jr = rows[0];

  if (!jr) return null;

  const [attachments, approvers] = await Promise.all([
    prisma.$queryRaw<JrAttachmentRow[]>`
      SELECT
        CONVERT(varchar(30), jr_attach_id) AS jr_attach_id,
        jr_attach_org_name,
        jr_attach_type,
        CONVERT(varchar(30), jr_attach_size) AS jr_attach_size
      FROM dbo.jr_attach
      WHERE jr_attach_req_id = ${jrId}
      ORDER BY jr_attach_id ASC
    `,
    prisma.$queryRaw<JrApproverRow[]>`
      SELECT
        jr_appr_seq,
        jr_appr_emp_no,
        jr_appr_name,
        jr_appr_status,
        CONVERT(varchar(16), jr_appr_dt, 120) AS jr_appr_dt,
        jr_appr_remark
      FROM dbo.jr_appr
      WHERE jr_appr_req_id = ${jrId}
      ORDER BY jr_appr_seq ASC
    `,
  ]);

  return {
    data: {
      mode: "submitted",
      jrNo: jr.jr_req_no,
      requesterId: jr.jr_req_emp_no || "",
      requesterName: jr.jr_req_emp_name || "",
      requesterDepartment: jr.jr_req_dept || "",
      requesterCostCenter: jr.jr_req_cc || "",
      machineCode: jr.jr_req_mc_code || "",
      requestDate: jr.jr_req_need_dt || "",
      accountingCostType: jr.jr_req_cost_type || "",
      budgetNo: jr.jr_req_budget_no || "",
      costElement: jr.jr_req_ac_code || "",
      costElementName: jr.jr_req_ac_name || "",
      workType: jr.jr_req_work_type || "",
      attachmentNames: attachments
        .map((attachment) => attachment.jr_attach_org_name)
        .join(", "),
      attachments,
      approvers: approvers
        .map((approver) =>
          `${approver.jr_appr_emp_no || ""} ${approver.jr_appr_name || ""}`.trim(),
        )
        .filter(Boolean)
        .join(", "),
      ranking: jr.jr_req_rank || "",
      workDetail: jr.jr_req_detail || "",
      operationStatus: jr.jr_req_op_status || "",
      statusName: jr.jr_status_name || jr.jr_req_status || "",
      preparedBy: jr.jr_req_cr_by || "",
      approverRows: approvers,
    },
  };
}

function ApprovalActions({
  jrId,
  approverSeq,
  approverName,
  intent,
}: {
  jrId: string;
  approverSeq: number;
  approverName: string;
  intent: "approve" | "revise" | "reject" | "";
}) {
  const intentMessage = getIntentMessage(intent);

  return (
    <form
      action="/api/jr-approvals"
      method="post"
      className="mr-auto w-full max-w-5xl rounded-xl border border-slate-300 bg-white shadow-2xl"
    >
      <input type="hidden" name="jrId" value={jrId} />
      <div className="grid gap-0 lg:grid-cols-[220px_1fr_310px]">
        <div className="border-b border-slate-200 bg-[#181b22] px-5 py-4 text-white lg:border-b-0 lg:border-r lg:border-slate-700">
          <div className="text-xs font-bold uppercase tracking-[0.18em] text-red-300">
            Approval
          </div>
          <div className="mt-2 text-2xl font-bold">
            Step {approverSeq}
          </div>
          <div className="mt-1 truncate text-xs text-slate-400">
            {approverName || "Current approver"}
          </div>
          {intentMessage ? (
            <div className="mt-3 rounded-md bg-white/10 px-3 py-2 text-xs font-semibold text-white">
              {intentMessage}
            </div>
          ) : null}
        </div>

        <div className="px-5 py-4">
          <label className="block text-sm font-bold text-[#111827]">
            ความคิดเห็น
          </label>
          <textarea
            name="remark"
            rows={3}
            className="mt-2 w-full resize-none rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-[#7f1d1d] focus:bg-white"
            placeholder="ใส่ความคิดเห็นถ้ามี"
          />
        </div>

        <div className="flex flex-col justify-center gap-2 border-t border-slate-200 px-5 py-4 lg:border-l lg:border-t-0">
          <button
            name="action"
            value="APPROVED"
            className={[
              "h-10 rounded-md px-4 text-sm font-bold text-white shadow-sm hover:bg-green-700",
              intent === "approve"
                ? "bg-green-600 ring-4 ring-green-200"
                : "bg-green-600",
            ].join(" ")}
          >
            Approve
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              name="action"
              value="REVISE"
              className={[
                "h-10 rounded-md px-4 text-sm font-bold text-white shadow-sm hover:bg-amber-600",
                intent === "revise"
                  ? "bg-amber-500 ring-4 ring-amber-200"
                  : "bg-amber-500",
              ].join(" ")}
            >
              Revise
            </button>
            <button
              name="action"
              value="REJECTED"
              className={[
                "h-10 rounded-md px-4 text-sm font-bold text-white shadow-sm hover:bg-[#991b1b]",
                intent === "reject"
                  ? "bg-[#7f1d1d] ring-4 ring-red-200"
                  : "bg-[#7f1d1d]",
              ].join(" ")}
            >
              Reject
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}

function getApprovalIntent(value: string) {
  if (value === "approve" || value === "revise" || value === "reject") {
    return value;
  }

  return "";
}

function getIntentMessage(intent: "approve" | "revise" | "reject" | "") {
  switch (intent) {
    case "approve":
      return "คุณกด Approve จากอีเมล กรุณาตรวจสอบเอกสารแล้วกดยืนยัน";
    case "revise":
      return "คุณกด Revise จากอีเมล กรุณาใส่ความคิดเห็นก่อนส่งกลับแก้ไข";
    case "reject":
      return "คุณกด Reject จากอีเมล กรุณาใส่เหตุผลก่อนยืนยัน";
    default:
      return "";
  }
}

function AttachmentPreview({
  attachmentNames,
  attachments,
}: {
  attachmentNames: string;
  attachments: JrAttachmentRow[];
}) {
  if (attachments.length === 0) {
    return <PreviewLine label="ไฟล์แนบ" value={attachmentNames} />;
  }

  return (
    <div className="rounded-md border border-slate-200 p-3">
      <div className="mb-2 flex items-center gap-2 font-semibold text-[#111827]">
        <Paperclip size={16} className="text-[#7f1d1d]" />
        ไฟล์แนบ
      </div>
      <div className="space-y-2">
        {attachments.map((attachment) => (
          <div
            key={attachment.jr_attach_id}
            className="grid items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 sm:grid-cols-[1fr_74px_74px]"
          >
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-[#111827]">
                {attachment.jr_attach_org_name}
              </div>
              <div className="mt-0.5 text-xs text-slate-500">
                {attachment.jr_attach_type || "application/octet-stream"} /{" "}
                {formatFileSize(attachment.jr_attach_size)}
              </div>
            </div>
            <a
              href={`/api/attachments/${attachment.jr_attach_id}`}
              target="_blank"
              rel="noreferrer"
              className="no-print flex h-8 items-center justify-center gap-1 rounded-md bg-[#111827] text-xs font-semibold text-white hover:bg-black"
            >
              <Eye size={14} />
              ดู
            </a>
            <a
              href={`/api/attachments/${attachment.jr_attach_id}?download=1`}
              className="no-print flex h-8 items-center justify-center gap-1 rounded-md bg-[#7f1d1d] text-xs font-semibold text-white hover:bg-[#991b1b]"
            >
              <Download size={14} />
              โหลด
            </a>
          </div>
        ))}
      </div>
    </div>
  );
}

function PreviewLine({
  label,
  value,
  note,
  multiline = false,
  mutedValue = false,
}: {
  label: string;
  value: string;
  note?: string;
  multiline?: boolean;
  mutedValue?: boolean;
}) {
  const displayValue = value || "-";

  if (multiline) {
    return (
      <div className="space-y-2 rounded-md border border-slate-200 p-3">
        <div>
          <span className="font-semibold text-[#111827]">{label} : </span>
          <span className="font-semibold text-[#7f1d1d]">{displayValue}</span>
        </div>
        <div className="text-xs text-slate-500">
          (วัตถุประสงค์ / รายละเอียด / อาการ / หมายเหตุ)
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-[170px_1fr] gap-3 border-b border-slate-200 pb-2">
      <span className="font-semibold text-[#111827]">{label}</span>
      <span className={mutedValue ? "text-slate-500" : "font-semibold text-[#7f1d1d]"}>
        {displayValue}
        {note ? <span className="ml-4 text-xs font-normal text-slate-500">{note}</span> : null}
      </span>
    </div>
  );
}

function InfoBlock({ title, value, note }: { title: string; value: string; note?: string }) {
  return (
    <div>
      <div className="font-semibold text-[#111827]">{title}</div>
      <div className="mt-1 text-[#7f1d1d]">{value || "-"}</div>
      {note ? <div className="text-xs text-slate-500">{note}</div> : null}
    </div>
  );
}

function ApproverPreview({ approvers }: { approvers: string[] }) {
  return (
    <div className="rounded-md border border-slate-200 p-3">
      <div className="mb-2 font-semibold text-[#111827]">ผู้อนุมัติ</div>
      {approvers.length > 0 ? (
        <div className="space-y-1">
          {approvers.map((approver, index) => (
            <div key={`${approver}-${index}`} className="grid grid-cols-[70px_1fr] gap-3 text-sm">
              <span className="text-slate-500">คนที่ {index + 1}</span>
              <span className="font-semibold text-[#7f1d1d]">{approver}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="font-semibold text-[#7f1d1d]">-</div>
      )}
    </div>
  );
}

function ApprovalTimeline({ approvers }: { approvers: JrApproverRow[] }) {
  if (approvers.length === 0) {
    return null;
  }

  return (
    <div className="rounded-md border border-slate-200 p-3">
      <div className="mb-3 font-semibold text-[#111827]">Approval Timeline</div>
      <div className="space-y-2">
        {approvers.map((approver) => {
          const displayRemark = getDisplayApprovalRemark(approver.jr_appr_remark);

          return (
          <div
            key={`${approver.jr_appr_seq}-${approver.jr_appr_emp_no || ""}`}
            className="grid gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 sm:grid-cols-[78px_1fr_120px]"
          >
            <div className="text-sm font-semibold text-slate-500">
              Step {approver.jr_appr_seq}
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-[#7f1d1d]">
                {`${approver.jr_appr_emp_no || "-"} ${approver.jr_appr_name || ""}`.trim()}
              </div>
              <div className="mt-0.5 text-xs text-slate-500">
                {approver.jr_appr_dt || "ยังไม่มีเวลาบันทึก"}
              </div>
              {displayRemark ? (
                <div className="mt-1 rounded bg-white px-2 py-1 text-xs text-slate-600">
                  {displayRemark}
                </div>
              ) : null}
            </div>
            <div className="flex items-start justify-start sm:justify-end">
              <span
                className={[
                  "rounded-full px-3 py-1 text-xs font-bold",
                  getApprovalStatusClass(approver.jr_appr_status),
                ].join(" ")}
              >
                {getApprovalStatusLabel(approver.jr_appr_status)}
              </span>
            </div>
          </div>
          );
        })}
      </div>
    </div>
  );
}

function getDisplayApprovalRemark(remark: string | null) {
  if (!remark || remark === "Approved via email token") {
    return "";
  }

  return remark;
}

function getApprovalStatusLabel(status: string | null) {
  switch (status) {
    case "APPROVED":
      return "อนุมัติแล้ว";
    case "REJECTED":
      return "ไม่อนุมัติ";
    case "REVISE":
      return "ส่งกลับแก้ไข";
    case "WAIT":
      return "รออนุมัติ";
    default:
      return status || "รออนุมัติ";
  }
}

function getApprovalStatusClass(status: string | null) {
  switch (status) {
    case "APPROVED":
      return "bg-green-100 text-green-700";
    case "REJECTED":
      return "bg-red-100 text-red-700";
    case "REVISE":
      return "bg-amber-100 text-amber-700";
    case "WAIT":
      return "bg-slate-200 text-slate-700";
    default:
      return "bg-slate-200 text-slate-700";
  }
}

function SignatureBox({ title, value }: { title: string; value: string }) {
  return (
    <div className="rounded-md border border-slate-300 p-3">
      <div className="h-12 border-b border-slate-300" />
      <div className="mt-2 font-semibold text-[#111827]">{title}</div>
      <div className="mt-1 truncate">{value}</div>
    </div>
  );
}

function getValue(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }

  return value ?? "";
}

function formatFileSize(size: string) {
  const value = Number(size);

  if (!Number.isFinite(value) || value <= 0) {
    return "-";
  }

  if (value < 1024 * 1024) {
    return `${(value / 1024).toFixed(1)} KB`;
  }

  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}

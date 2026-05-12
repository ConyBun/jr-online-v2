import { prisma } from "@/lib/db";
import { createApprovalTokens } from "@/lib/jr-approval-token";
import { getAppBaseUrl, sendMail } from "@/lib/mail";
import type { JrRequestInput } from "@/lib/jr-request";
import type { SessionUser } from "@/lib/session";

type FirstApproverRow = {
  jr_appr_id: string;
  jr_appr_seq: number;
  jr_appr_emp_no: string | null;
  jr_appr_name: string | null;
  emp_email_bus: string | null;
};

type JrEmailAttachmentRow = {
  jr_attach_org_name: string;
};

type JrEmailApproverRow = {
  jr_appr_seq: number;
  jr_appr_emp_no: string | null;
  jr_appr_name: string | null;
  jr_appr_status: string | null;
};

type JrEmailRequestRow = {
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
};

type JrRequesterEmailRow = JrEmailRequestRow & {
  jr_req_status: string | null;
  emp_email_bus: string | null;
};

type JrDecisionApproverRow = {
  jr_appr_seq: number;
  jr_appr_emp_no: string | null;
  jr_appr_name: string | null;
  jr_appr_status: string | null;
  jr_appr_dt: string | null;
  jr_appr_remark: string | null;
};

type SendJrSubmittedEmailInput = {
  jrReqId: string;
  jrNo: string;
  requestOrigin?: string;
  requestInput: JrRequestInput;
  requester: SessionUser;
};

export async function sendJrSubmittedEmail(input: SendJrSubmittedEmailInput) {
  return await sendJrApprovalEmail(input);
}

export async function sendJrApprovalEmailFromRequest(
  jrReqId: string,
  requestOrigin?: string,
  targetSeq?: number,
) {
  const request = await getJrRequest(jrReqId);

  if (!request) {
    return {
      status: "skipped" as const,
      reason: "JR request was not found",
    };
  }

  return await sendJrApprovalEmail({
    jrReqId: request.jr_req_id,
    jrNo: request.jr_req_no,
    requestOrigin,
    requestInput: {
      requesterId: request.jr_req_emp_no || "",
      requesterName: request.jr_req_emp_name || "",
      requesterDepartment: request.jr_req_dept || "",
      requesterCostCenter: request.jr_req_cc || "",
      machineCode: request.jr_req_mc_code || "",
      requestDate: request.jr_req_need_dt || "",
      accountingCostType: request.jr_req_cost_type || "",
      budgetNo: request.jr_req_budget_no || "",
      costElement: request.jr_req_ac_code || "",
      costElementName: request.jr_req_ac_name || "",
      workType: request.jr_req_work_type || "",
      approvers: "",
      ranking: request.jr_req_rank || "",
      workDetail: request.jr_req_detail || "",
      operationStatus: request.jr_req_op_status || "",
      attachmentTempIds: "",
    },
    requester: {
      id: request.jr_req_cr_by || request.jr_req_emp_no || "",
      username: request.jr_req_cr_by || request.jr_req_emp_no || "",
      name: request.jr_req_emp_name || request.jr_req_cr_by || "",
      email: null,
      department: request.jr_req_dept,
      costCenter: request.jr_req_cc,
      companyCode: null,
    },
    targetSeq,
  });
}

export async function sendJrRequesterDecisionEmailFromRequest({
  jrReqId,
  action,
  remark,
  requestOrigin,
  nextSeq,
}: {
  jrReqId: string;
  action: "APPROVED" | "REJECTED" | "REVISE";
  remark?: string;
  requestOrigin?: string;
  nextSeq?: number | null;
}) {
  const [request, decision, approvers] = await Promise.all([
    getRequesterEmailRequest(jrReqId),
    getLatestDecisionApprover(jrReqId, action),
    getAllApprovers(jrReqId),
  ]);

  if (!request) {
    return {
      status: "skipped" as const,
      reason: "JR request was not found",
    };
  }

  const requesterEmail = request.emp_email_bus?.trim();

  if (!requesterEmail) {
    return {
      status: "skipped" as const,
      reason: "Requester email was not found",
    };
  }

  const baseUrl = getAppBaseUrl(requestOrigin);
  const viewUrl = `${baseUrl}/preview-jr?jrId=${encodeURIComponent(jrReqId)}`;
  const decisionLabel = formatDecisionLabel(action, nextSeq);
  const approverName = decision
    ? `${decision.jr_appr_emp_no || "-"} ${decision.jr_appr_name || ""}`.trim()
    : "-";
  const displayRemark = getDisplayApprovalRemark(remark || decision?.jr_appr_remark || "");
  const subject = `[JR Online] ${decisionLabel} JR ${request.jr_req_no}`;
  const text = [
    `JR No.: ${request.jr_req_no}`,
    `Status: ${decisionLabel}`,
    `Approver: ${approverName}`,
    `Approved time: ${decision?.jr_appr_dt || "-"}`,
    `Remark: ${displayRemark || "-"}`,
    "",
    "Approval timeline:",
    ...approvers.map(
      (approver) =>
        `Step ${approver.jr_appr_seq}: ${approver.jr_appr_emp_no || "-"} ${approver.jr_appr_name || ""} (${formatApprovalStatus(approver.jr_appr_status)})`.trim(),
    ),
    "",
    `View JR: ${viewUrl}`,
  ].join("\n");
  const html = `
    <div style="font-family: Tahoma, Arial, sans-serif; color: #111827; line-height: 1.45;">
      <div style="max-width: 640px; border: 1px solid #d1d5db; border-radius: 10px; overflow: hidden; background: #ffffff;">
        <div style="background: #111827; color: #ffffff; padding: 16px 18px;">
          <div style="font-size: 12px; letter-spacing: 2px; color: #fca5a5; font-weight: 700;">JR ONLINE</div>
          <div style="font-size: 22px; font-weight: 800; margin-top: 4px;">${escapeHtml(decisionLabel)}</div>
          <div style="font-size: 15px; color: #e5e7eb; margin-top: 4px;">JR No. ${escapeHtml(request.jr_req_no)}</div>
        </div>
        <div style="padding: 16px 18px;">
          ${decisionInfoLine("ผู้แจ้งงาน", `${request.jr_req_emp_no || "-"} ${request.jr_req_emp_name || ""}`.trim())}
          ${decisionInfoLine("ผู้อนุมัติล่าสุด", approverName)}
          ${decisionInfoLine("เวลาบันทึก", decision?.jr_appr_dt || "-")}
          ${decisionInfoLine("ความคิดเห็น", displayRemark || "-")}
          <div style="margin-top: 16px; font-weight: 800; color: #111827;">Approval timeline</div>
          <div style="margin-top: 8px;">
            ${approvers
              .map(
                (approver) => `
                  <div style="display: block; border: 1px solid #e5e7eb; border-radius: 8px; padding: 10px 12px; margin-bottom: 8px; background: #f9fafb;">
                    <div style="font-size: 13px; color: #6b7280; font-weight: 700;">Step ${approver.jr_appr_seq}</div>
                    <div style="font-size: 14px; color: #7f1d1d; font-weight: 800; margin-top: 2px;">
                      ${escapeHtml(`${approver.jr_appr_emp_no || "-"} ${approver.jr_appr_name || ""}`.trim())}
                    </div>
                    <div style="font-size: 12px; color: #374151; margin-top: 3px;">
                      ${escapeHtml(formatApprovalStatus(approver.jr_appr_status))}
                    </div>
                  </div>
                `,
              )
              .join("")}
          </div>
          <a href="${escapeHtml(viewUrl)}" style="display: inline-block; margin-top: 12px; background: #7f1d1d; color: #ffffff; padding: 10px 16px; border-radius: 6px; text-decoration: none; font-weight: 800;">
            เปิดดู JR
          </a>
        </div>
      </div>
    </div>
  `;

  return await sendMail({
    to: requesterEmail,
    subject,
    text,
    html,
  });
}

export async function sendJrAssignedEmail({
  jrReqId,
  jrNo,
  unit,
  technicianName,
  technicianEmail,
  requestOrigin,
}: {
  jrReqId: string;
  jrNo: string;
  unit: string;
  technicianName: string;
  technicianEmail: string;
  requestOrigin?: string;
}) {
  const email = technicianEmail.trim();

  if (!email) {
    return {
      status: "skipped" as const,
      reason: "Technician email was not found",
    };
  }

  const request = await getJrRequest(jrReqId);

  if (!request) {
    return {
      status: "skipped" as const,
      reason: "JR request was not found",
    };
  }

  const baseUrl = getAppBaseUrl(requestOrigin);
  const viewUrl = `${baseUrl}/preview-jr?jrId=${encodeURIComponent(jrReqId)}`;
  const subject = `[JR Online] มอบหมายงาน ${unit} / JR ${jrNo}`;
  const text = [
    `JR No.: ${jrNo}`,
    `Unit: ${unit}`,
    `Technician: ${technicianName}`,
    `Requester: ${request.jr_req_emp_no || "-"} ${request.jr_req_emp_name || ""}`.trim(),
    `Work type: ${request.jr_req_work_type || "-"}`,
    `Machine: ${request.jr_req_mc_code || "-"}`,
    `Detail: ${request.jr_req_detail || "-"}`,
    `View JR: ${viewUrl}`,
  ].join("\n");
  const html = `
    <div style="font-family: Tahoma, Arial, sans-serif; color: #111827; line-height: 1.45;">
      <div style="max-width: 640px; border: 1px solid #d1d5db; border-radius: 10px; overflow: hidden; background: #ffffff;">
        <div style="background: #111827; color: #ffffff; padding: 16px 18px;">
          <div style="font-size: 12px; letter-spacing: 2px; color: #fca5a5; font-weight: 700;">JR ONLINE</div>
          <div style="font-size: 22px; font-weight: 800; margin-top: 4px;">มอบหมายงาน ${escapeHtml(unit)}</div>
          <div style="font-size: 15px; color: #e5e7eb; margin-top: 4px;">JR No. ${escapeHtml(jrNo)}</div>
        </div>
        <div style="padding: 16px 18px;">
          ${decisionInfoLine("ผู้รับผิดชอบ", technicianName)}
          ${decisionInfoLine("ผู้แจ้งงาน", `${request.jr_req_emp_no || "-"} ${request.jr_req_emp_name || ""}`.trim())}
          ${decisionInfoLine("ประเภทงาน", request.jr_req_work_type || "-")}
          ${decisionInfoLine("รหัสเครื่องจักร", request.jr_req_mc_code || "-")}
          ${decisionInfoLine("รายละเอียด", request.jr_req_detail || "-")}
          <a href="${escapeHtml(viewUrl)}" style="display: inline-block; margin-top: 12px; background: #7f1d1d; color: #ffffff; padding: 10px 16px; border-radius: 6px; text-decoration: none; font-weight: 800;">
            เปิดดู JR
          </a>
        </div>
      </div>
    </div>
  `;

  return await sendMail({
    to: email,
    subject,
    text,
    html,
  });
}

async function sendJrApprovalEmail(input: SendJrSubmittedEmailInput & { targetSeq?: number }) {
  const [approver, attachments] = await Promise.all([
    getTargetApprover(input.jrReqId, input.targetSeq),
    getAttachments(input.jrReqId),
  ]);
  const approverEmail = approver?.emp_email_bus?.trim();

  if (!approverEmail) {
    return {
      status: "skipped" as const,
      reason: "First approver email was not found",
    };
  }

  const baseUrl = getAppBaseUrl(input.requestOrigin);
  const viewUrl = `${baseUrl}/preview-jr?jrId=${encodeURIComponent(input.jrReqId)}`;
  const tokens = await createApprovalTokens({
    jrReqId: input.jrReqId,
    jrApprId: approver.jr_appr_id,
    empNo: approver.jr_appr_emp_no || "",
    createdBy: "SYSTEM",
  });
  const approveUrl = `${baseUrl}/api/email-approval?token=${encodeURIComponent(tokens.APPROVED)}`;
  const reviseUrl = `${baseUrl}/email-approval?token=${encodeURIComponent(tokens.REVISE)}`;
  const rejectUrl = `${baseUrl}/email-approval?token=${encodeURIComponent(tokens.REJECTED)}`;
  const subject = `[JR Online] รออนุมัติ JR ${input.jrNo}`;
  const requesterName = input.requestInput.requesterName || input.requester.name;
  const createdDate = formatThaiDate(new Date());
  const attachmentNames = getAttachmentNames(attachments, input.requestInput);
  const allApprovers = await getAllApprovers(input.jrReqId);
  const text = buildTextEmail({
    input,
    requesterName,
    createdDate,
    attachmentNames,
    viewUrl,
    approveUrl,
    reviseUrl,
    rejectUrl,
    approver,
    allApprovers,
  });
  const html = buildHtmlEmail({
    input,
    requesterName,
    createdDate,
    attachmentNames,
    viewUrl,
    approveUrl,
    reviseUrl,
    rejectUrl,
    approver,
    allApprovers,
  });

  return await sendMail({
    to: approverEmail,
    subject,
    text,
    html,
  });
}

async function getRequesterEmailRequest(jrReqId: string) {
  const rows = await prisma.$queryRaw<JrRequesterEmailRow[]>`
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
      e.emp_email_bus
    FROM dbo.jr_req r
    LEFT JOIN dbo.emp_mstr e
      ON e.emp_person_num = r.jr_req_emp_no
      OR e.emp_user_id = r.jr_req_emp_no
    WHERE r.jr_req_id = ${jrReqId}
  `;

  return rows[0] ?? null;
}

async function getLatestDecisionApprover(jrReqId: string, action: string) {
  const rows = await prisma.$queryRaw<JrDecisionApproverRow[]>`
    SELECT TOP (1)
      jr_appr_seq,
      jr_appr_emp_no,
      jr_appr_name,
      jr_appr_status,
      CONVERT(varchar(16), jr_appr_dt, 120) AS jr_appr_dt,
      jr_appr_remark
    FROM dbo.jr_appr
    WHERE jr_appr_req_id = ${jrReqId}
      AND jr_appr_status = ${action}
    ORDER BY jr_appr_dt DESC, jr_appr_seq ASC
  `;

  return rows[0] ?? null;
}

async function getJrRequest(jrReqId: string) {
  const rows = await prisma.$queryRaw<JrEmailRequestRow[]>`
    SELECT TOP (1)
      CONVERT(varchar(30), jr_req_id) AS jr_req_id,
      jr_req_no,
      CONVERT(varchar(10), jr_req_need_dt, 23) AS jr_req_need_dt,
      jr_req_emp_no,
      jr_req_emp_name,
      jr_req_dept,
      jr_req_cc,
      jr_req_mc_code,
      jr_req_cost_type,
      jr_req_work_type,
      jr_req_rank,
      jr_req_budget_no,
      jr_req_ac_code,
      jr_req_ac_name,
      jr_req_detail,
      jr_req_op_status,
      jr_req_cr_by
    FROM dbo.jr_req
    WHERE jr_req_id = ${jrReqId}
  `;

  return rows[0] ?? null;
}

async function getAttachments(jrReqId: string) {
  return await prisma.$queryRaw<JrEmailAttachmentRow[]>`
    SELECT jr_attach_org_name
    FROM dbo.jr_attach
    WHERE jr_attach_req_id = ${jrReqId}
    ORDER BY jr_attach_id ASC
  `;
}

async function getFirstApprover(jrReqId: string) {
  const rows = await prisma.$queryRaw<FirstApproverRow[]>`
    SELECT TOP (1)
      CONVERT(varchar(30), ap.jr_appr_id) AS jr_appr_id,
      ap.jr_appr_seq,
      ap.jr_appr_emp_no,
      ap.jr_appr_name,
      e.emp_email_bus
    FROM dbo.jr_appr ap
    LEFT JOIN dbo.emp_mstr e
      ON e.emp_person_num = ap.jr_appr_emp_no
      OR e.emp_user_id = ap.jr_appr_emp_no
    WHERE ap.jr_appr_req_id = ${jrReqId}
      AND ap.jr_appr_status = ${"WAIT"}
    ORDER BY ap.jr_appr_seq ASC
  `;

  return rows[0] ?? null;
}

async function getTargetApprover(jrReqId: string, targetSeq?: number) {
  if (targetSeq) {
    const rows = await prisma.$queryRaw<FirstApproverRow[]>`
      SELECT TOP (1)
        CONVERT(varchar(30), ap.jr_appr_id) AS jr_appr_id,
        ap.jr_appr_seq,
        ap.jr_appr_emp_no,
        ap.jr_appr_name,
        e.emp_email_bus
      FROM dbo.jr_appr ap
      LEFT JOIN dbo.emp_mstr e
        ON e.emp_person_num = ap.jr_appr_emp_no
        OR e.emp_user_id = ap.jr_appr_emp_no
      WHERE ap.jr_appr_req_id = ${jrReqId}
        AND ap.jr_appr_seq = ${targetSeq}
      ORDER BY ap.jr_appr_seq ASC
    `;

    return rows[0] ?? null;
  }

  return await getFirstApprover(jrReqId);
}

async function getAllApprovers(jrReqId: string) {
  return await prisma.$queryRaw<JrEmailApproverRow[]>`
    SELECT
      jr_appr_seq,
      jr_appr_emp_no,
      jr_appr_name,
      jr_appr_status
    FROM dbo.jr_appr
    WHERE jr_appr_req_id = ${jrReqId}
    ORDER BY jr_appr_seq ASC
  `;
}

function buildTextEmail({
  input,
  requesterName,
  createdDate,
  attachmentNames,
  viewUrl,
  approveUrl,
  reviseUrl,
  rejectUrl,
  approver,
  allApprovers,
}: {
  input: SendJrSubmittedEmailInput;
  requesterName: string;
  createdDate: string;
  attachmentNames: string;
  viewUrl: string;
  approveUrl: string;
  reviseUrl: string;
  rejectUrl: string;
  approver: FirstApproverRow;
  allApprovers: JrEmailApproverRow[];
}) {
  return [
    `JR No.${input.jrNo} วันที่สร้าง JR ${createdDate}`,
    `ชื่อผู้แจ้งงาน: ${input.requestInput.requesterId || "-"} ${requesterName}`.trim(),
    `รหัสเครื่องจักร: ${input.requestInput.machineCode || "-"}`,
    `แผนก/หน่วยงาน: ${input.requestInput.requesterDepartment || "-"}`,
    `ประเภทค่าใช้จ่ายทางบัญชี: ${input.requestInput.accountingCostType || "-"}`,
    `Cost Center: ${input.requestInput.requesterCostCenter || "-"}`,
    `เลขที่งบประมาณ: ${input.requestInput.budgetNo || "-"}`,
    `Cost Element: ${input.requestInput.costElement || "-"} ${input.requestInput.costElementName || ""}`.trim(),
    `ประเภทงาน: ${input.requestInput.workType || "-"}`,
    `ไฟล์แนบ: ${attachmentNames}`,
    `Ranking: ${formatRanking(input.requestInput.ranking)}`,
    `รายละเอียดงาน: ${input.requestInput.workDetail || "-"}`,
    `Operation status: ${input.requestInput.operationStatus || "-"}`,
    `ผู้บันทึก: ${input.requester.id} / ${input.requester.name}`,
    ...formatApproverTextLines(allApprovers, approver),
    "ความคิดเห็น: -",
    `Approve: ${approveUrl}`,
    `Revise: ${reviseUrl}`,
    `Reject: ${rejectUrl}`,
    `เปิดดูเอกสาร: ${viewUrl}`,
  ].join("\n");
}

function buildHtmlEmail({
  input,
  requesterName,
  createdDate,
  attachmentNames,
  viewUrl,
  approveUrl,
  reviseUrl,
  rejectUrl,
  approver,
  allApprovers,
}: {
  input: SendJrSubmittedEmailInput;
  requesterName: string;
  createdDate: string;
  attachmentNames: string;
  viewUrl: string;
  approveUrl: string;
  reviseUrl: string;
  rejectUrl: string;
  approver: FirstApproverRow;
  allApprovers: JrEmailApproverRow[];
}) {
  return `
    <div style="font-family: Tahoma, Arial, sans-serif; color: #111827; line-height: 1.35;">
      <div style="max-width: 620px; border: 2px solid #c9c9c9; padding: 12px 14px; background: #ffffff;">
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 8px;">
          <tr>
            <td style="font-size: 17px; font-weight: 800; color: #cc0000; text-align: center;">
              JR No.${escapeHtml(input.jrNo)}
            </td>
            <td style="font-size: 17px; font-weight: 800; color: #cc0000; text-align: right;">
              วันที่สร้าง JR ${escapeHtml(createdDate)}
            </td>
          </tr>
        </table>

        ${formLine("ชื่อผู้แจ้งงาน", `${input.requestInput.requesterId || "-"} ${requesterName}`.trim())}
        ${formLine("รหัสเครื่องจักร", input.requestInput.machineCode || "-")}
        ${formLine("แผนก/หน่วยงาน", input.requestInput.requesterDepartment || "-")}
        ${formLine("ประเภทค่าใช้จ่ายทางบัญชี", input.requestInput.accountingCostType || "-")}
        ${formLine("Cost Center", input.requestInput.requesterCostCenter || "-")}
        ${formLine("เลขที่งบประมาณ", input.requestInput.budgetNo || "-")}
        ${formLine("Cost Element", input.requestInput.costElement || "-", input.requestInput.costElementName || "G/L : Name Cost Element")}
        ${formLine("ประเภทงาน", input.requestInput.workType || "-")}
        ${formLine("ไฟล์แนบ", attachmentNames)}
        ${formLine("Ranking", formatRanking(input.requestInput.ranking))}
        ${detailLine("รายละเอียดงาน", input.requestInput.workDetail || "-")}
        ${formLine("Operation status", input.requestInput.operationStatus || "-")}
        ${formLine("ผู้บันทึก", `${input.requester.id} / ${input.requester.name}`)}
        ${approverLines(allApprovers, approver)}
        ${formLine("ความคิดเห็น", "-")}

        <div style="margin-top: 18px; border-top: 1px solid #e5e7eb; padding-top: 14px;">
          <a href="${escapeHtml(approveUrl)}" style="display: inline-block; background: #16a34a; color: #ffffff; padding: 10px 16px; text-decoration: none; border-radius: 6px; font-weight: 700; margin: 0 6px 8px 0;">
            Approve
          </a>
          <a href="${escapeHtml(reviseUrl)}" style="display: inline-block; background: #f59e0b; color: #ffffff; padding: 10px 16px; text-decoration: none; border-radius: 6px; font-weight: 700; margin: 0 6px 8px 0;">
            Revise
          </a>
          <a href="${escapeHtml(rejectUrl)}" style="display: inline-block; background: #7f1d1d; color: #ffffff; padding: 10px 16px; text-decoration: none; border-radius: 6px; font-weight: 700; margin: 0 6px 8px 0;">
            Reject
          </a>
          <a href="${escapeHtml(viewUrl)}" style="display: inline-block; background: #111827; color: #ffffff; padding: 10px 16px; text-decoration: none; border-radius: 6px; font-weight: 700; margin: 0 6px 8px 0;">
            เปิดดูเอกสาร JR
          </a>
          <div style="color: #6b7280; font-size: 12px; margin-top: 4px;">
            ระบบจะเปิดหน้า JR Online และตรวจสอบสิทธิ์ LDAP ก่อนอนุมัติจริง
          </div>
        </div>
      </div>
    </div>
  `;
}

function formLine(label: string, value: string, note = "") {
  return `
    <div style="margin: 9px 0; font-size: 14px;">
      <span style="display: inline-block; min-width: 155px; color: #0033ff; font-weight: 700;">
        ${escapeHtml(label)} :
      </span>
      <span style="color: #ff0000; font-weight: 700;">
        ${escapeHtml(value)}
      </span>
      ${note ? `<span style="margin-left: 8px; color: #8a7c45; font-size: 12px;">${escapeHtml(note)}</span>` : ""}
    </div>
  `;
}

function detailLine(label: string, value: string) {
  return `
    <div style="margin: 10px 0 28px; font-size: 14px;">
      <span style="display: inline-block; min-width: 155px; color: #0033ff; font-weight: 700;">
        ${escapeHtml(label)} :
      </span>
      <span style="color: #ff0000; font-weight: 700;">
        ${escapeHtml(value)}
      </span>
      <div style="margin-left: 156px; color: #8a7c45; font-size: 12px;">
        (วัตถุประสงค์ / รายละเอียด / อาการ / หมายเหตุ)
      </div>
    </div>
  `;
}

function approverLines(approvers: JrEmailApproverRow[], currentApprover: FirstApproverRow) {
  if (approvers.length === 0) {
    return formLine(
      "ผู้อนุมัติ 1",
      `${currentApprover.jr_appr_emp_no || "-"} ${currentApprover.jr_appr_name || ""}`.trim(),
      "รหัสพนักงาน / ชื่อ-นามสกุล วันที่อนุมัติ",
    );
  }

  return approvers
    .map((approver) => {
      const isCurrent = approver.jr_appr_emp_no === currentApprover.jr_appr_emp_no;
      const statusText = isCurrent ? "รออนุมัติรอบนี้" : formatApprovalStatus(approver.jr_appr_status);

      return formLine(
        `ผู้อนุมัติ ${approver.jr_appr_seq}`,
        `${approver.jr_appr_emp_no || "-"} ${approver.jr_appr_name || ""}`.trim(),
        `${statusText} / วันที่อนุมัติ`,
      );
    })
    .join("");
}

function formatApproverTextLines(
  approvers: JrEmailApproverRow[],
  currentApprover: FirstApproverRow,
) {
  if (approvers.length === 0) {
    return [
      `ผู้อนุมัติ 1: ${currentApprover.jr_appr_emp_no || "-"} ${currentApprover.jr_appr_name || ""}`.trim(),
    ];
  }

  return approvers.map((approver) => {
    const isCurrent = approver.jr_appr_emp_no === currentApprover.jr_appr_emp_no;
    const statusText = isCurrent ? "รออนุมัติรอบนี้" : formatApprovalStatus(approver.jr_appr_status);

    return `ผู้อนุมัติ ${approver.jr_appr_seq}: ${approver.jr_appr_emp_no || "-"} ${approver.jr_appr_name || ""} (${statusText})`.trim();
  });
}

function formatApprovalStatus(status: string | null) {
  switch (status) {
    case "APPROVED":
      return "อนุมัติแล้ว";
    case "REJECTED":
      return "ไม่อนุมัติ";
    case "REVISE":
      return "ส่งกลับแก้ไข";
    case "WAIT":
      return "รอตามลำดับ";
    default:
      return status || "รอตามลำดับ";
  }
}

function formatDecisionLabel(action: "APPROVED" | "REJECTED" | "REVISE", nextSeq?: number | null) {
  switch (action) {
    case "APPROVED":
      return nextSeq ? "อนุมัติแล้ว รอผู้อนุมัติลำดับถัดไป" : "อนุมัติครบแล้ว";
    case "REJECTED":
      return "ไม่อนุมัติ";
    case "REVISE":
      return "ส่งกลับแก้ไข";
    default:
      return action;
  }
}

function getDisplayApprovalRemark(remark: string) {
  if (!remark || remark === "Approved via email token") {
    return "";
  }

  return remark;
}

function decisionInfoLine(label: string, value: string) {
  return `
    <div style="margin: 8px 0; font-size: 14px;">
      <span style="display: inline-block; min-width: 130px; color: #374151; font-weight: 700;">${escapeHtml(label)} :</span>
      <span style="color: #7f1d1d; font-weight: 800;">${escapeHtml(value || "-")}</span>
    </div>
  `;
}

function getAttachmentNames(attachments: JrEmailAttachmentRow[], requestInput: JrRequestInput) {
  if (attachments.length > 0) {
    return attachments.map((attachment) => attachment.jr_attach_org_name).join(", ");
  }

  return requestInput.attachmentTempIds ? "มีไฟล์แนบ" : "-";
}

function formatRanking(value: string) {
  const labels: Record<string, string> = {
    P1: "P1=ภายใน 15 วัน",
    P2: "P2=ภายใน 30 วัน",
    P3: "P3=ภายใน 90 วัน",
    E1: "E1=ภายใน 120 วัน",
    E2: "E2=ภายใน 180 วัน",
  };

  return labels[value] ?? (value || "-");
}

function formatThaiDate(date: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Bangkok",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(date);
  const day = parts.find((part) => part.type === "day")?.value ?? "";
  const month = parts.find((part) => part.type === "month")?.value ?? "";
  const year = parts.find((part) => part.type === "year")?.value ?? "";

  return `${day}/${month}/${year}`;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

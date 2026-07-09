import { prisma } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { createApprovalTokens } from "@/lib/jr-approval-token";
import { createAssignmentToken } from "@/lib/jr-assignment-token";
import { getAppBaseUrl, sendMail } from "@/lib/mail";
import { ensureJrRoleTable } from "@/lib/roles";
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

type JrRecallRecipientRow = {
  emp_email_bus: string | null;
};

type JrAssignmentRejectEmailRow = JrEmailRequestRow & {
  jr_req_status: string | null;
  jr_asg_id: string;
  jr_asg_unit: string | null;
  jr_asg_emp_no: string | null;
  jr_asg_emp_name: string | null;
  jr_asg_email: string | null;
  jr_asg_remark: string | null;
  requester_email: string | null;
};

type JrAssignmentMailTokenRow = {
  jr_asg_id: string;
  jr_asg_req_id: string;
  jr_asg_req_no: string | null;
  jr_asg_emp_no: string | null;
};

type JrRoleEmailRow = {
  jr_role_email: string | null;
};

const ASSIGNMENT_NOTIFICATION_ROLES = [
  "ADMIN",
  "DISPATCHER",
  "C_ADMIN",
  "C_NE1",
  "C_HK1",
  "C_NK1",
  "C_NK2",
] as const;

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
      machineName: "",
      problemCode: "",
      problemDetail: "",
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
      attachmentMeta: "",
    },
    requester: {
      id: request.jr_req_cr_by || request.jr_req_emp_no || "",
      username: request.jr_req_cr_by || request.jr_req_emp_no || "",
      name: request.jr_req_emp_name || request.jr_req_cr_by || "",
      email: null,
      department: request.jr_req_dept,
      costCenter: request.jr_req_cc,
      companyCode: null,
      plantCode: null,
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
          ${decisionInfoLine("ผู้ดำเนินการล่าสุด", approverName)}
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
  const assignment = await getAssignmentForMailToken(jrReqId, unit, email);
  const assignmentToken = assignment?.jr_asg_emp_no
    ? await createAssignmentToken({
        assignmentId: assignment.jr_asg_id,
        jrReqId: assignment.jr_asg_req_id,
        jrReqNo: assignment.jr_asg_req_no || jrNo,
        empNo: assignment.jr_asg_emp_no,
        createdBy: "SYSTEM",
      })
    : "";
  const acceptUrl = assignmentToken
    ? `${baseUrl}/email-assignment?token=${encodeURIComponent(assignmentToken)}&action=ACCEPT`
    : "";
  const rejectUrl = assignmentToken
    ? `${baseUrl}/email-assignment?token=${encodeURIComponent(assignmentToken)}&action=REJECT`
    : "";
  const subject = `[JR Online] มอบหมายงาน ${unit} / JR ${jrNo}`;
  const text = [
    `JR No.: ${jrNo}`,
    `Unit: ${unit}`,
    `Technician: ${technicianName}`,
    `Requester: ${request.jr_req_emp_no || "-"} ${request.jr_req_emp_name || ""}`.trim(),
    `Work type: ${request.jr_req_work_type || "-"}`,
    `Machine: ${request.jr_req_mc_code || "-"}`,
    `Detail: ${request.jr_req_detail || "-"}`,
    acceptUrl ? `Accept job: ${acceptUrl}` : "",
    rejectUrl ? `Reject job: ${rejectUrl}` : "",
    `View JR: ${viewUrl}`,
  ].filter(Boolean).join("\n");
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
          <div style="margin-top: 18px; border-top: 1px solid #e5e7eb; padding-top: 14px;">
            ${acceptUrl ? emailButton({
              href: acceptUrl,
              label: "Accept Job",
              color: "#16a34a",
              width: 112,
            }) : ""}
            ${rejectUrl ? emailButton({
              href: rejectUrl,
              label: "Reject Job",
              color: "#7f1d1d",
              width: 112,
            }) : ""}
            ${emailButton({
              href: viewUrl,
              label: "Open JR",
              color: "#111827",
              width: 108,
            })}
            <div style="clear: both; color: #6b7280; font-size: 12px; margin-top: 8px;">
              Please confirm this assigned job. Once accepted, the JR will be recorded to CMMS.
            </div>
          </div>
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

async function getAssignmentForMailToken(
  jrReqId: string,
  unit: string,
  technicianEmail: string,
) {
  const rows = await prisma.$queryRaw<JrAssignmentMailTokenRow[]>`
    SELECT TOP (1)
      CONVERT(varchar(30), jr_asg_id) AS jr_asg_id,
      CONVERT(varchar(30), jr_asg_req_id) AS jr_asg_req_id,
      jr_asg_req_no,
      jr_asg_emp_no
    FROM dbo.jr_assign
    WHERE jr_asg_req_id = ${jrReqId}
      AND jr_asg_unit = ${unit}
      AND jr_asg_status = ${"ASSIGNED"}
      AND (
        jr_asg_email = ${technicianEmail}
        OR ${technicianEmail} = ${""}
      )
    ORDER BY jr_asg_id DESC
  `;

  return rows[0] ?? null;
}

export async function sendJrAssignmentRejectedEmailFromAssignment({
  assignmentId,
  remark,
  rejectedBy,
  requestOrigin,
}: {
  assignmentId: string;
  remark: string;
  rejectedBy: SessionUser;
  requestOrigin?: string;
}) {
  const [assignment, roleRecipients] = await Promise.all([
    getAssignmentRejectEmailRequest(assignmentId),
    getAssignmentRejectRoleRecipients(),
  ]);

  if (!assignment) {
    return {
      status: "skipped" as const,
      reason: "Assignment was not found",
    };
  }

  const recipientEmails = Array.from(
    new Set(
      [
        assignment.requester_email?.trim(),
        ...roleRecipients.map((recipient) => recipient.jr_role_email?.trim()),
      ].filter((email): email is string => Boolean(email)),
    ),
  );

  if (recipientEmails.length === 0) {
    return {
      status: "skipped" as const,
      reason: "Reject notification recipients were not found",
    };
  }

  const [attachments, approvers] = await Promise.all([
    getAttachments(assignment.jr_req_id),
    getAllApprovers(assignment.jr_req_id),
  ]);
  const baseUrl = getAppBaseUrl(requestOrigin);
  const viewUrl = `${baseUrl}/preview-jr?jrId=${encodeURIComponent(assignment.jr_req_id)}`;
  const requesterEmail = assignment.requester_email?.trim();
  const mailRequesterUrl = requesterEmail
    ? `mailto:${encodeURIComponent(requesterEmail)}?subject=${encodeURIComponent(`[JR Online] JR ${assignment.jr_req_no}`)}`
    : "";
  const requestInput = buildRequestInputFromEmailRow(assignment);
  const requesterName = assignment.jr_req_emp_name || "-";
  const attachmentNames = getAttachmentNames(attachments, requestInput);
  const reason = remark.trim() || assignment.jr_asg_remark || "-";
  const technicianName = `${assignment.jr_asg_emp_no || "-"} ${assignment.jr_asg_emp_name || ""}`.trim();
  const subject = `[JR Online] Technician rejected JR ${assignment.jr_req_no}`;
  const approverText = approvers.map(
    (approver) =>
      `Approver ${approver.jr_appr_seq}: ${approver.jr_appr_emp_no || "-"} ${approver.jr_appr_name || ""} (${formatApprovalStatus(approver.jr_appr_status)})`.trim(),
  );
  const text = [
    `JR No.: ${assignment.jr_req_no}`,
    `Status: Technician rejected job`,
    `Unit: ${assignment.jr_asg_unit || "-"}`,
    `Technician: ${technicianName}`,
    `Reject reason: ${reason}`,
    `Rejected by: ${rejectedBy.id} / ${rejectedBy.name}`,
    "",
    `Requester: ${assignment.jr_req_emp_no || "-"} ${requesterName}`.trim(),
    `Machine: ${assignment.jr_req_mc_code || "-"}`,
    `Department: ${assignment.jr_req_dept || "-"}`,
    `Cost Center: ${assignment.jr_req_cc || "-"}`,
    `Cost Type: ${assignment.jr_req_cost_type || "-"}`,
    `Budget No.: ${assignment.jr_req_budget_no || "-"}`,
    `Cost Element: ${assignment.jr_req_ac_code || "-"} ${assignment.jr_req_ac_name || ""}`.trim(),
    `Work Type: ${assignment.jr_req_work_type || "-"}`,
    `Attachment: ${attachmentNames}`,
    `Ranking: ${formatRanking(assignment.jr_req_rank || "")}`,
    `Detail: ${assignment.jr_req_detail || "-"}`,
    `Operation status: ${assignment.jr_req_op_status || "-"}`,
    "",
    "Approval timeline:",
    ...approverText,
    "",
    `Open JR: ${viewUrl}`,
    requesterEmail ? `Email requester: ${mailRequesterUrl}` : "",
  ].filter(Boolean).join("\n");
  const html = `
    <div style="font-family: Tahoma, Arial, sans-serif; color: #111827; line-height: 1.35;">
      <div style="max-width: 620px; border: 2px solid #c9c9c9; padding: 12px 14px; background: #ffffff;">
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 8px;">
          <tr>
            <td style="font-size: 17px; font-weight: 800; color: #cc0000; text-align: center;">
              JR No.${escapeHtml(assignment.jr_req_no)}
            </td>
            <td style="font-size: 17px; font-weight: 800; color: #cc0000; text-align: right;">
              Technician rejected job
            </td>
          </tr>
        </table>

        <div style="margin: 10px 0 16px; border: 1px solid #fecaca; background: #fef2f2; color: #7f1d1d; padding: 12px; font-size: 14px; font-weight: 800;">
          ช่างไม่รับงานเพราะ: ${escapeHtml(reason)}
        </div>

        ${formLine("Unit", assignment.jr_asg_unit || "-")}
        ${formLine("Technician", technicianName)}
        ${formLine("Rejected by", `${rejectedBy.id} / ${rejectedBy.name}`)}
        ${formLine("ชื่อผู้แจ้งงาน", `${assignment.jr_req_emp_no || "-"} ${requesterName}`.trim())}
        ${formLine("รหัสเครื่องจักร", assignment.jr_req_mc_code || "-")}
        ${formLine("แผนก/หน่วยงาน", assignment.jr_req_dept || "-")}
        ${formLine("ประเภทค่าใช้จ่ายทางบัญชี", assignment.jr_req_cost_type || "-")}
        ${formLine("Cost Center", assignment.jr_req_cc || "-")}
        ${formLine("เลขที่งบประมาณ", assignment.jr_req_budget_no || "-")}
        ${formLine("Cost Element", assignment.jr_req_ac_code || "-", assignment.jr_req_ac_name || "G/L : Name Cost Element")}
        ${formLine("ประเภทงาน", assignment.jr_req_work_type || "-")}
        ${formLine("ไฟล์แนบ", attachmentNames)}
        ${formLine("Ranking", formatRanking(assignment.jr_req_rank || ""))}
        ${detailLine("รายละเอียดงาน", assignment.jr_req_detail || "-")}
        ${formLine("Operation status", assignment.jr_req_op_status || "-")}
        ${approvers.map((approver) =>
          formLine(
            `ผู้อนุมัติ ${approver.jr_appr_seq}`,
            `${approver.jr_appr_emp_no || "-"} ${approver.jr_appr_name || ""}`.trim(),
            formatApprovalStatus(approver.jr_appr_status),
          ),
        ).join("")}

        <div style="margin-top: 18px; border-top: 1px solid #e5e7eb; padding-top: 14px;">
          ${emailButton({
            href: viewUrl,
            label: "Open JR",
            color: "#111827",
            width: 108,
          })}
          ${requesterEmail ? emailButton({
            href: mailRequesterUrl,
            label: "Email requester",
            color: "#7f1d1d",
            width: 142,
          }) : ""}
          <div style="clear: both; color: #6b7280; font-size: 12px; margin-top: 8px;">
            Admin/dispatcher can review the rejected assignment and reassign this JR to another technician.
          </div>
        </div>
      </div>
    </div>
  `;

  return await sendMail({
    to: recipientEmails.join(","),
    subject,
    text,
    html,
  });
}

export async function sendJrAssignmentAcceptedEmailFromAssignment({
  assignmentId,
  acceptedBy,
  requestOrigin,
}: {
  assignmentId: string;
  acceptedBy: SessionUser;
  requestOrigin?: string;
}) {
  const assignment = await getAssignmentRejectEmailRequest(assignmentId);

  if (!assignment) {
    return {
      status: "skipped" as const,
      reason: "Assignment was not found",
    };
  }

  const [roleRecipients, attachments, approvers] = await Promise.all([
    getAssignmentRejectRoleRecipients(),
    getAttachments(assignment.jr_req_id),
    getAllApprovers(assignment.jr_req_id),
  ]);
  const recipientEmails = Array.from(
    new Set(
      [
        assignment.requester_email?.trim(),
        ...roleRecipients.map((recipient) => recipient.jr_role_email?.trim()),
      ].filter((email): email is string => Boolean(email)),
    ),
  );

  if (recipientEmails.length === 0) {
    return {
      status: "skipped" as const,
      reason: "Accept notification recipients were not found",
    };
  }

  const baseUrl = getAppBaseUrl(requestOrigin);
  const viewUrl = `${baseUrl}/preview-jr?jrId=${encodeURIComponent(assignment.jr_req_id)}`;
  const requestInput = buildRequestInputFromEmailRow(assignment);
  const attachmentNames = getAttachmentNames(attachments, requestInput);
  const technicianName = `${assignment.jr_asg_emp_no || acceptedBy.id || "-"} ${assignment.jr_asg_emp_name || acceptedBy.name || ""}`.trim();
  const subject = `[JR Online] Technician accepted JR ${assignment.jr_req_no}`;
  const approverText = approvers.map(
    (approver) =>
      `Approver ${approver.jr_appr_seq}: ${approver.jr_appr_emp_no || "-"} ${approver.jr_appr_name || ""} (${formatApprovalStatus(approver.jr_appr_status)})`.trim(),
  );
  const text = [
    `JR No.: ${assignment.jr_req_no}`,
    "Status: Technician accepted job",
    `Unit: ${assignment.jr_asg_unit || "-"}`,
    `Technician: ${technicianName}`,
    "Please continue tracking/processing this job in CMMS.",
    "",
    `Requester: ${assignment.jr_req_emp_no || "-"} ${assignment.jr_req_emp_name || ""}`.trim(),
    `Machine: ${assignment.jr_req_mc_code || "-"}`,
    `Department: ${assignment.jr_req_dept || "-"}`,
    `Cost Center: ${assignment.jr_req_cc || "-"}`,
    `Work Type: ${assignment.jr_req_work_type || "-"}`,
    `Attachment: ${attachmentNames}`,
    `Ranking: ${formatRanking(assignment.jr_req_rank || "")}`,
    `Detail: ${assignment.jr_req_detail || "-"}`,
    `Operation status: ${assignment.jr_req_op_status || "-"}`,
    "",
    "Approval timeline:",
    ...approverText,
    "",
    `Open JR: ${viewUrl}`,
  ].join("\n");
  const html = `
    <div style="font-family: Tahoma, Arial, sans-serif; color: #111827; line-height: 1.35;">
      <div style="max-width: 620px; border: 2px solid #c9c9c9; padding: 12px 14px; background: #ffffff;">
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 8px;">
          <tr>
            <td style="font-size: 17px; font-weight: 800; color: #16a34a; text-align: center;">
              JR No.${escapeHtml(assignment.jr_req_no)}
            </td>
            <td style="font-size: 17px; font-weight: 800; color: #16a34a; text-align: right;">
              Technician accepted job
            </td>
          </tr>
        </table>

        <div style="margin: 10px 0 16px; border: 1px solid #bbf7d0; background: #f0fdf4; color: #166534; padding: 12px; font-size: 14px; font-weight: 800;">
          Technician accepted this JR. Please continue tracking/processing this job in CMMS.
        </div>

        ${formLine("Unit", assignment.jr_asg_unit || "-")}
        ${formLine("Technician", technicianName)}
        ${formLine("Requester", `${assignment.jr_req_emp_no || "-"} ${assignment.jr_req_emp_name || ""}`.trim())}
        ${formLine("Machine", assignment.jr_req_mc_code || "-")}
        ${formLine("Department", assignment.jr_req_dept || "-")}
        ${formLine("Cost Center", assignment.jr_req_cc || "-")}
        ${formLine("Work Type", assignment.jr_req_work_type || "-")}
        ${formLine("Attachment", attachmentNames)}
        ${formLine("Ranking", formatRanking(assignment.jr_req_rank || ""))}
        ${detailLine("Detail", assignment.jr_req_detail || "-")}
        ${formLine("Operation status", assignment.jr_req_op_status || "-")}
        ${approvers.map((approver) =>
          formLine(
            `Approver ${approver.jr_appr_seq}`,
            `${approver.jr_appr_emp_no || "-"} ${approver.jr_appr_name || ""}`.trim(),
            formatApprovalStatus(approver.jr_appr_status),
          ),
        ).join("")}

        <div style="margin-top: 18px; border-top: 1px solid #e5e7eb; padding-top: 14px;">
          ${emailButton({
            href: viewUrl,
            label: "Open JR",
            color: "#111827",
            width: 108,
          })}
          <div style="clear: both; color: #6b7280; font-size: 12px; margin-top: 8px;">
            This notification was sent to the requester and admin/dispatcher.
          </div>
        </div>
      </div>
    </div>
  `;

  return await sendMail({
    to: recipientEmails.join(","),
    subject,
    text,
    html,
  });
}

export async function sendJrRecallNotificationEmailFromRequest({
  jrReqId,
  actorName,
  requestOrigin,
}: {
  jrReqId: string;
  actorName: string;
  requestOrigin?: string;
}) {
  const [request, recipients] = await Promise.all([
    getJrRequest(jrReqId),
    getRecallRecipients(jrReqId),
  ]);

  if (!request) {
    return {
      status: "skipped" as const,
      reason: "JR request was not found",
    };
  }

  const recipientEmails = Array.from(
    new Set(
      recipients
        .map((recipient) => recipient.emp_email_bus?.trim())
        .filter((email): email is string => Boolean(email)),
    ),
  );

  if (recipientEmails.length === 0) {
    return {
      status: "skipped" as const,
      reason: "Recall notification recipients were not found",
    };
  }

  const baseUrl = getAppBaseUrl(requestOrigin);
  const viewUrl = `${baseUrl}/preview-jr?jrId=${encodeURIComponent(jrReqId)}`;
  const subject = `[JR Online] JR ${request.jr_req_no} was recalled for revision`;
  const text = [
    `JR No.: ${request.jr_req_no}`,
    `Status: Recalled for revision`,
    `Action by: ${actorName}`,
    `Requester: ${request.jr_req_emp_no || "-"} ${request.jr_req_emp_name || ""}`.trim(),
    `Work type: ${request.jr_req_work_type || "-"}`,
    `Machine: ${request.jr_req_mc_code || "-"}`,
    "",
    "The requester has recalled this JR to revise the document. Previous email approval links have been revoked.",
    `View JR: ${viewUrl}`,
  ].join("\n");
  const html = `
    <div style="font-family: Tahoma, Arial, sans-serif; color: #111827; line-height: 1.45;">
      <div style="max-width: 640px; border: 1px solid #d1d5db; border-radius: 10px; overflow: hidden; background: #ffffff;">
        <div style="background: #111827; color: #ffffff; padding: 16px 18px;">
          <div style="font-size: 12px; letter-spacing: 2px; color: #fca5a5; font-weight: 700;">JR ONLINE</div>
          <div style="font-size: 22px; font-weight: 800; margin-top: 4px;">JR Recalled For Revision</div>
          <div style="font-size: 15px; color: #e5e7eb; margin-top: 4px;">JR No. ${escapeHtml(request.jr_req_no)}</div>
        </div>
        <div style="padding: 16px 18px;">
          ${decisionInfoLine("Action by", actorName)}
          ${decisionInfoLine("Requester", `${request.jr_req_emp_no || "-"} ${request.jr_req_emp_name || ""}`.trim())}
          ${decisionInfoLine("Work type", request.jr_req_work_type || "-")}
          ${decisionInfoLine("Machine", request.jr_req_mc_code || "-")}
          <div style="margin-top: 14px; border: 1px solid #fee2e2; border-radius: 8px; background: #fef2f2; color: #7f1d1d; padding: 12px; font-size: 14px; font-weight: 700;">
            This JR has been recalled for revision. Previous email approval links have been revoked.
          </div>
          <a href="${escapeHtml(viewUrl)}" style="display: inline-block; margin-top: 14px; background: #7f1d1d; color: #ffffff; padding: 10px 16px; border-radius: 6px; text-decoration: none; font-weight: 800;">
            View JR
          </a>
        </div>
      </div>
    </div>
  `;

  return await sendMail({
    to: recipientEmails.join(","),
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
  const approveUrl = `${baseUrl}/email-approval?token=${encodeURIComponent(tokens.APPROVED)}&action=APPROVED`;
  const reviseUrl = `${baseUrl}/email-approval?token=${encodeURIComponent(tokens.REVISE)}&action=REVISE`;
  const rejectUrl = `${baseUrl}/email-approval?token=${encodeURIComponent(tokens.REJECTED)}&action=REJECTED`;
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
      OR e.emp_scg_emp_id = r.jr_req_emp_no
    WHERE r.jr_req_id = ${jrReqId}
  `;

  return rows[0] ?? null;
}

async function getAssignmentRejectEmailRequest(assignmentId: string) {
  const rows = await prisma.$queryRaw<JrAssignmentRejectEmailRow[]>`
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
      CONVERT(varchar(30), a.jr_asg_id) AS jr_asg_id,
      a.jr_asg_unit,
      a.jr_asg_emp_no,
      a.jr_asg_emp_name,
      a.jr_asg_email,
      a.jr_asg_remark,
      requester.emp_email_bus AS requester_email
    FROM dbo.jr_assign a
    JOIN dbo.jr_req r
      ON r.jr_req_id = a.jr_asg_req_id
    LEFT JOIN dbo.emp_mstr requester
      ON requester.emp_person_num = r.jr_req_emp_no
      OR requester.emp_user_id = r.jr_req_emp_no
      OR requester.emp_scg_emp_id = r.jr_req_emp_no
    WHERE a.jr_asg_id = ${assignmentId}
  `;

  return rows[0] ?? null;
}

async function getAssignmentRejectRoleRecipients() {
  await ensureJrRoleTable();

  return await prisma.$queryRaw<JrRoleEmailRow[]>`
    SELECT jr_role_email
    FROM dbo.jr_role_user
    WHERE jr_role_status = ${"ACTIVE"}
      AND jr_role_role IN (${Prisma.join(ASSIGNMENT_NOTIFICATION_ROLES)})
      AND jr_role_email IS NOT NULL
      AND LTRIM(RTRIM(jr_role_email)) <> ''
  `;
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
      COALESCE(direct_emp.emp_email_bus, requester_manager.emp_manager_email) AS emp_email_bus
    FROM dbo.jr_appr ap
    OUTER APPLY (
      SELECT TOP (1)
        e.emp_email_bus
      FROM dbo.emp_mstr e
      WHERE e.emp_person_num = ap.jr_appr_emp_no
        OR e.emp_user_id = ap.jr_appr_emp_no
        OR e.emp_scg_emp_id = ap.jr_appr_emp_no
      ORDER BY
        CASE WHEN e.emp_scg_emp_id = ap.jr_appr_emp_no THEN 0 ELSE 1 END,
        e.emp_person_num ASC
    ) direct_emp
    OUTER APPLY (
      SELECT TOP (1)
        requester.emp_manager_email
      FROM dbo.jr_req r
      JOIN dbo.emp_mstr requester
        ON requester.emp_person_num = r.jr_req_emp_no
        OR requester.emp_user_id = r.jr_req_emp_no
        OR requester.emp_scg_emp_id = r.jr_req_emp_no
      WHERE r.jr_req_id = ap.jr_appr_req_id
        AND (
          requester.emp_manager_per_num = ap.jr_appr_emp_no
          OR requester.emp_manager_user_id = ap.jr_appr_emp_no
          OR requester.emp_manager_name = ap.jr_appr_name
        )
    ) requester_manager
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
        COALESCE(direct_emp.emp_email_bus, requester_manager.emp_manager_email) AS emp_email_bus
      FROM dbo.jr_appr ap
      OUTER APPLY (
        SELECT TOP (1)
          e.emp_email_bus
        FROM dbo.emp_mstr e
        WHERE e.emp_person_num = ap.jr_appr_emp_no
          OR e.emp_user_id = ap.jr_appr_emp_no
          OR e.emp_scg_emp_id = ap.jr_appr_emp_no
        ORDER BY
          CASE WHEN e.emp_scg_emp_id = ap.jr_appr_emp_no THEN 0 ELSE 1 END,
          e.emp_person_num ASC
      ) direct_emp
      OUTER APPLY (
        SELECT TOP (1)
          requester.emp_manager_email
        FROM dbo.jr_req r
        JOIN dbo.emp_mstr requester
          ON requester.emp_person_num = r.jr_req_emp_no
          OR requester.emp_user_id = r.jr_req_emp_no
          OR requester.emp_scg_emp_id = r.jr_req_emp_no
        WHERE r.jr_req_id = ap.jr_appr_req_id
          AND (
            requester.emp_manager_per_num = ap.jr_appr_emp_no
            OR requester.emp_manager_user_id = ap.jr_appr_emp_no
            OR requester.emp_manager_name = ap.jr_appr_name
          )
      ) requester_manager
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

async function getRecallRecipients(jrReqId: string) {
  return await prisma.$queryRaw<JrRecallRecipientRow[]>`
    SELECT e.emp_email_bus
    FROM dbo.jr_req r
    LEFT JOIN dbo.emp_mstr e
      ON e.emp_person_num = r.jr_req_emp_no
      OR e.emp_user_id = r.jr_req_emp_no
      OR e.emp_scg_emp_id = r.jr_req_emp_no
    WHERE r.jr_req_id = ${jrReqId}

    UNION

    SELECT e.emp_email_bus
    FROM dbo.jr_appr ap
    LEFT JOIN dbo.emp_mstr e
      ON e.emp_person_num = ap.jr_appr_emp_no
      OR e.emp_user_id = ap.jr_appr_emp_no
      OR e.emp_scg_emp_id = ap.jr_appr_emp_no
    WHERE ap.jr_appr_req_id = ${jrReqId}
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
          ${emailButton({
            href: approveUrl,
            label: "Approve",
            color: "#16a34a",
            width: 92,
          })}
          ${emailButton({
            href: reviseUrl,
            label: "Revise",
            color: "#f59e0b",
            width: 86,
          })}
          ${emailButton({
            href: rejectUrl,
            label: "Reject",
            color: "#7f1d1d",
            width: 86,
          })}
          ${emailButton({
            href: viewUrl,
            label: "Open JR",
            color: "#111827",
            width: 108,
          })}
          <span style="display: none;" aria-hidden="true">
            เปิดดูเอกสาร JR
          </span>
          <div style="color: #6b7280; font-size: 12px; margin-top: 4px;">
            หากท่านต้องการตรวจสอบข้อมูลเพิ่มเติม กรุณาคลิกที่ปุ่ม "Open JR" เพื่อดูรายละเอียดทั้งหมดของเอกสารนี้
          </div>
        </div>
      </div>
    </div>
  `;
}

function emailButton({
  href,
  label,
  color,
  width,
}: {
  href: string;
  label: string;
  color: string;
  width: number;
}) {
  const safeHref = escapeHtml(href);
  const safeLabel = escapeHtml(label);

  return `
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="left" style="border-collapse: separate; display: inline-table; margin: 0 6px 8px 0;">
      <tr>
        <td bgcolor="${color}" align="center" valign="middle" width="${width}" height="38" style="background-color: ${color}; border-radius: 6px; mso-padding-alt: 0;">
          <a href="${safeHref}" target="_blank" style="display: block; width: ${width}px; line-height: 38px; color: #ffffff; font-family: Tahoma, Arial, sans-serif; font-size: 13px; font-weight: 700; text-align: center; text-decoration: none;">
            <font color="#ffffff">${safeLabel}</font>
          </a>
        </td>
      </tr>
    </table>
  `;
}

function formLine(label: string, value: string, note = "") {
  return `
    <div style="margin: 9px 0; font-size: 14px;">
      <span style="display: inline-block; min-width: 155px; color: #0033ff; font-weight: 700;">
        ${escapeHtml(label)} :
      </span>
      <span style="color: #ff0000; font-weight: 700; white-space: pre-wrap;">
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

function buildRequestInputFromEmailRow(row: JrEmailRequestRow): JrRequestInput {
  return {
    requesterId: row.jr_req_emp_no || "",
    requesterName: row.jr_req_emp_name || "",
    requesterDepartment: row.jr_req_dept || "",
    requesterCostCenter: row.jr_req_cc || "",
    machineCode: row.jr_req_mc_code || "",
    machineName: "",
    problemCode: "",
    problemDetail: "",
    requestDate: row.jr_req_need_dt || "",
    accountingCostType: row.jr_req_cost_type || "",
    budgetNo: row.jr_req_budget_no || "",
    costElement: row.jr_req_ac_code || "",
    costElementName: row.jr_req_ac_name || "",
    workType: row.jr_req_work_type || "",
    approvers: "",
    ranking: row.jr_req_rank || "",
    workDetail: row.jr_req_detail || "",
    operationStatus: row.jr_req_op_status || "",
    attachmentTempIds: "",
    attachmentMeta: "",
  };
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

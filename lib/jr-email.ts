import { readFile, stat } from "fs/promises";
import { prisma } from "@/lib/db";
import { withFreshDb } from "@/lib/db-fresh";
import { Prisma } from "@/generated/prisma/client";
import { createApprovalTokens } from "@/lib/jr-approval-token";
import { createAssignmentToken } from "@/lib/jr-assignment-token";
import { getAppBaseUrl, sendMail } from "@/lib/mail";
import { ensureJrRoleTable } from "@/lib/roles";
import { ensureJrReferenceColumns } from "@/lib/jr-reference-columns";
import { ensureJrVisibilityColumn } from "@/lib/jr-visibility";
import { resolveUploadPath } from "@/lib/upload-paths";
import {
  ensureJrRequestColumns,
  parseCcRecipients,
  type JrRequestInput,
} from "@/lib/jr-request";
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
  jr_attach_path: string | null;
  jr_attach_type: string | null;
  jr_attach_size: number | null;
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
  jr_req_cc_name?: string | null;
  jr_req_mc_code: string | null;
  jr_req_mc_name?: string | null;
  jr_req_cost_type: string | null;
  jr_req_work_type: string | null;
  jr_req_target_unit?: string | null;
  jr_req_rank: string | null;
  jr_req_budget_no: string | null;
  jr_req_ac_code: string | null;
  jr_req_ac_name: string | null;
  jr_req_detail: string | null;
  jr_req_op_status: string | null;
  jr_req_cr_by: string | null;
  jr_req_cr_name?: string | null;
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

type JrDecisionActorRow = {
  actor_no: string | null;
  actor_name: string | null;
  acted_at: string | null;
  remark: string | null;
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
  creator_email: string | null;
  assigned_by_email: string | null;
};

type JrAssignmentRecallEmailInput = {
  jrReqId: string;
  jrNo: string;
  unit: string | null;
  technicianName: string;
  technicianEmail: string | null;
  reason: string;
  requestOrigin?: string;
};

type JrTechnicianAcceptReminderRow = JrEmailRequestRow & {
  jr_asg_id: string;
  jr_asg_unit: string | null;
  jr_asg_emp_no: string | null;
  jr_asg_emp_name: string | null;
  jr_asg_email: string | null;
  jr_asg_waiting_since: string | null;
  overdue_days: number | null;
};

type JrAssignmentMailTokenRow = {
  jr_asg_id: string;
  jr_asg_req_id: string;
  jr_asg_req_no: string | null;
  jr_asg_emp_no: string | null;
};

type JrRoleEmailRow = {
  jr_role_email: string | null;
  jr_role_role?: string | null;
};

type JrTeamMemberEmailRow = {
  jr_team_email: string | null;
};

type JrOverdueCenterRequestRow = JrEmailRequestRow & {
  jr_req_waiting_since: string | null;
  overdue_days?: number | null;
};

type JrOverdueApprovalRequestRow = JrEmailRequestRow & {
  jr_appr_id: string;
  jr_appr_seq: number;
  jr_appr_emp_no: string | null;
  jr_appr_name: string | null;
  emp_email_bus: string | null;
  jr_appr_waiting_since: string | null;
  overdue_days: number | null;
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

const CENTER_NOTIFICATION_ROLES = [
  "DISPATCHER",
  "C_NE1",
  "C_NKIE",
  "C_HK1",
  "C_HK",
  "C_NK1",
  "C_NK2",
] as const;

const CENTER_ADMIN_NOTIFICATION_ROLES = ["C_ADMIN"] as const;
const CENTER_OVERDUE_ADMIN_LOG_ACTION = "CENTER_OVERDUE_ADMIN_MAIL";
const CENTER_OVERDUE_ADMIN_DAYS = 3;
const CENTER_OVERDUE_PLANT_LOG_ACTION = "CENTER_PLANT_OVERDUE_MAIL";
const CENTER_OVERDUE_PLANT_DAYS = 1;
const TECHNICIAN_ACCEPT_REMINDER_LOG_ACTION = "TECHNICIAN_ACCEPT_REMINDER_MAIL";
const TECHNICIAN_ACCEPT_REMINDER_DAYS = 1;
const APPROVAL_REMINDER_LOG_ACTION = "APPROVAL_REMINDER_MAIL";
const APPROVAL_REMINDER_DAYS = 3;

const MAX_MAIL_ATTACHMENT_BYTES = 7 * 1024 * 1024;
const DEFAULT_CMMS_BASE_URL = "https://smartappce03.scgceramics.com/cmmsadmin2025/";

function getCmmsBaseUrl() {
  return (
    process.env.CMMS_BASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_CMMS_BASE_URL?.trim() ||
    DEFAULT_CMMS_BASE_URL
  );
}

type SendJrSubmittedEmailInput = {
  jrReqId: string;
  jrNo: string;
  requestOrigin?: string;
  requestInput: JrRequestInput;
  requester: SessionUser;
};

export async function sendJrSubmittedEmail(input: SendJrSubmittedEmailInput) {
  return await sendJrApprovalEmail({
    ...input,
    ccDelivery: "none",
  });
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
      ccRecipients: "",
      requestDate: request.jr_req_need_dt || "",
      accountingCostType: request.jr_req_cost_type || "",
      budgetNo: request.jr_req_budget_no || "",
      costElement: request.jr_req_ac_code || "",
      costElementName: request.jr_req_ac_name || "",
      workType: request.jr_req_work_type || "",
      targetUnit: "",
      targetPlant: "",
      approvers: "",
      ranking: request.jr_req_rank || "",
      workDetail: request.jr_req_detail || "",
      operationStatus: request.jr_req_op_status || "",
      attachmentTempIds: "",
      attachmentMeta: "",
      attachmentExistingTouched: "0",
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
    ccDelivery: targetSeq ? "none" : "view-only-copy",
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
  const [request, decision, assignmentDecision, approvers, attachments] = await Promise.all([
    getRequesterEmailRequest(jrReqId),
    getLatestDecisionApprover(jrReqId, action),
    getLatestAssignmentDecisionActor(jrReqId, action),
    getAllApprovers(jrReqId),
    getAttachments(jrReqId),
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
  const requestInput = buildRequestInputFromEmailRow(request);
  const { attachmentSummary, mailAttachments } = await buildMailAttachmentInfo(
    attachments,
    requestInput,
  );
  const decisionLabel = formatDecisionLabel(action, nextSeq);
  const actorName = assignmentDecision
    ? formatPersonDisplay(assignmentDecision.actor_name, assignmentDecision.actor_no)
    : decision
    ? formatPersonDisplay(decision.jr_appr_name, decision.jr_appr_emp_no)
    : "-";
  const actedAt = assignmentDecision?.acted_at || decision?.jr_appr_dt || "-";
  const displayRemark = getDisplayApprovalRemark(
    remark || assignmentDecision?.remark || decision?.jr_appr_remark || "",
  );
  const subject = `[JR Online] ${decisionLabel} JR ${request.jr_req_no}`;
  const text = [
    `JR No.${request.jr_req_no}`,
    `สถานะ: ${decisionLabel}`,
    `ผู้แจ้งงาน: ${formatPersonDisplay(request.jr_req_emp_name, request.jr_req_emp_no)}`,
    `แผนก/หน่วยงาน: ${request.jr_req_dept || "-"}`.trim(),
    `วันที่ผู้ขอต้องการ: ${request.jr_req_need_dt || "-"}`,
    `รหัสเครื่องจักร: ${request.jr_req_mc_code || "-"}`,
    `ประเภทค่าใช้จ่ายทางบัญชี: ${request.jr_req_cost_type || "-"}`,
    `เลขที่งบประมาณ: ${request.jr_req_budget_no || "-"}`,
    `Cost Center: ${request.jr_req_cc || "-"}`.trim(),
    `Cost Element: ${request.jr_req_ac_code || "-"} ${request.jr_req_ac_name || ""}`.trim(),
    `ประเภทงาน: ${request.jr_req_work_type || "-"}`,
    `ไฟล์แนบ: ${attachmentSummary}`,
    `Ranking: ${formatRanking(request.jr_req_rank || "")}`,
    `รายละเอียดงาน: ${request.jr_req_detail || "-"}`,
    `Operation status: ${request.jr_req_op_status || "-"}`,
    `ผู้ดำเนินการล่าสุด: ${actorName}`,
    `เวลาบันทึก: ${actedAt}`,
    `ความคิดเห็น: ${displayRemark || "-"}`,
    "",
    "ผู้อนุมัติ:",
    ...approvers.map(
      (approver) =>
        `ผู้อนุมัติ ${approver.jr_appr_seq}: ${formatPersonDisplay(approver.jr_appr_name, approver.jr_appr_emp_no)} (${formatApprovalStatus(approver.jr_appr_status)})`.trim(),
    ),
    "",
    `View JR: ${viewUrl}`,
  ].join("\n");
  const html = standardJrEmailHtml({
    jrNo: request.jr_req_no,
    title: decisionLabel,
    recipientName: formatPersonDisplay(request.jr_req_emp_name, request.jr_req_emp_no),
    request,
    attachmentNames: attachmentSummary,
    approvers,
    extraLines: [
      formLine("ผู้ดำเนินการล่าสุด", actorName),
      formLine("เวลาบันทึก", actedAt),
      formLine("ความคิดเห็น", displayRemark || "-"),
    ].join(""),
    actions: emailButton({
      href: viewUrl,
      label: "เปิดดู JR",
      color: "#111827",
      width: 108,
    }),
    footer: "กรุณาเปิดเอกสาร JR เพื่อตรวจสอบรายละเอียดและดำเนินการต่อ",
  });

  return await sendMailWithJrCc(jrReqId, {
    to: requesterEmail,
    subject,
    text,
    html,
    attachments: mailAttachments,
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

  const [request, attachments, approvers] = await Promise.all([
    getJrRequest(jrReqId),
    getAttachments(jrReqId),
    getAllApprovers(jrReqId),
  ]);

  if (!request) {
    return {
      status: "skipped" as const,
      reason: "JR request was not found",
    };
  }

  const baseUrl = getAppBaseUrl(requestOrigin);
  const viewUrl = `${baseUrl}/preview-jr?jrId=${encodeURIComponent(jrReqId)}`;
  const requestInput = buildRequestInputFromEmailRow(request);
  const { attachmentSummary, mailAttachments } = await buildMailAttachmentInfo(
    attachments,
    requestInput,
  );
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
  const unitLabel = formatAssignmentUnitForEmail(unit);
  const subject = `[JR Online] มอบหมายงาน ${unitLabel} / JR ${jrNo}`;
  const text = [
    `JR No.: ${jrNo}`,
    `Unit: ${unitLabel}`,
    `ช่างผู้รับงาน: ${technicianName}`,
    `ผู้แจ้งงาน: ${formatPersonDisplay(request.jr_req_emp_name, request.jr_req_emp_no)}`,
    `ประเภทงาน: ${request.jr_req_work_type || "-"}`,
    `รหัสเครื่องจักร: ${request.jr_req_mc_code || "-"}`,
    `รายละเอียดงาน: ${request.jr_req_detail || "-"}`,
    acceptUrl ? `รับงาน: ${acceptUrl}` : "",
    rejectUrl ? `ปฏิเสธงาน: ${rejectUrl}` : "",
    `เปิดดู JR: ${viewUrl}`,
  ].filter(Boolean).join("\n");
  let html = `
    <div style="font-family: Tahoma, Arial, sans-serif; color: #111827; line-height: 1.45;">
      <div style="max-width: 640px; border: 1px solid #d1d5db; border-radius: 10px; overflow: hidden; background: #ffffff;">
        <div style="background: #111827; color: #ffffff; padding: 16px 18px;">
          <div style="font-size: 12px; letter-spacing: 2px; color: #fca5a5; font-weight: 700;">JR ONLINE</div>
          <div style="font-size: 22px; font-weight: 800; margin-top: 4px;">มอบหมายงาน ${escapeHtml(unitLabel)}</div>
          <div style="font-size: 15px; color: #e5e7eb; margin-top: 4px;">JR No. ${escapeHtml(jrNo)}</div>
        </div>
        <div style="padding: 16px 18px;">
          ${decisionInfoLine("ผู้รับผิดชอบ", technicianName)}
          ${decisionInfoLine("ผู้แจ้งงาน", `${formatPersonDisplay(request.jr_req_emp_name, request.jr_req_emp_no)}`.trim())}
          ${decisionInfoLine("ประเภทงาน", request.jr_req_work_type || "-")}
          ${decisionInfoLine("รหัสเครื่องจักร", request.jr_req_mc_code || "-")}
          ${decisionInfoLine("รายละเอียด", request.jr_req_detail || "-")}
          <div style="margin-top: 18px; border-top: 1px solid #e5e7eb; padding-top: 14px;">
            ${acceptUrl ? emailButton({
              href: acceptUrl,
              label: "รับงาน",
              color: "#16a34a",
              width: 112,
            }) : ""}
            ${rejectUrl ? emailButton({
              href: rejectUrl,
              label: "ปฏิเสธงาน",
              color: "#7f1d1d",
              width: 112,
            }) : ""}
            ${emailButton({
              href: viewUrl,
              label: "เปิดดู JR",
              color: "#111827",
              width: 108,
            })}
            <div style="clear: both; color: #6b7280; font-size: 12px; margin-top: 8px;">
              กรุณายืนยันการรับงาน หากรับงานแล้วระบบจะบันทึกข้อมูลไปยัง CMMS
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  html = standardJrEmailHtml({
    jrNo,
    title: `มอบหมายงาน ${unitLabel}`,
    recipientName: technicianName,
    request,
    attachmentNames: attachmentSummary,
    approvers,
    extraLines: [
      formLine("หน่วยงาน", unitLabel),
      formLine("ช่างผู้รับงาน", technicianName),
    ].join(""),
    actions: [
      acceptUrl ? emailButton({
        href: acceptUrl,
        label: "รับงาน",
        color: "#16a34a",
        width: 112,
      }) : "",
      rejectUrl ? emailButton({
        href: rejectUrl,
        label: "ปฏิเสธงาน",
        color: "#7f1d1d",
        width: 112,
      }) : "",
      emailButton({
        href: viewUrl,
        label: "เปิดดู JR",
        color: "#111827",
        width: 108,
      }),
    ].join(""),
    footer: "กรุณายืนยันการรับงาน หากรับงานแล้วระบบจะบันทึกข้อมูลไปยัง CMMS",
  });

  return await sendMailWithJrCc(jrReqId, {
    to: email,
    subject,
    text,
    html,
    attachments: mailAttachments,
  }, {
    delivery: "view-only-copy",
  });
}

export async function sendJrAssignmentRecalledEmail({
  jrReqId,
  jrNo,
  unit,
  technicianName,
  technicianEmail,
  reason,
  requestOrigin,
}: JrAssignmentRecallEmailInput) {
  const email = technicianEmail?.trim();

  if (!email) {
    return {
      status: "skipped" as const,
      reason: "Technician email was not found",
    };
  }

  const [request, approvers] = await Promise.all([
    getJrRequest(jrReqId),
    getAllApprovers(jrReqId),
  ]);

  if (!request) {
    return {
      status: "skipped" as const,
      reason: "JR request was not found",
    };
  }

  const baseUrl = getAppBaseUrl(requestOrigin);
  const viewUrl = `${baseUrl}/preview-jr?jrId=${encodeURIComponent(jrReqId)}`;
  const unitLabel = formatAssignmentUnitForEmail(unit);
  const subject = `[JR Online] ดึงงานกลับ / JR ${jrNo}`;
  const text = [
    `JR No.: ${jrNo}`,
    `หน่วยงาน: ${unitLabel}`,
    `ช่างผู้รับงานเดิม: ${technicianName}`,
    `เหตุผลในการดึงงานกลับ: ${reason || "-"}`,
    "สถานะ: งานนี้ถูกดึงกลับไปยัง Center เพื่อมอบหมายใหม่ กรุณาไม่ดำเนินการต่อจากเมลมอบหมายเดิม",
    `เปิดดู JR: ${viewUrl}`,
  ].join("\n");
  const html = standardJrEmailHtml({
    jrNo,
    title: "ดึงงานกลับจากช่าง",
    recipientName: technicianName,
    request,
    attachmentNames: "กรุณากด Open JR เพื่อดูไฟล์แนบในเว็บ",
    approvers,
    extraLines: [
      formLine("หน่วยงาน", unitLabel),
      formLine("ช่างผู้รับงานเดิม", technicianName),
      formLine("เหตุผลในการดึงงานกลับ", reason || "-"),
      formLine("สถานะ", "งานนี้ถูกดึงกลับไปยัง Center เพื่อมอบหมายใหม่ กรุณาไม่ดำเนินการต่อจากเมลมอบหมายเดิม"),
    ].join(""),
    actions: emailButton({
      href: viewUrl,
      label: "Open JR",
      color: "#111827",
      width: 108,
    }),
    footer: "อีเมลนี้แจ้งเฉพาะช่างที่ถูกดึงงานกลับ ไม่ต้องกดรับงานหรือ Reject จากเมลมอบหมายเดิม",
    subjectLine: `ดึงงานกลับ / JR ${jrNo}`,
    introText: "ระบบ JR Online ขอแจ้งว่างานที่เคยมอบหมายให้ท่านถูกดึงกลับไปยัง Center เพื่อมอบหมายใหม่",
  });

  return await sendMailWithJrCc(jrReqId, {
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
  const { attachmentSummary, mailAttachments } = await buildMailAttachmentInfo(
    attachments,
    requestInput,
  );
  const attachmentNames = attachmentSummary;
  const reason = remark.trim() || assignment.jr_asg_remark || "-";
  const technicianName = formatPersonDisplay(assignment.jr_asg_emp_name, assignment.jr_asg_emp_no);
  const assignmentUnitLabel = formatAssignmentUnitForEmail(assignment.jr_asg_unit);
  const subject = `[JR Online] Technician rejected JR ${assignment.jr_req_no}`;
  const approverText = approvers.map(
    (approver) =>
      `Approver ${approver.jr_appr_seq}: ${formatPersonDisplay(approver.jr_appr_name, approver.jr_appr_emp_no)} (${formatApprovalStatus(approver.jr_appr_status)})`.trim(),
  );
  const text = [
    `JR No.: ${assignment.jr_req_no}`,
    `สถานะ: ช่างปฏิเสธรับงาน`,
    `Unit: ${assignmentUnitLabel}`,
    `ช่างผู้รับงาน: ${technicianName}`,
    `เหตุผลการปฏิเสธ: ${reason}`,
    `ผู้ปฏิเสธงาน: ${formatPersonDisplay(rejectedBy.name, rejectedBy.username)}`,
    "",
    `ผู้แจ้งงาน: ${formatPersonDisplay(requesterName, assignment.jr_req_emp_no)}`,
    `รหัสเครื่องจักร: ${assignment.jr_req_mc_code || "-"}`,
    `แผนก/หน่วยงาน: ${assignment.jr_req_dept || "-"}`,
    `Cost Center: ${assignment.jr_req_cc || "-"}`,
    `ประเภทค่าใช้จ่ายทางบัญชี: ${assignment.jr_req_cost_type || "-"}`,
    `เลขที่งบประมาณ: ${assignment.jr_req_budget_no || "-"}`,
    `Cost Element: ${assignment.jr_req_ac_code || "-"} ${assignment.jr_req_ac_name || ""}`.trim(),
    `ประเภทงาน: ${assignment.jr_req_work_type || "-"}`,
    `ไฟล์แนบ: ${attachmentSummary}`,
    `Ranking: ${formatRanking(assignment.jr_req_rank || "")}`,
    `รายละเอียดงาน: ${assignment.jr_req_detail || "-"}`,
    `Operation status: ${assignment.jr_req_op_status || "-"}`,
    "",
    "ผู้อนุมัติ:",
    ...approverText,
    "",
    `เปิดดู JR: ${viewUrl}`,
    requesterEmail ? `อีเมลถึงผู้แจ้ง: ${mailRequesterUrl}` : "",
  ].filter(Boolean).join("\n");
  let html = `
    <div style="font-family: Tahoma, Arial, sans-serif; color: #111827; line-height: 1.35;">
      <div style="max-width: 620px; border: 2px solid #c9c9c9; padding: 12px 14px; background: #ffffff;">
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 8px;">
          <tr>
            <td style="font-size: 17px; font-weight: 800; color: #cc0000; text-align: center;">
              JR No.${escapeHtml(assignment.jr_req_no)}
            </td>
            <td style="font-size: 17px; font-weight: 800; color: #cc0000; text-align: right;">
              ช่างปฏิเสธรับงาน
            </td>
          </tr>
        </table>

        <div style="margin: 10px 0 16px; border: 1px solid #fecaca; background: #fef2f2; color: #7f1d1d; padding: 12px; font-size: 14px; font-weight: 800;">
          ช่างไม่รับงานเพราะ: ${escapeHtml(reason)}
        </div>

        ${formLine("Unit", assignmentUnitLabel)}
        ${formLine("ช่างผู้รับงาน", technicianName)}
        ${formLine("ผู้ปฏิเสธงาน", formatPersonDisplay(rejectedBy.name, rejectedBy.username))}
        ${formLine("ชื่อผู้แจ้งงาน", formatPersonDisplay(requesterName, assignment.jr_req_emp_no))}
        ${formLine("รหัสเครื่องจักร", assignment.jr_req_mc_code || "-")}
        ${formLine("แผนก/หน่วยงาน", assignment.jr_req_dept || "-")}
        ${formLine("ประเภทค่าใช้จ่ายทางบัญชี", assignment.jr_req_cost_type || "-")}
        ${formLine("Cost Center", assignment.jr_req_cc || "-")}
        ${formLine("เลขที่งบประมาณ", assignment.jr_req_budget_no || "-")}
        ${formLine("Cost Element", assignment.jr_req_ac_code || "-", assignment.jr_req_ac_name || "G/L : Name Cost Element")}
        ${formLine("ประเภทงาน", assignment.jr_req_work_type || "-")}
        ${formLine("ไฟล์แนบ", attachmentNames)}
        ${formLine("Ranking", formatRanking(assignment.jr_req_rank || ""))}
        ${detailHighlightLine("รายละเอียดงาน", formatDetailWithMachine(assignment), formatMachineForDetail(assignment))}
        ${formLine("Operation status", assignment.jr_req_op_status || "-")}
        ${approvers.map((approver) =>
          formLine(
            `ผู้อนุมัติ ${approver.jr_appr_seq}`,
            `${formatPersonDisplay(approver.jr_appr_name, approver.jr_appr_emp_no)}`.trim(),
            formatApprovalStatus(approver.jr_appr_status),
          ),
        ).join("")}

        <div style="margin-top: 18px; border-top: 1px solid #e5e7eb; padding-top: 14px;">
          ${emailButton({
            href: viewUrl,
            label: "เปิดดู JR",
            color: "#111827",
            width: 108,
          })}
          ${requesterEmail ? emailButton({
            href: mailRequesterUrl,
            label: "อีเมลถึงผู้แจ้ง",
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

  html = standardJrEmailHtml({
    jrNo: assignment.jr_req_no,
    title: "ช่างปฏิเสธรับงาน",
    recipientName: "ผู้แจ้งงานและผู้มอบหมายงาน",
    request: assignment,
    attachmentNames: attachmentSummary,
    approvers,
    extraLines: [
      `<div style="margin: 10px 0 16px; border: 1px solid #fecaca; background: #fef2f2; color: #7f1d1d; padding: 12px; font-size: 14px; font-weight: 800;">ช่างปฏิเสธรับงาน: ${escapeHtml(reason)}</div>`,
      formLine("หน่วยงาน", assignmentUnitLabel),
      formLine("ช่างผู้รับงาน", technicianName),
      formLine("ผู้ปฏิเสธงาน", formatPersonDisplay(rejectedBy.name, rejectedBy.username)),
    ].join(""),
    actions: [
      emailButton({
        href: viewUrl,
        label: "เปิดดู JR",
        color: "#111827",
        width: 108,
      }),
      requesterEmail ? emailButton({
        href: mailRequesterUrl,
        label: "อีเมลถึงผู้แจ้ง",
        color: "#7f1d1d",
        width: 142,
      }) : "",
    ].join(""),
    footer: "ผู้มอบหมายงานสามารถตรวจสอบเหตุผลและมอบหมายงานให้ช่างใหม่ได้",
  });

  return await sendMailWithJrCc(assignment.jr_req_id, {
    to: recipientEmails.join(","),
    subject,
    text,
    html,
    attachments: mailAttachments,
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

  const [roleRecipients, adminRecipients, teamRecipients, attachments, approvers] = await Promise.all([
    getAssignmentAcceptedRoleRecipients(assignment.jr_req_no),
    getCenterRoleRecipients(CENTER_ADMIN_NOTIFICATION_ROLES),
    getAssignmentTeamMemberEmails(assignmentId),
    getAttachments(assignment.jr_req_id),
    getAllApprovers(assignment.jr_req_id),
  ]);
  const recipientEmails = Array.from(
    new Set(
      [
        assignment.creator_email?.trim(),
        assignment.requester_email?.trim(),
        assignment.assigned_by_email?.trim(),
        assignment.jr_asg_email?.trim(),
        ...adminRecipients.map((recipient) => recipient.jr_role_email?.trim()),
        ...roleRecipients.map((recipient) => recipient.jr_role_email?.trim()),
      ].filter((email): email is string => Boolean(email)),
    ),
  );
  const ccEmails = Array.from(
    new Set(
      teamRecipients
        .map((recipient) => recipient.jr_team_email?.trim())
        .filter((email): email is string => Boolean(email))
        .filter((email) => !recipientEmails.includes(email)),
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
  const cmmsUrl = getCmmsBaseUrl();
  const requestInput = buildRequestInputFromEmailRow(assignment);
  const { attachmentSummary, mailAttachments } = await buildMailAttachmentInfo(
    attachments,
    requestInput,
  );
  const technicianName = formatPersonDisplay(
    assignment.jr_asg_emp_name || acceptedBy.name,
    acceptedBy.username || assignment.jr_asg_emp_no || acceptedBy.id,
  );
  const assignmentUnitLabel = formatAssignmentUnitForEmail(assignment.jr_asg_unit);
  const subject = `[JR Online] Technician accepted JR ${assignment.jr_req_no}`;
  const approverText = approvers.map(
    (approver) =>
      `Approver ${approver.jr_appr_seq}: ${formatPersonDisplay(approver.jr_appr_name, approver.jr_appr_emp_no)} (${formatApprovalStatus(approver.jr_appr_status)})`.trim(),
  );
  const text = [
    `JR No.: ${assignment.jr_req_no}`,
    "สถานะ: ช่างรับงานแล้ว",
    `Unit: ${assignmentUnitLabel}`,
    `ช่างผู้รับงาน: ${technicianName}`,
    "กรุณาติดตามหรือดำเนินการต่อใน CMMS",
    "",
    `ผู้แจ้งงาน: ${formatPersonDisplay(assignment.jr_req_emp_name, assignment.jr_req_emp_no)}`,
    `รหัสเครื่องจักร: ${assignment.jr_req_mc_code || "-"}`,
    `แผนก/หน่วยงาน: ${assignment.jr_req_dept || "-"}`,
    `Cost Center: ${assignment.jr_req_cc || "-"}`,
    `ประเภทงาน: ${assignment.jr_req_work_type || "-"}`,
    `ไฟล์แนบ: ${attachmentSummary}`,
    `Ranking: ${formatRanking(assignment.jr_req_rank || "")}`,
    `รายละเอียดงาน: ${assignment.jr_req_detail || "-"}`,
    `Operation status: ${assignment.jr_req_op_status || "-"}`,
    "",
    "ผู้อนุมัติ:",
    ...approverText,
    "",
    `เปิดดู JR: ${viewUrl}`,
  ].join("\n");
  let html = `
    <div style="font-family: Tahoma, Arial, sans-serif; color: #111827; line-height: 1.35;">
      <div style="max-width: 620px; border: 2px solid #c9c9c9; padding: 12px 14px; background: #ffffff;">
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 8px;">
          <tr>
            <td style="font-size: 17px; font-weight: 800; color: #16a34a; text-align: center;">
              JR No.${escapeHtml(assignment.jr_req_no)}
            </td>
            <td style="font-size: 17px; font-weight: 800; color: #16a34a; text-align: right;">
              ช่างรับงานแล้ว
            </td>
          </tr>
        </table>

        <div style="margin: 10px 0 16px; border: 1px solid #bbf7d0; background: #f0fdf4; color: #166534; padding: 12px; font-size: 14px; font-weight: 800;">
          ช่างเทคนิคได้ยอมรับงาน JR นี้แล้ว โปรดดำเนินการติดตาม/ประมวลผลงานนี้ต่อไปในระบบ CMMS
        </div>

        ${formLine("Unit", assignmentUnitLabel)}
        ${formLine("Technician", technicianName)}
        ${formLine("Requester", formatPersonDisplay(assignment.jr_req_emp_name, assignment.jr_req_emp_no))}
        ${formLine("Machine", assignment.jr_req_mc_code || "-")}
        ${formLine("Department", assignment.jr_req_dept || "-")}
        ${formLine("Cost Center", assignment.jr_req_cc || "-")}
        ${formLine("Work Type", assignment.jr_req_work_type || "-")}
        ${formLine("Attachment", attachmentSummary)}
        ${formLine("Ranking", formatRanking(assignment.jr_req_rank || ""))}
        ${detailHighlightLine("รายละเอียดงาน", formatDetailWithMachine(assignment), formatMachineForDetail(assignment))}
        ${formLine("Operation status", assignment.jr_req_op_status || "-")}
        ${approvers.map((approver) =>
          formLine(
            `Approver ${approver.jr_appr_seq}`,
            `${formatPersonDisplay(approver.jr_appr_name, approver.jr_appr_emp_no)}`.trim(),
            formatApprovalStatus(approver.jr_appr_status),
          ),
        ).join("")}

        <div style="margin-top: 18px; border-top: 1px solid #e5e7eb; padding-top: 14px;">
          ${emailButton({
            href: viewUrl,
            label: "เปิดดู JR",
            color: "#111827",
            width: 108,
          })}
          <div style="clear: both; color: #6b7280; font-size: 12px; margin-top: 8px;">
            อีเมลนี้ส่งถึงผู้แจ้งงานและผู้ดูแล/ผู้มอบหมายงาน
          </div>
        </div>
      </div>
    </div>
  `;

  html = standardJrEmailHtml({
    jrNo: assignment.jr_req_no,
    title: "ช่างรับงานแล้ว",
    recipientName: "ผู้แจ้งงานและผู้มอบหมายงาน",
    request: assignment,
    attachmentNames: attachmentSummary,
    approvers,
    extraLines: [
      `<div style="margin: 10px 0 16px; border: 1px solid #bbf7d0; background: #f0fdf4; color: #166534; padding: 12px; font-size: 14px; font-weight: 800;">ช่างรับงานนี้แล้ว กรุณาติดตามหรือดำเนินการต่อใน CMMS</div>`,
      formLine("หน่วยงาน", assignmentUnitLabel),
      formLine("ช่างผู้รับงาน", technicianName),
    ].join(""),
    actions: [
      emailButton({
        href: viewUrl,
        label: "เปิดดู JR",
        color: "#111827",
        width: 108,
      }),
      emailButton({
        href: cmmsUrl,
        label: "Open CMMS",
        color: "#047857",
        width: 116,
      }),
    ].join(""),
    footer: "อีเมลนี้ส่งถึงผู้แจ้งงานและผู้ดูแล/ผู้มอบหมายงาน",
  });

  return await sendMailWithJrCc(assignment.jr_req_id, {
    to: recipientEmails.join(","),
    cc: ccEmails.join(",") || undefined,
    subject,
    text,
    html,
    attachments: mailAttachments,
  });
}

export async function sendJrReadyForAssignmentEmailFromRequest({
  jrReqId,
  requestOrigin,
}: {
  jrReqId: string;
  requestOrigin?: string;
}) {
  const [request, approvers, attachments] = await Promise.all([
    getJrRequest(jrReqId),
    getAllApprovers(jrReqId),
    getAttachments(jrReqId),
  ]);

  if (!request) {
    return {
      status: "skipped" as const,
      reason: "JR request was not found",
    };
  }

  const centerRoles = getCenterNotificationRolesForJrNo(
    request.jr_req_no,
    request.jr_req_target_unit || request.jr_req_work_type,
  );
  const roleRecipients = await getCenterRoleRecipients(centerRoles);
  const fallbackRecipients = roleRecipients.length > 0
    ? []
    : await getCenterRoleRecipientsFallback(centerRoles);
  const broadFallbackRecipients =
    roleRecipients.length > 0 || fallbackRecipients.length > 0
      ? []
      : await getCenterRoleRecipients(getPlantAgnosticCenterRoles(centerRoles));
  const directFallbackRecipients =
    roleRecipients.length > 0 || fallbackRecipients.length > 0 || broadFallbackRecipients.length > 0
      ? []
      : await getCenterRoleRecipientsDirect(centerRoles);
  const recipientEmails = Array.from(
    new Set(
      [
        ...roleRecipients,
        ...fallbackRecipients,
        ...broadFallbackRecipients,
        ...directFallbackRecipients,
      ]
        .map((recipient) => recipient.jr_role_email?.trim())
        .filter((email): email is string => Boolean(email)),
    ),
  );

  if (recipientEmails.length === 0) {
    console.warn("[mail] center assignment notification skipped", {
      jrNo: request.jr_req_no,
      roles: centerRoles,
      fallbackRoles: getPlantAgnosticCenterRoles(centerRoles),
      reason: "Center recipients were not found",
    });
    await markCenterAssignmentNotificationSkipped(
      request.jr_req_id,
      request.jr_req_no,
      centerRoles,
      "Center recipients were not found",
    ).catch((error) => {
      console.error("[mail] center assignment notification skip log failed", error);
    });

    return {
      status: "skipped" as const,
      reason: "Center recipients were not found",
    };
  }

  console.log("[mail] center assignment notification recipients", {
    jrNo: request.jr_req_no,
    roles: centerRoles,
    to: recipientEmails,
  });

  const baseUrl = getAppBaseUrl(requestOrigin);
  const viewUrl = `${baseUrl}/assigned-jr?jrId=${encodeURIComponent(jrReqId)}`;
  const requestInput = buildRequestInputFromEmailRow(request);
  const { attachmentSummary, mailAttachments } = await buildMailAttachmentInfo(
    attachments,
    requestInput,
  );
  const subject = `[JR Online] JR ${request.jr_req_no} approved and ready for Center`;
  const approverText = approvers.map(
    (approver) =>
      `Approver ${approver.jr_appr_seq}: ${formatPersonDisplay(approver.jr_appr_name, approver.jr_appr_emp_no)} (${formatApprovalStatus(approver.jr_appr_status)})`.trim(),
  );
  const text = [
    `JR No.: ${request.jr_req_no}`,
    "Status: Approved, waiting for assignment",
    `Requester: ${formatPersonDisplay(request.jr_req_emp_name, request.jr_req_emp_no)}`,
    `Machine: ${request.jr_req_mc_code || "-"}`,
    `Cost Center: ${request.jr_req_cc || "-"}`,
    `Work Type: ${request.jr_req_work_type || "-"}`,
    `Detail: ${request.jr_req_detail || "-"}`,
    "",
    "Approval timeline:",
    ...approverText,
    "",
    `Open assignment queue: ${viewUrl}`,
  ].join("\n");
  let html = `
    <div style="font-family: Tahoma, Arial, sans-serif; color: #111827; line-height: 1.35;">
      <div style="max-width: 620px; border: 2px solid #c9c9c9; padding: 12px 14px; background: #ffffff;">
        <div style="font-size: 18px; font-weight: 800; color: #cc0000; margin-bottom: 10px;">
          JR No.${escapeHtml(request.jr_req_no)} - รอมอบหมายงานที่ Center
        </div>
        ${detailHighlightLine("รายละเอียดงาน", formatDetailWithMachine(request), formatMachineForDetail(request))}
        ${formLine("Requester", `${formatPersonDisplay(request.jr_req_emp_name, request.jr_req_emp_no)}`.trim())}
        ${formLine("Machine", request.jr_req_mc_code || "-")}
        ${formLine("Cost Center", request.jr_req_cc || "-")}
        ${formLine("Work Type", request.jr_req_work_type || "-")}
        ${approvers.map((approver) => approverStatusLine(approver)).join("")}
        <div style="margin-top: 18px; border-top: 1px solid #e5e7eb; padding-top: 14px;">
          ${emailButton({
            href: viewUrl,
            label: "เปิดหน้า Center",
            color: "#7f1d1d",
            width: 120,
          })}
          <div style="clear: both; color: #6b7280; font-size: 12px; margin-top: 8px;">
            อีเมลนี้ส่งถึงผู้ใช้ Center ของ Plant นี้
          </div>
        </div>
      </div>
    </div>
  `;

  html = standardJrEmailHtml({
    jrNo: request.jr_req_no,
    title: "รอมอบหมายงานที่ Center",
    recipientName: "ผู้ใช้ Center",
    request,
    attachmentNames: attachmentSummary,
    approvers,
    actions: emailButton({
      href: viewUrl,
      label: "เปิดหน้า Center",
      color: "#7f1d1d",
      width: 120,
    }),
    footer: "อีเมลนี้ส่งถึงผู้ใช้ Center ของ Plant นี้",
  });

  const result = await sendMailWithJrCc(jrReqId, {
    to: recipientEmails.join(","),
    subject,
    text,
    html,
    attachments: mailAttachments,
  }, {
    delivery: "none",
  });

  console.log("[mail] center assignment notification result", {
    jrNo: request.jr_req_no,
    result,
  });

  await markCenterAssignmentNotificationSent(
    request.jr_req_id,
    request.jr_req_no,
    recipientEmails,
  ).catch((error) => {
    console.error("[mail] center assignment notification log failed", error);
  });

  return result;
}

export async function sendJrCenterTransferEmail({
  jrReqId,
  toUnit,
  targetPlantCode,
  requestOrigin,
}: {
  jrReqId: string;
  toUnit: "M" | "UT" | "ENG";
  targetPlantCode: string;
  requestOrigin?: string;
}) {
  const [request, approvers, attachments] = await Promise.all([
    getJrRequest(jrReqId),
    getAllApprovers(jrReqId),
    getAttachments(jrReqId),
  ]);

  if (!request) {
    return {
      status: "skipped" as const,
      reason: "JR request was not found",
    };
  }

  const centerRoles = getCenterTransferNotificationRolesForJrNo(`${targetPlantCode}-`, toUnit);
  const roleRecipients = await getCenterRoleRecipients(centerRoles);
  const fallbackRecipients = roleRecipients.length > 0
    ? []
    : await getCenterRoleRecipientsFallback(centerRoles);
  const directFallbackRecipients = roleRecipients.length > 0 || fallbackRecipients.length > 0
    ? []
    : await getCenterRoleRecipientsDirect(centerRoles);
  const recipientEmails = Array.from(
    new Set(
      [...roleRecipients, ...fallbackRecipients, ...directFallbackRecipients]
        .map((recipient) => recipient.jr_role_email?.trim())
        .filter((email): email is string => Boolean(email)),
    ),
  );

  if (recipientEmails.length === 0) {
    console.warn("[mail] center transfer notification skipped", {
      jrNo: request.jr_req_no,
      toUnit,
      roles: centerRoles,
      reason: "Target Center recipients were not found",
    });

    return {
      status: "skipped" as const,
      reason: "Target Center recipients were not found",
    };
  }

  const baseUrl = getAppBaseUrl(requestOrigin);
  const viewUrl = `${baseUrl}/assigned-jr?jrId=${encodeURIComponent(jrReqId)}`;
  const requestInput = buildRequestInputFromEmailRow(request);
  const { attachmentSummary, mailAttachments } = await buildMailAttachmentInfo(
    attachments,
    requestInput,
  );
  const title = "ได้รับมอบหมายงานที่ Center ของMaintenance";
  const unitLabel = toUnit === "M" ? "Maintenance" : toUnit === "UT" ? "Utility" : "Engineering";
  const subject = `[JR Online] JR ${request.jr_req_no} ${title}`;
  const text = [
    `JR No.: ${request.jr_req_no}`,
    `Status: ${title}`,
    `Center ปลายทาง: ${unitLabel}`,
    `Requester: ${formatPersonDisplay(request.jr_req_emp_name, request.jr_req_emp_no)}`,
    `Machine: ${request.jr_req_mc_code || "-"}`,
    `Detail: ${request.jr_req_detail || "-"}`,
    "",
    `เปิดหน้า Center: ${viewUrl}`,
  ].join("\n");
  const html = standardJrEmailHtml({
    jrNo: request.jr_req_no,
    title,
    recipientName: "ผู้ใช้ Center",
    request,
    attachmentNames: attachmentSummary,
    approvers,
    extraLines: formLine("Center ปลายทาง", unitLabel),
    actions: emailButton({
      href: viewUrl,
      label: "เปิดหน้า Center",
      color: "#7f1d1d",
      width: 120,
    }),
    footer: `อีเมลนี้ส่งถึงผู้ใช้ Center ${unitLabel} ของ Plant ที่เกี่ยวข้อง`,
  });

  const result = await sendMailWithJrCc(jrReqId, {
    to: recipientEmails.join(","),
    subject,
    text,
    html,
    attachments: mailAttachments,
  }, {
    delivery: "none",
  });

  console.log("[mail] center transfer notification result", {
    jrNo: request.jr_req_no,
    toUnit,
    roles: centerRoles,
    result,
  });

  return result;
}

export async function sendJrReadyForAssignmentEmailByJrNo({
  jrNo,
  requestOrigin,
}: {
  jrNo: string;
  requestOrigin?: string;
}) {
  const rows = await prisma.$queryRaw<Array<{
    jr_req_id: string;
    jr_req_status: string | null;
  }>>`
    SELECT TOP (1)
      CONVERT(varchar(30), jr_req_id) AS jr_req_id,
      jr_req_status
    FROM dbo.jr_req
    WHERE jr_req_no = ${jrNo}
      AND jr_req_status IN (${"WAIT_ASSIGN"}, ${"APPROVED"}, ${"TEC_REJECT"})
  `;
  const request = rows[0];

  if (!request) {
    return {
      status: "skipped" as const,
      reason: "JR request is not waiting for Center assignment",
    };
  }

  return await sendJrReadyForAssignmentEmailFromRequest({
    jrReqId: request.jr_req_id,
    requestOrigin,
  });
}

export async function sendOverdueCenterAdminNotifications({
  requestOrigin,
  dryRun = false,
  detail = false,
}: {
  requestOrigin?: string;
  dryRun?: boolean;
  detail?: boolean;
} = {}) {
  await ensureJrVisibilityColumn();
  const [requests, roleRecipients] = await Promise.all([
    getOverdueCenterRequestsForAdminNotification(),
    getCenterRoleRecipients(CENTER_ADMIN_NOTIFICATION_ROLES),
  ]);
  const adminEmails = Array.from(
    new Set(
      roleRecipients
        .map((recipient) => recipient.jr_role_email?.trim())
        .filter((email): email is string => Boolean(email)),
    ),
  );

  if (requests.length === 0 || adminEmails.length === 0) {
    return {
      status: "skipped" as const,
      notified: 0,
      reason: requests.length === 0
        ? "No overdue Center JR requests"
        : "Center admin recipients were not found",
    };
  }

  let notified = 0;
  const details: Array<Record<string, unknown>> = [];

  for (const request of requests) {
    if (dryRun) {
      if (detail) {
        details.push(buildReminderDetail({
          jrNo: request.jr_req_no,
          recipientName: "C_ADMIN",
          recipientEmail: adminEmails.join(", "),
          waitingSince: request.jr_req_waiting_since,
          overdueDays: request.overdue_days,
          target: "centerAdmin",
        }));
      }
      notified += 1;
      continue;
    }

    const [attachments, approvers] = await Promise.all([
      getAttachments(request.jr_req_id),
      getAllApprovers(request.jr_req_id),
    ]);
    const baseUrl = getAppBaseUrl(requestOrigin);
    const viewUrl = `${baseUrl}/assigned-jr?jrId=${encodeURIComponent(request.jr_req_id)}`;
    const requestInput = buildRequestInputFromEmailRow(request);
    const { attachmentSummary, mailAttachments } = await buildMailAttachmentInfo(
      attachments,
      requestInput,
    );
    const subject = `[JR Online] ค้างที่ Center เกิน ${CENTER_OVERDUE_ADMIN_DAYS} วัน / JR ${request.jr_req_no}`;
    const text = [
      `JR No.: ${request.jr_req_no}`,
      `สถานะ: ค้างที่ Center เกิน ${CENTER_OVERDUE_ADMIN_DAYS} วัน`,
      `ค้างตั้งแต่: ${request.jr_req_waiting_since || "-"}`,
      `ผู้แจ้งงาน: ${formatPersonDisplay(request.jr_req_emp_name, request.jr_req_emp_no)}`.trim(),
      `รหัสเครื่องจักร: ${request.jr_req_mc_code || "-"}`,
      `Cost Center: ${request.jr_req_cc || "-"}`,
      `ประเภทงาน: ${request.jr_req_work_type || "-"}`,
      `รายละเอียดงาน: ${request.jr_req_detail || "-"}`,
      "",
      `เปิดหน้า Center: ${viewUrl}`,
    ].join("\n");
    const html = standardJrEmailHtml({
      jrNo: request.jr_req_no,
      title: `ค้างที่ Center เกิน ${CENTER_OVERDUE_ADMIN_DAYS} วัน`,
      recipientName: "ผู้ดูแลระบบ",
      request,
      attachmentNames: attachmentSummary,
      approvers,
      extraLines: [
        `<div style="margin: 10px 0 16px; border: 1px solid #fed7aa; background: #fff7ed; color: #9a3412; padding: 12px; font-size: 14px; font-weight: 800;">JR นี้ค้างที่ Center เกิน ${CENTER_OVERDUE_ADMIN_DAYS} วัน</div>`,
        formLine("ค้างตั้งแต่", request.jr_req_waiting_since || "-"),
      ].join(""),
      actions: emailButton({
        href: viewUrl,
        label: "เปิดหน้า Center",
        color: "#7f1d1d",
        width: 120,
      }),
      footer: "อีเมลนี้ส่งถึง C_ADMIN เนื่องจาก JR ยังรอมอบหมายงานที่ Center",
    });

    await sendMailWithJrCc(request.jr_req_id, {
      to: adminEmails.join(","),
      subject,
      text,
      html,
      attachments: mailAttachments,
    });
    await markOverdueCenterAdminNotificationSent(request.jr_req_id, request.jr_req_no);
    notified += 1;
  }

  return {
    status: dryRun ? "dry-run" as const : "sent" as const,
    notified,
    dryRun,
    ...(detail ? { details } : {}),
  };
}

export async function sendOverdueCenterPlantNotifications({
  requestOrigin,
  dryRun = false,
  detail = false,
}: {
  requestOrigin?: string;
  dryRun?: boolean;
  detail?: boolean;
} = {}) {
  await ensureJrVisibilityColumn();
  const requests = await getOverdueCenterRequestsForPlantNotification();

  if (requests.length === 0) {
    return {
      status: "skipped" as const,
      notified: 0,
      skipped: 0,
      reason: "No overdue Center Plant JR requests",
    };
  }

  let notified = 0;
  let skipped = 0;
  const details: Array<Record<string, unknown>> = [];

  for (const request of requests) {
    const centerRoles = getCenterNotificationRolesForJrNo(
      request.jr_req_no,
      request.jr_req_target_unit || request.jr_req_work_type,
    );
    const roleRecipients = await getCenterRoleRecipients(centerRoles);
    const fallbackRecipients = roleRecipients.length > 0
      ? []
      : await getCenterRoleRecipientsFallback(centerRoles);
    const broadFallbackRecipients =
      roleRecipients.length > 0 || fallbackRecipients.length > 0
        ? []
        : await getCenterRoleRecipients(getPlantAgnosticCenterRoles(centerRoles));
    const directFallbackRecipients =
      roleRecipients.length > 0 || fallbackRecipients.length > 0 || broadFallbackRecipients.length > 0
        ? []
        : await getCenterRoleRecipientsDirect(centerRoles);
    const recipientEmails = Array.from(
      new Set(
        [
          ...roleRecipients,
          ...fallbackRecipients,
          ...broadFallbackRecipients,
          ...directFallbackRecipients,
        ]
          .map((recipient) => recipient.jr_role_email?.trim())
          .filter((email): email is string => Boolean(email)),
      ),
    );

    if (recipientEmails.length === 0) {
      if (detail) {
        details.push(buildReminderDetail({
          jrNo: request.jr_req_no,
          recipientName: "Center Plant",
          recipientEmail: "",
          waitingSince: request.jr_req_waiting_since,
          overdueDays: request.overdue_days,
          target: "centerPlant",
          status: "skipped",
          reason: "Center recipients were not found",
        }));
      }
      skipped += 1;
      continue;
    }

    if (dryRun) {
      if (detail) {
        details.push(buildReminderDetail({
          jrNo: request.jr_req_no,
          recipientName: "Center Plant",
          recipientEmail: recipientEmails.join(", "),
          waitingSince: request.jr_req_waiting_since,
          overdueDays: request.overdue_days,
          target: "centerPlant",
        }));
      }
      notified += 1;
      continue;
    }

    const [attachments, approvers] = await Promise.all([
      getAttachments(request.jr_req_id),
      getAllApprovers(request.jr_req_id),
    ]);
    const baseUrl = getAppBaseUrl(requestOrigin);
    const viewUrl = `${baseUrl}/assigned-jr?jrId=${encodeURIComponent(request.jr_req_id)}`;
    const requestInput = buildRequestInputFromEmailRow(request);
    const { attachmentSummary, mailAttachments } = await buildMailAttachmentInfo(
      attachments,
      requestInput,
    );
    const overdueDays = request.overdue_days ?? CENTER_OVERDUE_PLANT_DAYS;
    const subject = `[JR Online] ค้างที่ Center เกิน ${overdueDays} วัน / JR ${request.jr_req_no}`;
    const text = [
      `JR No.: ${request.jr_req_no}`,
      `สถานะ: ค้างที่ Center เกิน ${overdueDays} วัน`,
      `ค้างตั้งแต่: ${request.jr_req_waiting_since || "-"}`,
      `ผู้สร้างเอกสาร: ${formatCreatorDisplay(request)}`,
      `ผู้แจ้งงาน: ${formatPersonDisplay(request.jr_req_emp_name, request.jr_req_emp_no)}`.trim(),
      `รหัสเครื่องจักร: ${formatMachineForEmail(request)}`,
      `Cost Center: ${formatCostCenterForEmail(request)}`,
      `ประเภทงาน: ${request.jr_req_work_type || "-"}`,
      `รายละเอียดงาน: ${formatDetailWithMachine(request)}`,
      "",
      `เปิดหน้า Center: ${viewUrl}`,
    ].join("\n");
    const html = standardJrEmailHtml({
      jrNo: request.jr_req_no,
      title: `ค้างที่ Center เกิน ${overdueDays} วัน`,
      recipientName: "ผู้ใช้ Center",
      request,
      attachmentNames: attachmentSummary,
      approvers,
      extraLines: [
        `<div style="margin: 10px 0 16px; border: 1px solid #fed7aa; background: #fff7ed; color: #9a3412; padding: 12px; font-size: 14px; font-weight: 800;">JR นี้ค้างที่ Center เกิน ${overdueDays} วัน กรุณาตรวจสอบและมอบหมายงาน</div>`,
        formLine("ค้างตั้งแต่", request.jr_req_waiting_since || "-"),
      ].join(""),
      actions: emailButton({
        href: viewUrl,
        label: "เปิดหน้า Center",
        color: "#7f1d1d",
        width: 120,
      }),
      footer: "อีเมลนี้ส่งถึง Center ของ Plant เนื่องจาก JR ยังรอมอบหมายงานที่ Center",
    });

    const result = await sendMailWithJrCc(request.jr_req_id, {
      to: recipientEmails.join(","),
      subject,
      text,
      html,
      attachments: mailAttachments,
    });

    if (result.status === "sent") {
      await markOverdueCenterPlantNotificationSent(
        request.jr_req_id,
        request.jr_req_no,
        recipientEmails,
        overdueDays,
      );
      notified += 1;
    } else {
      skipped += 1;
    }
  }

  return {
    status: dryRun ? "dry-run" as const : notified > 0 ? "sent" as const : "skipped" as const,
    notified,
    skipped,
    dryRun,
    ...(detail ? { details } : {}),
  };
}

export async function sendOverdueApprovalReminderNotifications({
  requestOrigin,
  dryRun = false,
  detail = false,
}: {
  requestOrigin?: string;
  dryRun?: boolean;
  detail?: boolean;
} = {}) {
  await ensureJrReferenceColumns();
  await ensureJrVisibilityColumn();

  const requests = await getOverdueApprovalRequestsForReminder();

  if (requests.length === 0) {
    return {
      status: "skipped" as const,
      notified: 0,
      skipped: 0,
      reason: "No overdue approval JR requests",
    };
  }

  let notified = 0;
  let skipped = 0;
  const details: Array<Record<string, unknown>> = [];

  for (const request of requests) {
    const approverEmail = request.emp_email_bus?.trim();

    if (!approverEmail) {
      if (detail) {
        details.push(buildReminderDetail({
          jrNo: request.jr_req_no,
          recipientName: formatPersonDisplay(request.jr_appr_name, request.jr_appr_emp_no),
          recipientEmail: "",
          waitingSince: request.jr_appr_waiting_since,
          overdueDays: request.overdue_days,
          target: `approverStep${request.jr_appr_seq}`,
          status: "skipped",
          reason: "Approver email was not found",
        }));
      }
      skipped += 1;
      continue;
    }

    if (dryRun) {
      if (detail) {
        details.push(buildReminderDetail({
          jrNo: request.jr_req_no,
          recipientName: formatPersonDisplay(request.jr_appr_name, request.jr_appr_emp_no),
          recipientEmail: approverEmail,
          waitingSince: request.jr_appr_waiting_since,
          overdueDays: request.overdue_days,
          target: `approverStep${request.jr_appr_seq}`,
        }));
      }
      notified += 1;
      continue;
    }

    const [attachments, approvers] = await Promise.all([
      getAttachments(request.jr_req_id),
      getAllApprovers(request.jr_req_id),
    ]);
    const baseUrl = getAppBaseUrl(requestOrigin);
    const viewUrl = `${baseUrl}/preview-jr?jrId=${encodeURIComponent(request.jr_req_id)}`;
    const tokens = await createApprovalTokens({
      jrReqId: request.jr_req_id,
      jrApprId: request.jr_appr_id,
      empNo: request.jr_appr_emp_no || "",
      createdBy: "SYSTEM",
    });
    const approveUrl = `${baseUrl}/email-approval?token=${encodeURIComponent(tokens.APPROVED)}&action=APPROVED`;
    const reviseUrl = `${baseUrl}/email-approval?token=${encodeURIComponent(tokens.REVISE)}&action=REVISE`;
    const rejectUrl = `${baseUrl}/email-approval?token=${encodeURIComponent(tokens.REJECTED)}&action=REJECTED`;
    const requestInput = buildRequestInputFromEmailRow(request);
    const { attachmentSummary, mailAttachments } = await buildMailAttachmentInfo(
      attachments,
      requestInput,
    );
    const approverName = formatPersonDisplay(request.jr_appr_name, request.jr_appr_emp_no);
    const overdueDays = request.overdue_days ?? APPROVAL_REMINDER_DAYS;
    const subject = `[JR Online] Reminder: รออนุมัติ JR ${request.jr_req_no} เกิน ${overdueDays} วัน`;
    const text = [
      `เรียน ${approverName}`,
      `เรื่อง แจ้งเตือน JR รออนุมัติเกิน ${overdueDays} วัน`,
      "",
      `JR No.: ${request.jr_req_no}`,
      `ผู้อนุมัติปัจจุบัน: ${approverName}`,
      `ค้างตั้งแต่: ${request.jr_appr_waiting_since || "-"}`,
      `ผู้สร้างเอกสาร: ${formatCreatorDisplay(request)}`,
      `ผู้แจ้งงาน: ${formatPersonDisplay(request.jr_req_emp_name, request.jr_req_emp_no)}`,
      `แผนก: ${request.jr_req_dept || "-"}`,
      `รหัสเครื่องจักร: ${formatMachineForEmail(request)}`,
      `ประเภทค่าใช้จ่าย: ${request.jr_req_cost_type || "-"}`,
      `Cost Center: ${formatCostCenterForEmail(request)}`,
      `Cost Element: ${formatCostElementForEmail(request)}`,
      `Ranking: ${formatRanking(request.jr_req_rank || "")}`,
      `รายละเอียดงาน: ${formatDetailWithMachine(request)}`,
      `ไฟล์แนบ: ${attachmentSummary}`,
      "",
      `Approve: ${approveUrl}`,
      `Revise: ${reviseUrl}`,
      `Reject: ${rejectUrl}`,
      `เปิดดู JR: ${viewUrl}`,
    ].join("\n");
    const html = standardJrEmailHtml({
      jrNo: request.jr_req_no,
      title: `แจ้งเตือนรออนุมัติเกิน ${overdueDays} วัน`,
      recipientName: approverName,
      request,
      attachmentNames: attachmentSummary,
      approvers,
      extraLines: [
        `<div style="margin: 10px 0 16px; border: 1px solid #fecaca; background: #fef2f2; color: #991b1b; padding: 12px; font-size: 14px; font-weight: 800;">JR นี้รออนุมัติจากท่านเกิน ${overdueDays} วันแล้ว กรุณาตรวจสอบและดำเนินการ</div>`,
        formLine("ผู้อนุมัติปัจจุบัน", approverName),
        formLine("ค้างตั้งแต่", request.jr_appr_waiting_since || "-"),
      ].join(""),
      actions: [
        emailButton({
          href: approveUrl,
          label: "Approve",
          color: "#16a34a",
          width: 92,
        }),
        emailButton({
          href: reviseUrl,
          label: "Revise",
          color: "#f59e0b",
          width: 86,
        }),
        emailButton({
          href: rejectUrl,
          label: "Reject",
          color: "#dc2626",
          width: 86,
        }),
        emailButton({
          href: viewUrl,
          label: "เปิดดู JR",
          color: "#111827",
          width: 108,
        }),
      ].join(""),
      footer: `อีเมลนี้เป็นการแจ้งเตือนอัตโนมัติ เนื่องจาก JR ค้างอนุมัติเกิน ${APPROVAL_REMINDER_DAYS} วัน`,
    });

    const result = await sendMailWithJrCc(request.jr_req_id, {
      to: approverEmail,
      subject,
      text,
      html,
      attachments: mailAttachments,
    }, {
      delivery: "view-only-copy",
    });

    if (result.status === "sent") {
      await markOverdueApprovalReminderSent(request);
      notified += 1;
    } else {
      skipped += 1;
    }
  }

  return {
    status: dryRun ? "dry-run" as const : notified > 0 ? "sent" as const : "skipped" as const,
    notified,
    skipped,
    dryRun,
    ...(detail ? { details } : {}),
  };
}

export async function sendOverdueTechnicianAcceptReminderNotifications({
  requestOrigin,
  dryRun = false,
  detail = false,
}: {
  requestOrigin?: string;
  dryRun?: boolean;
  detail?: boolean;
} = {}) {
  await ensureJrVisibilityColumn();
  const assignments = await getOverdueTechnicianAcceptAssignmentsForReminder();

  if (assignments.length === 0) {
    return {
      status: "skipped" as const,
      notified: 0,
      skipped: 0,
      reason: "No overdue technician accept assignments",
    };
  }

  let notified = 0;
  let skipped = 0;
  const details: Array<Record<string, unknown>> = [];

  for (const assignment of assignments) {
    const technicianEmail = assignment.jr_asg_email?.trim();

    if (!technicianEmail) {
      if (detail) {
        details.push(buildReminderDetail({
          jrNo: assignment.jr_req_no,
          recipientName: formatPersonDisplay(assignment.jr_asg_emp_name, assignment.jr_asg_emp_no),
          recipientEmail: "",
          waitingSince: assignment.jr_asg_waiting_since,
          overdueDays: assignment.overdue_days,
          target: `assignment${assignment.jr_asg_id}`,
          status: "skipped",
          reason: "Technician email was not found",
          unit: formatAssignmentUnitForEmail(assignment.jr_asg_unit),
        }));
      }
      skipped += 1;
      continue;
    }

    if (dryRun) {
      if (detail) {
        details.push(buildReminderDetail({
          jrNo: assignment.jr_req_no,
          recipientName: formatPersonDisplay(assignment.jr_asg_emp_name, assignment.jr_asg_emp_no),
          recipientEmail: technicianEmail,
          waitingSince: assignment.jr_asg_waiting_since,
          overdueDays: assignment.overdue_days,
          target: `assignment${assignment.jr_asg_id}`,
          unit: formatAssignmentUnitForEmail(assignment.jr_asg_unit),
        }));
      }
      notified += 1;
      continue;
    }

    const [attachments, approvers] = await Promise.all([
      getAttachments(assignment.jr_req_id),
      getAllApprovers(assignment.jr_req_id),
    ]);
    const baseUrl = getAppBaseUrl(requestOrigin);
    const viewUrl = `${baseUrl}/preview-jr?jrId=${encodeURIComponent(assignment.jr_req_id)}`;
    const assignmentToken = assignment.jr_asg_emp_no
      ? await createAssignmentToken({
          assignmentId: assignment.jr_asg_id,
          jrReqId: assignment.jr_req_id,
          jrReqNo: assignment.jr_req_no,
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
    const requestInput = buildRequestInputFromEmailRow(assignment);
    const { attachmentSummary, mailAttachments } = await buildMailAttachmentInfo(
      attachments,
      requestInput,
    );
    const technicianName = formatPersonDisplay(assignment.jr_asg_emp_name, assignment.jr_asg_emp_no);
    const unitLabel = formatAssignmentUnitForEmail(assignment.jr_asg_unit);
    const overdueDays = assignment.overdue_days ?? TECHNICIAN_ACCEPT_REMINDER_DAYS;
    const subject = `[JR Online] Reminder: รอช่างรับงานเกิน ${overdueDays} วัน / JR ${assignment.jr_req_no}`;
    const text = [
      `เรียน ${technicianName}`,
      `เรื่อง แจ้งเตือนงาน JR รอรับงานเกิน ${overdueDays} วัน`,
      "",
      `JR No.: ${assignment.jr_req_no}`,
      `หน่วยงาน: ${unitLabel}`,
      `ช่างผู้รับงาน: ${technicianName}`,
      `ค้างตั้งแต่: ${assignment.jr_asg_waiting_since || "-"}`,
      `ผู้สร้างเอกสาร: ${formatCreatorDisplay(assignment)}`,
      `ผู้แจ้งงาน: ${formatPersonDisplay(assignment.jr_req_emp_name, assignment.jr_req_emp_no)}`,
      `รหัสเครื่องจักร: ${formatMachineForEmail(assignment)}`,
      `Cost Center: ${formatCostCenterForEmail(assignment)}`,
      `ประเภทงาน: ${assignment.jr_req_work_type || "-"}`,
      `รายละเอียดงาน: ${formatDetailWithMachine(assignment)}`,
      `ไฟล์แนบ: ${attachmentSummary}`,
      "",
      acceptUrl ? `รับงาน: ${acceptUrl}` : "",
      rejectUrl ? `ปฏิเสธงาน: ${rejectUrl}` : "",
      `เปิดดู JR: ${viewUrl}`,
    ].filter(Boolean).join("\n");
    const html = standardJrEmailHtml({
      jrNo: assignment.jr_req_no,
      title: `แจ้งเตือนรอช่างรับงานเกิน ${overdueDays} วัน`,
      recipientName: technicianName,
      request: assignment,
      attachmentNames: attachmentSummary,
      approvers,
      extraLines: [
        `<div style="margin: 10px 0 16px; border: 1px solid #fed7aa; background: #fff7ed; color: #9a3412; padding: 12px; font-size: 14px; font-weight: 800;">งานนี้รอช่างรับงานเกิน ${overdueDays} วันแล้ว กรุณายืนยันรับงานหรือปฏิเสธงาน</div>`,
        formLine("หน่วยงาน", unitLabel),
        formLine("ช่างผู้รับงาน", technicianName),
        formLine("ค้างตั้งแต่", assignment.jr_asg_waiting_since || "-"),
      ].join(""),
      actions: [
        acceptUrl ? emailButton({
          href: acceptUrl,
          label: "รับงาน",
          color: "#16a34a",
          width: 112,
        }) : "",
        rejectUrl ? emailButton({
          href: rejectUrl,
          label: "ปฏิเสธงาน",
          color: "#7f1d1d",
          width: 112,
        }) : "",
        emailButton({
          href: viewUrl,
          label: "เปิดดู JR",
          color: "#111827",
          width: 108,
        }),
      ].join(""),
      footer: `อีเมลนี้เป็นการแจ้งเตือนอัตโนมัติ เนื่องจากงานค้างรับเกิน ${TECHNICIAN_ACCEPT_REMINDER_DAYS} วัน`,
    });

    const result = await sendMailWithJrCc(assignment.jr_req_id, {
      to: technicianEmail,
      subject,
      text,
      html,
      attachments: mailAttachments,
    }, {
      delivery: "view-only-copy",
    });

    if (result.status === "sent") {
      await markOverdueTechnicianAcceptReminderSent(assignment);
      notified += 1;
    } else {
      skipped += 1;
    }
  }

  return {
    status: dryRun ? "dry-run" as const : notified > 0 ? "sent" as const : "skipped" as const,
    notified,
    skipped,
    dryRun,
    ...(detail ? { details } : {}),
  };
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
  const [request, recipients, attachments, approvers] = await Promise.all([
    getJrRequest(jrReqId),
    getRecallRecipients(jrReqId),
    getAttachments(jrReqId),
    getAllApprovers(jrReqId),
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
  const requestInput = buildRequestInputFromEmailRow(request);
  const { attachmentSummary, mailAttachments } = await buildMailAttachmentInfo(
    attachments,
    requestInput,
  );
  const subject = `[JR Online] JR ${request.jr_req_no} was recalled for revision`;
  const text = [
    `JR No.: ${request.jr_req_no}`,
    `Status: Recalled for revision`,
    `Action by: ${actorName}`,
    `Requester: ${formatPersonDisplay(request.jr_req_emp_name, request.jr_req_emp_no)}`.trim(),
    `Work type: ${request.jr_req_work_type || "-"}`,
    `Machine: ${request.jr_req_mc_code || "-"}`,
    "",
    "The requester has recalled this JR to revise the document. Previous email approval links have been revoked.",
    `View JR: ${viewUrl}`,
  ].join("\n");
  let html = `
    <div style="font-family: Tahoma, Arial, sans-serif; color: #111827; line-height: 1.45;">
      <div style="max-width: 640px; border: 1px solid #d1d5db; border-radius: 10px; overflow: hidden; background: #ffffff;">
        <div style="background: #111827; color: #ffffff; padding: 16px 18px;">
          <div style="font-size: 12px; letter-spacing: 2px; color: #fca5a5; font-weight: 700;">JR ONLINE</div>
          <div style="font-size: 22px; font-weight: 800; margin-top: 4px;">เรียกเอกสารกลับมาแก้ไข</div>
          <div style="font-size: 15px; color: #e5e7eb; margin-top: 4px;">JR No. ${escapeHtml(request.jr_req_no)}</div>
        </div>
        <div style="padding: 16px 18px;">
          ${decisionInfoLine("Action by", actorName)}
          ${decisionInfoLine("Requester", `${formatPersonDisplay(request.jr_req_emp_name, request.jr_req_emp_no)}`.trim())}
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

  html = standardJrEmailHtml({
    jrNo: request.jr_req_no,
    title: "เรียกเอกสารกลับมาแก้ไข",
    recipientName: "ผู้เกี่ยวข้อง",
    request,
    attachmentNames: attachmentSummary,
    approvers,
    extraLines: [
      formLine("ผู้ดำเนินการ", actorName),
      `<div style="margin: 10px 0 16px; border: 1px solid #fecaca; background: #fef2f2; color: #7f1d1d; padding: 12px; font-size: 14px; font-weight: 800;">JR นี้ถูกเรียกกลับมาแก้ไข ลิงก์อนุมัติเดิมถูกยกเลิกแล้ว</div>`,
    ].join(""),
    actions: emailButton({
      href: viewUrl,
      label: "เปิดดู JR",
      color: "#111827",
      width: 108,
    }),
    footer: "กรุณาเปิดเอกสาร JR เพื่อตรวจสอบข้อมูลล่าสุด",
  });

  return await sendMailWithJrCc(jrReqId, {
    to: recipientEmails.join(","),
    subject,
    text,
    html,
    attachments: mailAttachments,
  });
}

type JrCcDelivery = "header" | "view-only-copy" | "none";

async function sendJrApprovalEmail(
  input: SendJrSubmittedEmailInput & {
    targetSeq?: number;
    ccDelivery?: JrCcDelivery;
  },
) {
  await ensureJrReferenceColumns();
  await ensureJrRequestColumns();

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
  const mailAttachments = await buildMailAttachments(attachments);
  const skippedAttachmentNames = attachments
    .filter((attachment) => !mailAttachments.some((mailAttachment) => mailAttachment.filename === attachment.jr_attach_org_name))
    .map((attachment) => attachment.jr_attach_org_name);
  const attachmentSummary = skippedAttachmentNames.length > 0
    ? `${attachmentNames} (Skipped over 7MB or unavailable: ${skippedAttachmentNames.join(", ")})`
    : attachmentNames;
  console.log("[mail] approval attachment summary", {
    jrReqId: input.jrReqId,
    jrNo: input.jrNo,
    dbAttachmentCount: attachments.length,
    mailAttachmentCount: mailAttachments.length,
    skippedAttachmentNames,
  });
  const [allApprovers, dbRequest] = await Promise.all([
    getAllApprovers(input.jrReqId),
    getJrRequest(input.jrReqId),
  ]);
  const text = buildTextEmail({
    input,
    requesterName,
    createdDate,
    attachmentNames: attachmentSummary,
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
    attachmentNames: attachmentSummary,
    viewUrl,
    approveUrl,
    reviseUrl,
    rejectUrl,
    approver,
    allApprovers,
    requestOverride: dbRequest ?? undefined,
  });

  return await sendMailWithJrCc(input.jrReqId, {
    to: approverEmail,
    subject,
    text,
    html,
    attachments: mailAttachments,
  }, {
    delivery: input.ccDelivery ?? "view-only-copy",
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
      cc.cc_desc_eng AS jr_req_cc_name,
      r.jr_req_mc_code,
      mc.tmm_mc_name AS jr_req_mc_name,
      r.jr_req_cost_type,
      r.jr_req_work_type,
      r.jr_req_rank,
      r.jr_req_budget_no,
      r.jr_req_ac_code,
      r.jr_req_ac_name,
      r.jr_req_detail,
      r.jr_req_op_status,
      r.jr_req_cr_by,
      creator.creator_name AS jr_req_cr_name,
      r.jr_req_status,
      e.emp_email_bus
    FROM dbo.jr_req r
    LEFT JOIN dbo.emp_mstr e
      ON e.emp_person_num = r.jr_req_emp_no
      OR e.emp_user_id = r.jr_req_emp_no
      OR e.emp_scg_emp_id = r.jr_req_emp_no
    OUTER APPLY (
      SELECT TOP (1)
        cc.cc_desc_eng
      FROM dbo.cc_mstr cc
      WHERE LTRIM(RTRIM(cc.cc_ctr)) = LTRIM(RTRIM(r.jr_req_cc))
        OR REPLACE(LTRIM(RTRIM(cc.cc_ctr)), '-', '') = REPLACE(LTRIM(RTRIM(r.jr_req_cc)), '-', '')
      ORDER BY
        CASE WHEN LTRIM(RTRIM(cc.cc_ctr)) = LTRIM(RTRIM(r.jr_req_cc)) THEN 0 ELSE 1 END,
        cc.cc_ctr ASC
    ) cc
    OUTER APPLY (
      SELECT TOP (1)
        mc.tmm_mc_name
      FROM dbo.tmm_mc_mstr mc
      WHERE LTRIM(RTRIM(mc.tmm_mc_code)) = LTRIM(RTRIM(r.jr_req_mc_code))
      ORDER BY mc.tmm_mc_code ASC
    ) mc
    OUTER APPLY (
      SELECT TOP (1)
        NULLIF(LTRIM(RTRIM(CONCAT(
          COALESCE(emp.emp_th_firstname, emp.emp_en_firstname, ''),
          ' ',
          COALESCE(emp.emp_th_lastname, emp.emp_en_lastname, '')
        ))), '') AS creator_name
      FROM dbo.emp_mstr emp
      WHERE emp.emp_person_num = r.jr_req_cr_by
        OR emp.emp_scg_emp_id = r.jr_req_cr_by
        OR emp.emp_user_id = r.jr_req_cr_by
        OR emp.emp_email_bus = r.jr_req_cr_by
      ORDER BY
        CASE WHEN emp.emp_user_id = r.jr_req_cr_by THEN 0 ELSE 1 END,
        emp.emp_person_num ASC
    ) creator
    WHERE r.jr_req_id = ${jrReqId}
  `;

  return rows[0] ?? null;
}

async function getAssignmentRejectEmailRequest(assignmentId: string) {
  await ensureJrRoleTable();

  const rows = await prisma.$queryRaw<JrAssignmentRejectEmailRow[]>`
    SELECT TOP (1)
      CONVERT(varchar(30), r.jr_req_id) AS jr_req_id,
      r.jr_req_no,
      CONVERT(varchar(10), r.jr_req_need_dt, 23) AS jr_req_need_dt,
      r.jr_req_emp_no,
      r.jr_req_emp_name,
      r.jr_req_dept,
      r.jr_req_cc,
      cc.cc_desc_eng AS jr_req_cc_name,
      r.jr_req_mc_code,
      mc.tmm_mc_name AS jr_req_mc_name,
      r.jr_req_cost_type,
      r.jr_req_work_type,
      r.jr_req_rank,
      r.jr_req_budget_no,
      r.jr_req_ac_code,
      r.jr_req_ac_name,
      r.jr_req_detail,
      r.jr_req_op_status,
      r.jr_req_cr_by,
      creator.creator_name AS jr_req_cr_name,
      r.jr_req_status,
      CONVERT(varchar(30), a.jr_asg_id) AS jr_asg_id,
      a.jr_asg_unit,
      a.jr_asg_emp_no,
      a.jr_asg_emp_name,
      a.jr_asg_email,
      a.jr_asg_remark,
      requester.emp_email_bus AS requester_email,
      creator.emp_email_bus AS creator_email,
      COALESCE(dispatcher_role.jr_role_email, dispatcher.emp_email_bus) AS assigned_by_email
    FROM dbo.jr_assign a
    JOIN dbo.jr_req r
      ON r.jr_req_id = a.jr_asg_req_id
    LEFT JOIN dbo.emp_mstr requester
      ON requester.emp_person_num = r.jr_req_emp_no
      OR requester.emp_user_id = r.jr_req_emp_no
      OR requester.emp_scg_emp_id = r.jr_req_emp_no
    OUTER APPLY (
      SELECT TOP (1)
        cc.cc_desc_eng
      FROM dbo.cc_mstr cc
      WHERE LTRIM(RTRIM(cc.cc_ctr)) = LTRIM(RTRIM(r.jr_req_cc))
        OR REPLACE(LTRIM(RTRIM(cc.cc_ctr)), '-', '') = REPLACE(LTRIM(RTRIM(r.jr_req_cc)), '-', '')
      ORDER BY
        CASE WHEN LTRIM(RTRIM(cc.cc_ctr)) = LTRIM(RTRIM(r.jr_req_cc)) THEN 0 ELSE 1 END,
        cc.cc_ctr ASC
    ) cc
    OUTER APPLY (
      SELECT TOP (1)
        mc.tmm_mc_name
      FROM dbo.tmm_mc_mstr mc
      WHERE LTRIM(RTRIM(mc.tmm_mc_code)) = LTRIM(RTRIM(r.jr_req_mc_code))
      ORDER BY mc.tmm_mc_code ASC
    ) mc
    OUTER APPLY (
      SELECT TOP (1)
        NULLIF(LTRIM(RTRIM(CONCAT(
          COALESCE(emp.emp_th_firstname, emp.emp_en_firstname, ''),
          ' ',
          COALESCE(emp.emp_th_lastname, emp.emp_en_lastname, '')
        ))), '') AS creator_name
        , emp.emp_email_bus
      FROM dbo.emp_mstr emp
      WHERE emp.emp_person_num = r.jr_req_cr_by
        OR emp.emp_scg_emp_id = r.jr_req_cr_by
        OR emp.emp_user_id = r.jr_req_cr_by
        OR emp.emp_email_bus = r.jr_req_cr_by
      ORDER BY
        CASE WHEN emp.emp_user_id = r.jr_req_cr_by THEN 0 ELSE 1 END,
        emp.emp_person_num ASC
    ) creator
    OUTER APPLY (
      SELECT TOP (1) l.jr_log_by
      FROM dbo.jr_log l
      WHERE l.jr_log_req_id = a.jr_asg_req_id
        AND l.jr_log_action = ${"ASSIGN"}
        AND l.jr_log_remark LIKE CONCAT(
          ${"%"},
          a.jr_asg_unit,
          ${":"},
          a.jr_asg_emp_no,
          ${"%"},
        )
      ORDER BY l.jr_log_dt DESC, l.jr_log_id DESC
    ) dispatcher_log
    OUTER APPLY (
      SELECT TOP (1)
        NULLIF(LTRIM(RTRIM(role_user.jr_role_email)), '') AS jr_role_email
      FROM dbo.jr_role_user role_user
      WHERE UPPER(LTRIM(RTRIM(role_user.jr_role_status))) = ${"ACTIVE"}
        AND (
          role_user.jr_role_emp_no = COALESCE(dispatcher_log.jr_log_by, a.jr_asg_cr_by)
          OR role_user.jr_role_username = COALESCE(dispatcher_log.jr_log_by, a.jr_asg_cr_by)
          OR role_user.jr_role_email = COALESCE(dispatcher_log.jr_log_by, a.jr_asg_cr_by)
        )
      ORDER BY
        CASE WHEN role_user.jr_role_username = COALESCE(dispatcher_log.jr_log_by, a.jr_asg_cr_by) THEN 0 ELSE 1 END,
        role_user.jr_role_id ASC
    ) dispatcher_role
    OUTER APPLY (
      SELECT TOP (1)
        NULLIF(LTRIM(RTRIM(emp.emp_email_bus)), '') AS emp_email_bus
      FROM dbo.emp_mstr emp
      WHERE emp.emp_person_num = COALESCE(dispatcher_log.jr_log_by, a.jr_asg_cr_by)
        OR emp.emp_scg_emp_id = COALESCE(dispatcher_log.jr_log_by, a.jr_asg_cr_by)
        OR emp.emp_user_id = COALESCE(dispatcher_log.jr_log_by, a.jr_asg_cr_by)
        OR emp.emp_email_bus = COALESCE(dispatcher_log.jr_log_by, a.jr_asg_cr_by)
      ORDER BY
        CASE WHEN emp.emp_user_id = COALESCE(dispatcher_log.jr_log_by, a.jr_asg_cr_by) THEN 0 ELSE 1 END,
        emp.emp_person_num ASC
    ) dispatcher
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

async function getAssignmentAcceptedRoleRecipients(jrNo: string) {
  const roles = getPlantSpecificCenterRolesForJrNo(jrNo);

  if (roles.length === 0) {
    return [];
  }

  return await getCenterRoleRecipients(roles);
}

async function getAssignmentTeamMemberEmails(assignmentId: string) {
  return await prisma.$queryRaw<JrTeamMemberEmailRow[]>`
    SELECT DISTINCT jr_team_email
    FROM dbo.jr_assign_team
    WHERE jr_team_asg_id = ${assignmentId}
      AND jr_team_status = ${"ACTIVE"}
      AND jr_team_email IS NOT NULL
      AND LTRIM(RTRIM(jr_team_email)) <> ''
  `;
}

async function getCenterRoleRecipients(roles: readonly string[]) {
  await ensureJrRoleTable();

  const normalizedRoles = normalizeCenterRoleValues(roles);

  if (normalizedRoles.length === 0) {
    console.warn("[mail] getCenterRoleRecipients skipped", {
      reason: "No Center roles were provided",
    });

    return [];
  }

  const rows = await prisma.$queryRaw<JrRoleEmailRow[]>`
    SELECT DISTINCT
      COALESCE(
        NULLIF(LTRIM(RTRIM(role_user.jr_role_email)), ''),
        NULLIF(LTRIM(RTRIM(employee.emp_email_bus)), '')
      ) AS jr_role_email,
      UPPER(LTRIM(RTRIM(role_user.jr_role_role))) AS jr_role_role
    FROM dbo.jr_role_user role_user
    OUTER APPLY (
      SELECT TOP (1)
        emp.emp_email_bus
      FROM dbo.emp_mstr emp
      WHERE emp.emp_person_num = role_user.jr_role_emp_no
        OR emp.emp_scg_emp_id = role_user.jr_role_emp_no
        OR emp.emp_user_id = role_user.jr_role_username
        OR emp.emp_user_id = role_user.jr_role_emp_no
        OR emp.emp_email_bus = role_user.jr_role_email
    ) employee
    WHERE UPPER(LTRIM(RTRIM(role_user.jr_role_status))) = ${"ACTIVE"}
      AND UPPER(LTRIM(RTRIM(role_user.jr_role_role))) IN (${Prisma.join(normalizedRoles)})
      AND COALESCE(NULLIF(LTRIM(RTRIM(role_user.jr_role_email)), ''), NULLIF(LTRIM(RTRIM(employee.emp_email_bus)), '')) IS NOT NULL
  `;

  console.log("[mail] getCenterRoleRecipients result", {
    requestedRoles: normalizedRoles,
    rowCount: rows.length,
    recipients: rows,
  });

  return rows;
}

async function getCenterRoleRecipientsFallback(roles: readonly string[]) {
  await ensureJrRoleTable();

  const normalizedRoles = normalizeCenterRoleValues(roles);

  if (normalizedRoles.length === 0) return [];

  const rows = await prisma.$queryRaw<JrRoleEmailRow[]>`
    SELECT DISTINCT
      LTRIM(RTRIM(jr_role_email)) AS jr_role_email,
      UPPER(LTRIM(RTRIM(jr_role_role))) AS jr_role_role
    FROM dbo.jr_role_user
    WHERE UPPER(LTRIM(RTRIM(jr_role_status))) = ${"ACTIVE"}
      AND UPPER(LTRIM(RTRIM(jr_role_role))) IN (${Prisma.join(normalizedRoles)})
      AND NULLIF(LTRIM(RTRIM(ISNULL(jr_role_email, ''))), '') IS NOT NULL
  `;

  console.log("[mail] getCenterRoleRecipients fallback result", {
    requestedRoles: normalizedRoles,
    rowCount: rows.length,
    recipients: rows,
  });

  return rows;
}

async function getCenterRoleRecipientsDirect(roles: readonly string[]) {
  await ensureJrRoleTable();

  const normalizedRoles = normalizeCenterRoleValues(roles);

  if (normalizedRoles.length === 0) return [];

  const rows = await withFreshDb((db) =>
    db.$queryRaw<JrRoleEmailRow[]>`
      SELECT DISTINCT
        COALESCE(
          NULLIF(LTRIM(RTRIM(role_user.jr_role_email)), ''),
          NULLIF(LTRIM(RTRIM(employee.emp_email_bus)), '')
        ) AS jr_role_email,
        UPPER(LTRIM(RTRIM(role_user.jr_role_role))) AS jr_role_role
      FROM dbo.jr_role_user role_user
      OUTER APPLY (
        SELECT TOP (1)
          emp.emp_email_bus
        FROM dbo.emp_mstr emp
        WHERE emp.emp_person_num = role_user.jr_role_emp_no
          OR emp.emp_scg_emp_id = role_user.jr_role_emp_no
          OR emp.emp_user_id = role_user.jr_role_username
          OR emp.emp_user_id = role_user.jr_role_emp_no
          OR emp.emp_email_bus = role_user.jr_role_email
      ) employee
      WHERE UPPER(LTRIM(RTRIM(role_user.jr_role_status))) = ${"ACTIVE"}
        AND UPPER(LTRIM(RTRIM(role_user.jr_role_role))) IN (${Prisma.join(normalizedRoles)})
        AND COALESCE(NULLIF(LTRIM(RTRIM(role_user.jr_role_email)), ''), NULLIF(LTRIM(RTRIM(employee.emp_email_bus)), '')) IS NOT NULL
    `,
  );

  console.log("[mail] getCenterRoleRecipients direct fallback result", {
    requestedRoles: normalizedRoles,
    rowCount: rows.length,
    recipients: rows,
  });

  return rows;
}

function normalizeCenterRoleValues(roles: readonly string[]) {
  return Array.from(
    new Set(
      roles
        .map((role) => role.trim().toUpperCase())
        .flatMap(expandCenterRoleAliases)
        .filter(Boolean),
    ),
  );
}

async function getOverdueCenterRequestsForAdminNotification() {
  return await prisma.$queryRaw<JrOverdueCenterRequestRow[]>`
    SELECT TOP (20)
      CONVERT(varchar(30), r.jr_req_id) AS jr_req_id,
      r.jr_req_no,
      CONVERT(varchar(10), r.jr_req_need_dt, 23) AS jr_req_need_dt,
      r.jr_req_emp_no,
      r.jr_req_emp_name,
      r.jr_req_dept,
      r.jr_req_cc,
      cc.cc_desc_eng AS jr_req_cc_name,
      r.jr_req_mc_code,
      mc.tmm_mc_name AS jr_req_mc_name,
      r.jr_req_cost_type,
      r.jr_req_work_type,
      r.jr_req_rank,
      r.jr_req_budget_no,
      r.jr_req_ac_code,
      r.jr_req_ac_name,
      r.jr_req_detail,
      r.jr_req_op_status,
      r.jr_req_cr_by,
      creator.creator_name AS jr_req_cr_name,
      CONVERT(varchar(16), r.jr_req_upd_dt, 120) AS jr_req_waiting_since,
      DATEDIFF(day, r.jr_req_upd_dt, SYSDATETIME()) AS overdue_days
    FROM dbo.jr_req r
    OUTER APPLY (
      SELECT TOP (1)
        cc.cc_desc_eng
      FROM dbo.cc_mstr cc
      WHERE LTRIM(RTRIM(cc.cc_ctr)) = LTRIM(RTRIM(r.jr_req_cc))
        OR REPLACE(LTRIM(RTRIM(cc.cc_ctr)), '-', '') = REPLACE(LTRIM(RTRIM(r.jr_req_cc)), '-', '')
      ORDER BY
        CASE WHEN LTRIM(RTRIM(cc.cc_ctr)) = LTRIM(RTRIM(r.jr_req_cc)) THEN 0 ELSE 1 END,
        cc.cc_ctr ASC
    ) cc
    OUTER APPLY (
      SELECT TOP (1)
        mc.tmm_mc_name
      FROM dbo.tmm_mc_mstr mc
      WHERE LTRIM(RTRIM(mc.tmm_mc_code)) = LTRIM(RTRIM(r.jr_req_mc_code))
      ORDER BY mc.tmm_mc_code ASC
    ) mc
    OUTER APPLY (
      SELECT TOP (1)
        NULLIF(LTRIM(RTRIM(CONCAT(
          COALESCE(emp.emp_th_firstname, emp.emp_en_firstname, ''),
          ' ',
          COALESCE(emp.emp_th_lastname, emp.emp_en_lastname, '')
        ))), '') AS creator_name
      FROM dbo.emp_mstr emp
      WHERE emp.emp_person_num = r.jr_req_cr_by
        OR emp.emp_scg_emp_id = r.jr_req_cr_by
        OR emp.emp_user_id = r.jr_req_cr_by
        OR emp.emp_email_bus = r.jr_req_cr_by
      ORDER BY
        CASE WHEN emp.emp_user_id = r.jr_req_cr_by THEN 0 ELSE 1 END,
        emp.emp_person_num ASC
    ) creator
    WHERE r.jr_req_status IN (${"WAIT_ASSIGN"}, ${"APPROVED"}, ${"TEC_REJECT"})
      AND ISNULL(r.jr_req_is_active, 1) = 1
      AND r.jr_req_upd_dt <= DATEADD(day, ${-CENTER_OVERDUE_ADMIN_DAYS}, SYSDATETIME())
      AND NOT EXISTS (
        SELECT 1
        FROM dbo.jr_log l
        WHERE l.jr_log_req_id = r.jr_req_id
          AND l.jr_log_action = ${CENTER_OVERDUE_ADMIN_LOG_ACTION}
      )
    ORDER BY r.jr_req_upd_dt ASC, r.jr_req_id ASC
  `;
}

async function getOverdueCenterRequestsForPlantNotification() {
  return await prisma.$queryRaw<JrOverdueCenterRequestRow[]>`
    SELECT TOP (50)
      CONVERT(varchar(30), r.jr_req_id) AS jr_req_id,
      r.jr_req_no,
      CONVERT(varchar(10), r.jr_req_need_dt, 23) AS jr_req_need_dt,
      r.jr_req_emp_no,
      r.jr_req_emp_name,
      r.jr_req_dept,
      r.jr_req_cc,
      cc.cc_desc_eng AS jr_req_cc_name,
      r.jr_req_mc_code,
      mc.tmm_mc_name AS jr_req_mc_name,
      r.jr_req_cost_type,
      r.jr_req_work_type,
      r.jr_req_target_unit,
      r.jr_req_rank,
      r.jr_req_budget_no,
      r.jr_req_ac_code,
      r.jr_req_ac_name,
      r.jr_req_detail,
      r.jr_req_op_status,
      r.jr_req_cr_by,
      creator.creator_name AS jr_req_cr_name,
      CONVERT(varchar(16), r.jr_req_upd_dt, 120) AS jr_req_waiting_since,
      DATEDIFF(day, r.jr_req_upd_dt, SYSDATETIME()) AS overdue_days
    FROM dbo.jr_req r
    OUTER APPLY (
      SELECT TOP (1)
        cc.cc_desc_eng
      FROM dbo.cc_mstr cc
      WHERE LTRIM(RTRIM(cc.cc_ctr)) = LTRIM(RTRIM(r.jr_req_cc))
        OR REPLACE(LTRIM(RTRIM(cc.cc_ctr)), '-', '') = REPLACE(LTRIM(RTRIM(r.jr_req_cc)), '-', '')
      ORDER BY
        CASE WHEN LTRIM(RTRIM(cc.cc_ctr)) = LTRIM(RTRIM(r.jr_req_cc)) THEN 0 ELSE 1 END,
        cc.cc_ctr ASC
    ) cc
    OUTER APPLY (
      SELECT TOP (1)
        mc.tmm_mc_name
      FROM dbo.tmm_mc_mstr mc
      WHERE LTRIM(RTRIM(mc.tmm_mc_code)) = LTRIM(RTRIM(r.jr_req_mc_code))
      ORDER BY mc.tmm_mc_code ASC
    ) mc
    OUTER APPLY (
      SELECT TOP (1)
        NULLIF(LTRIM(RTRIM(CONCAT(
          COALESCE(emp.emp_th_firstname, emp.emp_en_firstname, ''),
          ' ',
          COALESCE(emp.emp_th_lastname, emp.emp_en_lastname, '')
        ))), '') AS creator_name
      FROM dbo.emp_mstr emp
      WHERE emp.emp_person_num = r.jr_req_cr_by
        OR emp.emp_scg_emp_id = r.jr_req_cr_by
        OR emp.emp_user_id = r.jr_req_cr_by
        OR emp.emp_email_bus = r.jr_req_cr_by
      ORDER BY
        CASE WHEN emp.emp_user_id = r.jr_req_cr_by THEN 0 ELSE 1 END,
        emp.emp_person_num ASC
    ) creator
    WHERE r.jr_req_status IN (${"WAIT_ASSIGN"}, ${"APPROVED"}, ${"TEC_REJECT"})
      AND ISNULL(r.jr_req_is_active, 1) = 1
      AND r.jr_req_upd_dt <= DATEADD(day, ${-CENTER_OVERDUE_PLANT_DAYS}, SYSDATETIME())
      AND NOT EXISTS (
        SELECT 1
        FROM dbo.jr_log l
        WHERE l.jr_log_req_id = r.jr_req_id
          AND l.jr_log_action = ${CENTER_OVERDUE_PLANT_LOG_ACTION}
          AND CONVERT(date, l.jr_log_dt) = CONVERT(date, SYSDATETIME())
      )
    ORDER BY r.jr_req_upd_dt ASC, r.jr_req_id ASC
  `;
}

async function getOverdueApprovalRequestsForReminder() {
  return await prisma.$queryRaw<JrOverdueApprovalRequestRow[]>`
    SELECT TOP (50)
      CONVERT(varchar(30), r.jr_req_id) AS jr_req_id,
      r.jr_req_no,
      CONVERT(varchar(10), r.jr_req_need_dt, 23) AS jr_req_need_dt,
      r.jr_req_emp_no,
      r.jr_req_emp_name,
      r.jr_req_dept,
      r.jr_req_cc,
      cc.cc_desc_eng AS jr_req_cc_name,
      r.jr_req_mc_code,
      mc.tmm_mc_name AS jr_req_mc_name,
      r.jr_req_cost_type,
      r.jr_req_work_type,
      r.jr_req_target_unit,
      r.jr_req_rank,
      r.jr_req_budget_no,
      r.jr_req_ac_code,
      r.jr_req_ac_name,
      r.jr_req_detail,
      r.jr_req_op_status,
      r.jr_req_cr_by,
      creator.creator_name AS jr_req_cr_name,
      CONVERT(varchar(30), ap.jr_appr_id) AS jr_appr_id,
      ap.jr_appr_seq,
      ap.jr_appr_emp_no,
      ap.jr_appr_name,
      COALESCE(NULLIF(LTRIM(RTRIM(ap.jr_appr_email)), ''), direct_emp.emp_email_bus, requester_manager.emp_manager_email) AS emp_email_bus,
      CONVERT(varchar(16), ap.jr_appr_cr_dt, 120) AS jr_appr_waiting_since,
      DATEDIFF(day, ap.jr_appr_cr_dt, SYSDATETIME()) AS overdue_days
    FROM dbo.jr_req r
    JOIN dbo.jr_appr ap
      ON ap.jr_appr_req_id = r.jr_req_id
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
        requester.emp_manager_email,
        requester.emp_manager_per_num,
        requester.emp_manager_user_id,
        requester.emp_manager_name
      FROM dbo.emp_mstr requester
      WHERE requester.emp_person_num = r.jr_req_emp_no
        OR requester.emp_user_id = r.jr_req_emp_no
        OR requester.emp_scg_emp_id = r.jr_req_emp_no
      ORDER BY
        CASE WHEN requester.emp_scg_emp_id = r.jr_req_emp_no THEN 0 ELSE 1 END,
        requester.emp_person_num ASC
    ) requester_manager_source
    OUTER APPLY (
      SELECT
        requester_manager_source.emp_manager_email
      WHERE requester_manager_source.emp_manager_email IS NOT NULL
        AND (
          requester_manager_source.emp_manager_per_num = ap.jr_appr_emp_no
          OR requester_manager_source.emp_manager_user_id = ap.jr_appr_emp_no
          OR requester_manager_source.emp_manager_name = ap.jr_appr_name
        )
    ) requester_manager
    OUTER APPLY (
      SELECT TOP (1)
        cc.cc_desc_eng
      FROM dbo.cc_mstr cc
      WHERE LTRIM(RTRIM(cc.cc_ctr)) = LTRIM(RTRIM(r.jr_req_cc))
        OR REPLACE(LTRIM(RTRIM(cc.cc_ctr)), '-', '') = REPLACE(LTRIM(RTRIM(r.jr_req_cc)), '-', '')
      ORDER BY
        CASE WHEN LTRIM(RTRIM(cc.cc_ctr)) = LTRIM(RTRIM(r.jr_req_cc)) THEN 0 ELSE 1 END,
        cc.cc_ctr ASC
    ) cc
    OUTER APPLY (
      SELECT TOP (1)
        mc.tmm_mc_name
      FROM dbo.tmm_mc_mstr mc
      WHERE LTRIM(RTRIM(mc.tmm_mc_code)) = LTRIM(RTRIM(r.jr_req_mc_code))
      ORDER BY mc.tmm_mc_code ASC
    ) mc
    OUTER APPLY (
      SELECT TOP (1)
        NULLIF(LTRIM(RTRIM(CONCAT(
          COALESCE(emp.emp_th_firstname, emp.emp_en_firstname, ''),
          ' ',
          COALESCE(emp.emp_th_lastname, emp.emp_en_lastname, '')
        ))), '') AS creator_name
      FROM dbo.emp_mstr emp
      WHERE emp.emp_person_num = r.jr_req_cr_by
        OR emp.emp_scg_emp_id = r.jr_req_cr_by
        OR emp.emp_user_id = r.jr_req_cr_by
        OR emp.emp_email_bus = r.jr_req_cr_by
      ORDER BY
        CASE WHEN emp.emp_user_id = r.jr_req_cr_by THEN 0 ELSE 1 END,
        emp.emp_person_num ASC
    ) creator
    WHERE r.jr_req_status = ${"WAIT_APPROVE"}
      AND ISNULL(r.jr_req_is_active, 1) = 1
      AND ap.jr_appr_status = ${"WAIT"}
      AND ap.jr_appr_seq = (
        SELECT MIN(next_ap.jr_appr_seq)
        FROM dbo.jr_appr next_ap
        WHERE next_ap.jr_appr_req_id = r.jr_req_id
          AND next_ap.jr_appr_status = ${"WAIT"}
      )
      AND ap.jr_appr_cr_dt <= DATEADD(day, ${-APPROVAL_REMINDER_DAYS}, SYSDATETIME())
      AND NOT EXISTS (
        SELECT 1
        FROM dbo.jr_log l
        WHERE l.jr_log_req_id = r.jr_req_id
          AND l.jr_log_action = ${APPROVAL_REMINDER_LOG_ACTION}
          AND l.jr_log_to = CONCAT('APPROVER_STEP_', ap.jr_appr_seq)
          AND CONVERT(date, l.jr_log_dt) = CONVERT(date, SYSDATETIME())
      )
    ORDER BY ap.jr_appr_cr_dt ASC, r.jr_req_id ASC
  `;
}

async function getOverdueTechnicianAcceptAssignmentsForReminder() {
  return await prisma.$queryRaw<JrTechnicianAcceptReminderRow[]>`
    SELECT TOP (50)
      CONVERT(varchar(30), r.jr_req_id) AS jr_req_id,
      r.jr_req_no,
      CONVERT(varchar(10), r.jr_req_need_dt, 23) AS jr_req_need_dt,
      r.jr_req_emp_no,
      r.jr_req_emp_name,
      r.jr_req_dept,
      r.jr_req_cc,
      cc.cc_desc_eng AS jr_req_cc_name,
      r.jr_req_mc_code,
      mc.tmm_mc_name AS jr_req_mc_name,
      r.jr_req_cost_type,
      r.jr_req_work_type,
      r.jr_req_rank,
      r.jr_req_budget_no,
      r.jr_req_ac_code,
      r.jr_req_ac_name,
      r.jr_req_detail,
      r.jr_req_op_status,
      r.jr_req_cr_by,
      creator.creator_name AS jr_req_cr_name,
      CONVERT(varchar(30), a.jr_asg_id) AS jr_asg_id,
      a.jr_asg_unit,
      a.jr_asg_emp_no,
      a.jr_asg_emp_name,
      a.jr_asg_email,
      CONVERT(varchar(16), a.jr_asg_cr_dt, 120) AS jr_asg_waiting_since,
      DATEDIFF(day, a.jr_asg_cr_dt, SYSDATETIME()) AS overdue_days
    FROM dbo.jr_assign a
    JOIN dbo.jr_req r
      ON r.jr_req_id = a.jr_asg_req_id
    OUTER APPLY (
      SELECT TOP (1)
        cc.cc_desc_eng
      FROM dbo.cc_mstr cc
      WHERE LTRIM(RTRIM(cc.cc_ctr)) = LTRIM(RTRIM(r.jr_req_cc))
        OR REPLACE(LTRIM(RTRIM(cc.cc_ctr)), '-', '') = REPLACE(LTRIM(RTRIM(r.jr_req_cc)), '-', '')
      ORDER BY
        CASE WHEN LTRIM(RTRIM(cc.cc_ctr)) = LTRIM(RTRIM(r.jr_req_cc)) THEN 0 ELSE 1 END,
        cc.cc_ctr ASC
    ) cc
    OUTER APPLY (
      SELECT TOP (1)
        mc.tmm_mc_name
      FROM dbo.tmm_mc_mstr mc
      WHERE LTRIM(RTRIM(mc.tmm_mc_code)) = LTRIM(RTRIM(r.jr_req_mc_code))
      ORDER BY mc.tmm_mc_code ASC
    ) mc
    OUTER APPLY (
      SELECT TOP (1)
        NULLIF(LTRIM(RTRIM(CONCAT(
          COALESCE(emp.emp_th_firstname, emp.emp_en_firstname, ''),
          ' ',
          COALESCE(emp.emp_th_lastname, emp.emp_en_lastname, '')
        ))), '') AS creator_name
      FROM dbo.emp_mstr emp
      WHERE emp.emp_person_num = r.jr_req_cr_by
        OR emp.emp_scg_emp_id = r.jr_req_cr_by
        OR emp.emp_user_id = r.jr_req_cr_by
        OR emp.emp_email_bus = r.jr_req_cr_by
      ORDER BY
        CASE WHEN emp.emp_user_id = r.jr_req_cr_by THEN 0 ELSE 1 END,
        emp.emp_person_num ASC
    ) creator
    WHERE r.jr_req_status = ${"WAIT_ACCEPT"}
      AND ISNULL(r.jr_req_is_active, 1) = 1
      AND a.jr_asg_status = ${"ASSIGNED"}
      AND a.jr_asg_accept_dt IS NULL
      AND a.jr_asg_cr_dt <= DATEADD(day, ${-TECHNICIAN_ACCEPT_REMINDER_DAYS}, SYSDATETIME())
      AND NOT EXISTS (
        SELECT 1
        FROM dbo.jr_log l
        WHERE l.jr_log_req_id = r.jr_req_id
          AND l.jr_log_action = ${TECHNICIAN_ACCEPT_REMINDER_LOG_ACTION}
          AND l.jr_log_to = CONCAT('ASSIGNMENT_', CONVERT(varchar(30), a.jr_asg_id))
          AND CONVERT(date, l.jr_log_dt) = CONVERT(date, SYSDATETIME())
      )
    ORDER BY a.jr_asg_cr_dt ASC, a.jr_asg_id ASC
  `;
}

async function markCenterAssignmentNotificationSent(
  jrReqId: string,
  jrNo: string,
  recipientEmails: readonly string[],
) {
  await prisma.$executeRaw`
    INSERT INTO dbo.jr_log (
      jr_log_req_id,
      jr_log_req_no,
      jr_log_action,
      jr_log_from,
      jr_log_to,
      jr_log_by,
      jr_log_dt,
      jr_log_remark
    )
    VALUES (
      ${jrReqId},
      ${jrNo},
      ${"CENTER_MAIL"},
      ${"WAIT_APPROVE"},
      ${"WAIT_ASSIGN"},
      ${"SYSTEM"},
      SYSDATETIME(),
      ${`Notify Center: ${recipientEmails.join(", ")}`}
    )
  `;
}

async function markCenterAssignmentNotificationSkipped(
  jrReqId: string,
  jrNo: string,
  roles: readonly string[],
  reason: string,
) {
  await prisma.$executeRaw`
    INSERT INTO dbo.jr_log (
      jr_log_req_id,
      jr_log_req_no,
      jr_log_action,
      jr_log_from,
      jr_log_to,
      jr_log_by,
      jr_log_dt,
      jr_log_remark
    )
    VALUES (
      ${jrReqId},
      ${jrNo},
      ${"CENTER_MAIL_SKIPPED"},
      ${"WAIT_APPROVE"},
      ${"WAIT_ASSIGN"},
      ${"SYSTEM"},
      SYSDATETIME(),
      ${`${reason}; roles=${roles.join(", ")}`}
    )
  `;
}

async function markOverdueCenterAdminNotificationSent(jrReqId: string, jrNo: string) {
  await prisma.$executeRaw`
    INSERT INTO dbo.jr_log (
      jr_log_req_id,
      jr_log_req_no,
      jr_log_action,
      jr_log_from,
      jr_log_to,
      jr_log_by,
      jr_log_dt,
      jr_log_remark
    )
    VALUES (
      ${jrReqId},
      ${jrNo},
      ${CENTER_OVERDUE_ADMIN_LOG_ACTION},
      ${"WAIT_ASSIGN"},
      ${"C_ADMIN"},
      ${"SYSTEM"},
      SYSDATETIME(),
      ${`Notify C_ADMIN after Center pending over ${CENTER_OVERDUE_ADMIN_DAYS} days`}
    )
  `;
}

async function markOverdueCenterPlantNotificationSent(
  jrReqId: string,
  jrNo: string,
  recipientEmails: readonly string[],
  overdueDays: number,
) {
  await prisma.$executeRaw`
    INSERT INTO dbo.jr_log (
      jr_log_req_id,
      jr_log_req_no,
      jr_log_action,
      jr_log_from,
      jr_log_to,
      jr_log_by,
      jr_log_dt,
      jr_log_remark
    )
    VALUES (
      ${jrReqId},
      ${jrNo},
      ${CENTER_OVERDUE_PLANT_LOG_ACTION},
      ${"WAIT_ASSIGN"},
      ${"CENTER_PLANT"},
      ${"SYSTEM"},
      SYSDATETIME(),
      ${`Notify Plant Center after pending over ${overdueDays} days: ${recipientEmails.join(", ")}`}
    )
  `;
}

async function markOverdueApprovalReminderSent(request: JrOverdueApprovalRequestRow) {
  await prisma.$executeRaw`
    INSERT INTO dbo.jr_log (
      jr_log_req_id,
      jr_log_req_no,
      jr_log_action,
      jr_log_from,
      jr_log_to,
      jr_log_by,
      jr_log_dt,
      jr_log_remark
    )
    VALUES (
      ${request.jr_req_id},
      ${request.jr_req_no},
      ${APPROVAL_REMINDER_LOG_ACTION},
      ${"WAIT_APPROVE"},
      ${`APPROVER_STEP_${request.jr_appr_seq}`},
      ${"SYSTEM"},
      SYSDATETIME(),
      ${`Reminder to approver ${request.jr_appr_seq} after pending over ${APPROVAL_REMINDER_DAYS} days`}
    )
  `;
}

async function markOverdueTechnicianAcceptReminderSent(
  assignment: JrTechnicianAcceptReminderRow,
) {
  await prisma.$executeRaw`
    INSERT INTO dbo.jr_log (
      jr_log_req_id,
      jr_log_req_no,
      jr_log_action,
      jr_log_from,
      jr_log_to,
      jr_log_by,
      jr_log_dt,
      jr_log_remark
    )
    VALUES (
      ${assignment.jr_req_id},
      ${assignment.jr_req_no},
      ${TECHNICIAN_ACCEPT_REMINDER_LOG_ACTION},
      ${"WAIT_ACCEPT"},
      ${`ASSIGNMENT_${assignment.jr_asg_id}`},
      ${"SYSTEM"},
      SYSDATETIME(),
      ${`Reminder to technician ${assignment.jr_asg_emp_no || assignment.jr_asg_emp_name || "-"} after pending accept over ${TECHNICIAN_ACCEPT_REMINDER_DAYS} days`}
    )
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

async function getLatestAssignmentDecisionActor(jrReqId: string, action: string) {
  const logAction = action === "REVISE"
    ? "DISPATCH_REVISE"
    : action === "REJECTED"
    ? "DISPATCH_REJECT"
    : "";

  if (!logAction) return null;

  const rows = await prisma.$queryRaw<JrDecisionActorRow[]>`
    SELECT TOP (1)
      l.jr_log_by AS actor_no,
      NULLIF(LTRIM(RTRIM(CONCAT(
        COALESCE(actor.emp_th_firstname, actor.emp_en_firstname, ''),
        ' ',
        COALESCE(actor.emp_th_lastname, actor.emp_en_lastname, '')
      ))), '') AS actor_name,
      CONVERT(varchar(16), l.jr_log_dt, 120) AS acted_at,
      l.jr_log_remark AS remark
    FROM dbo.jr_log l
    LEFT JOIN dbo.emp_mstr actor
      ON actor.emp_person_num = l.jr_log_by
      OR actor.emp_scg_emp_id = l.jr_log_by
      OR actor.emp_user_id = l.jr_log_by
    WHERE CONVERT(varchar(30), l.jr_log_req_id) = ${jrReqId}
      AND l.jr_log_action = ${logAction}
    ORDER BY l.jr_log_dt DESC, l.jr_log_id DESC
  `;

  return rows[0] ?? null;
}

async function getJrRequest(jrReqId: string) {
  const rows = await prisma.$queryRaw<JrEmailRequestRow[]>`
    SELECT TOP (1)
      CONVERT(varchar(30), r.jr_req_id) AS jr_req_id,
      r.jr_req_no,
      CONVERT(varchar(10), r.jr_req_need_dt, 23) AS jr_req_need_dt,
      r.jr_req_emp_no,
      r.jr_req_emp_name,
      r.jr_req_dept,
      r.jr_req_cc,
      cc.cc_desc_eng AS jr_req_cc_name,
      r.jr_req_mc_code,
      mc.tmm_mc_name AS jr_req_mc_name,
      r.jr_req_cost_type,
      r.jr_req_work_type,
      r.jr_req_target_unit,
      r.jr_req_rank,
      r.jr_req_budget_no,
      r.jr_req_ac_code,
      r.jr_req_ac_name,
      r.jr_req_detail,
      r.jr_req_op_status,
      r.jr_req_cr_by,
      creator.creator_name AS jr_req_cr_name
    FROM dbo.jr_req r
    OUTER APPLY (
      SELECT TOP (1)
        cc.cc_desc_eng
      FROM dbo.cc_mstr cc
      WHERE LTRIM(RTRIM(cc.cc_ctr)) = LTRIM(RTRIM(r.jr_req_cc))
        OR REPLACE(LTRIM(RTRIM(cc.cc_ctr)), '-', '') = REPLACE(LTRIM(RTRIM(r.jr_req_cc)), '-', '')
      ORDER BY
        CASE WHEN LTRIM(RTRIM(cc.cc_ctr)) = LTRIM(RTRIM(r.jr_req_cc)) THEN 0 ELSE 1 END,
        cc.cc_ctr ASC
    ) cc
    OUTER APPLY (
      SELECT TOP (1)
        mc.tmm_mc_name
      FROM dbo.tmm_mc_mstr mc
      WHERE LTRIM(RTRIM(mc.tmm_mc_code)) = LTRIM(RTRIM(r.jr_req_mc_code))
      ORDER BY mc.tmm_mc_code ASC
    ) mc
    OUTER APPLY (
      SELECT TOP (1)
        NULLIF(LTRIM(RTRIM(CONCAT(
          COALESCE(emp.emp_th_firstname, emp.emp_en_firstname, ''),
          ' ',
          COALESCE(emp.emp_th_lastname, emp.emp_en_lastname, '')
        ))), '') AS creator_name
      FROM dbo.emp_mstr emp
      WHERE emp.emp_person_num = r.jr_req_cr_by
        OR emp.emp_scg_emp_id = r.jr_req_cr_by
        OR emp.emp_user_id = r.jr_req_cr_by
        OR emp.emp_email_bus = r.jr_req_cr_by
      ORDER BY
        CASE WHEN emp.emp_user_id = r.jr_req_cr_by THEN 0 ELSE 1 END,
        emp.emp_person_num ASC
    ) creator
    WHERE r.jr_req_id = ${jrReqId}
  `;

  return rows[0] ?? null;
}

async function getAttachments(jrReqId: string) {
  return await prisma.$queryRaw<JrEmailAttachmentRow[]>`
    SELECT
      jr_attach_org_name,
      jr_attach_path,
      jr_attach_type,
      jr_attach_size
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
      COALESCE(NULLIF(LTRIM(RTRIM(ap.jr_appr_email)), ''), direct_emp.emp_email_bus, requester_manager.emp_manager_email) AS emp_email_bus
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
        COALESCE(NULLIF(LTRIM(RTRIM(ap.jr_appr_email)), ''), direct_emp.emp_email_bus, requester_manager.emp_manager_email) AS emp_email_bus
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

    SELECT COALESCE(NULLIF(LTRIM(RTRIM(ap.jr_appr_email)), ''), e.emp_email_bus) AS emp_email_bus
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
    `ผู้สร้างเอกสาร: ${formatPersonDisplay(input.requester.name, input.requester.username)}`,
    `ชื่อผู้แจ้งงาน: ${formatPersonDisplay(requesterName, input.requestInput.requesterId)}`.trim(),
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
  requestOverride,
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
  requestOverride?: JrEmailRequestRow;
}) {
  const request: JrEmailRequestRow = requestOverride ?? {
    jr_req_id: input.jrReqId,
    jr_req_no: input.jrNo,
    jr_req_need_dt: input.requestInput.requestDate || null,
    jr_req_emp_no: input.requestInput.requesterId || null,
    jr_req_emp_name: requesterName || input.requestInput.requesterName || null,
    jr_req_dept: input.requestInput.requesterDepartment || null,
    jr_req_cc: input.requestInput.requesterCostCenter || null,
    jr_req_cc_name: null,
    jr_req_mc_code: input.requestInput.machineCode || null,
    jr_req_mc_name: input.requestInput.machineName || null,
    jr_req_cost_type: input.requestInput.accountingCostType || null,
    jr_req_work_type: input.requestInput.workType || null,
    jr_req_rank: input.requestInput.ranking || null,
    jr_req_budget_no: input.requestInput.budgetNo || null,
    jr_req_ac_code: input.requestInput.costElement || null,
    jr_req_ac_name: input.requestInput.costElementName || null,
    jr_req_detail: input.requestInput.workDetail || null,
    jr_req_op_status: input.requestInput.operationStatus || null,
    jr_req_cr_by: formatPersonDisplay(input.requester.name, input.requester.username),
    jr_req_cr_name: formatPersonDisplay(input.requester.name, input.requester.username),
  };

  return standardJrEmailHtml({
    jrNo: input.jrNo,
    title: `รออนุมัติ JR วันที่สร้าง ${createdDate}`,
    recipientName: formatPersonDisplay(approver.jr_appr_name, approver.jr_appr_emp_no),
    request,
    attachmentNames,
    approvers: allApprovers,
    extraLines: formLine("ผู้อนุมัติปัจจุบัน", formatPersonDisplay(approver.jr_appr_name, approver.jr_appr_emp_no)),
    actions: [
      emailButton({
        href: approveUrl,
        label: "อนุมัติ",
        color: "#16a34a",
        width: 92,
      }),
      emailButton({
        href: reviseUrl,
        label: "ส่งกลับแก้ไข",
        color: "#f59e0b",
        width: 86,
      }),
      emailButton({
        href: rejectUrl,
        label: "ไม่อนุมัติ",
        color: "#7f1d1d",
        width: 86,
      }),
      emailButton({
        href: viewUrl,
        label: "เปิดดู JR",
        color: "#111827",
        width: 108,
      }),
    ].join(""),
    footer: "กรุณาเปิดเอกสาร JR เพื่อตรวจสอบรายละเอียดก่อนดำเนินการ",
  });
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
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td style="width: 190px; padding: 9px 12px; border-bottom: 1px solid #e5e7eb; background: #f8fafc; color: #475569; font-size: 13px; font-weight: 700; vertical-align: top;">
        ${escapeHtml(label)}
      </td>
      <td style="padding: 9px 12px; border-bottom: 1px solid #e5e7eb; color: #111827; font-size: 14px; font-weight: 700; vertical-align: top; white-space: pre-wrap;">
        ${escapeHtml(value || "-")}
        ${note ? `<div style="margin-top: 3px; color: #64748b; font-size: 12px; font-weight: 600; line-height: 1.45;">${escapeHtml(note)}</div>` : ""}
      </td>
    </tr>
    </table>
  `;
}

function formatPersonDisplay(
  name: string | null | undefined,
  fallback: string | null | undefined = "",
) {
  const cleanName = name?.trim();
  if (cleanName) return cleanName;

  return fallback?.trim() || "-";
}

function formatCreatorDisplay(request: JrEmailRequestRow) {
  return formatPersonDisplay(request.jr_req_cr_name, request.jr_req_cr_by);
}

function formatCodeName(
  code: string | null | undefined,
  name: string | null | undefined,
) {
  const cleanCode = code?.trim();
  const cleanName = name?.trim();

  if (cleanCode && cleanName) return `${cleanCode} - ${cleanName}`;
  if (cleanCode) return cleanCode;
  if (cleanName) return cleanName;

  return "-";
}

function formatMachineForEmail(request: JrEmailRequestRow) {
  return formatCodeName(request.jr_req_mc_code, request.jr_req_mc_name);
}

function formatCostCenterForEmail(request: JrEmailRequestRow) {
  return formatCodeName(request.jr_req_cc, request.jr_req_cc_name);
}

function formatCostElementForEmail(request: JrEmailRequestRow) {
  return formatCodeName(request.jr_req_ac_code, request.jr_req_ac_name);
}

function buildReminderDetail({
  jrNo,
  recipientName,
  recipientEmail,
  waitingSince,
  overdueDays,
  target,
  status = "would-send",
  reason = "",
  unit = "",
}: {
  jrNo: string;
  recipientName: string;
  recipientEmail: string;
  waitingSince: string | null | undefined;
  overdueDays: number | null | undefined;
  target: string;
  status?: string;
  reason?: string;
  unit?: string;
}) {
  return {
    status,
    jrNo,
    target,
    unit,
    recipientName,
    recipientEmail,
    waitingSince: waitingSince || "-",
    overdueDays: overdueDays ?? null,
    reason,
  };
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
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

function detailHighlightLine(
  label: string,
  value: string,
  machineText = "",
) {
  return `
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: separate; margin: 0 0 14px 0; border: 1px solid #fecaca; background: #fff7f7;">
      <tr>
        <td style="padding: 12px 14px;">
          <div style="color: #7f1d1d; font-size: 12px; font-weight: 800; line-height: 1.2;">${escapeHtml(label)}</div>
          ${machineText ? `<div style="margin-top: 6px; color: #991b1b; font-size: 18px; font-weight: 900; line-height: 1.35;">${escapeHtml(machineText)}</div>` : ""}
          <div style="margin-top: 5px; color: #b91c1c; font-size: 17px; font-weight: 800; line-height: 1.45; white-space: pre-wrap;">${escapeHtml(value || "-")}</div>
        </td>
      </tr>
    </table>
  `;
}

function formatDetailWithMachine(request: JrEmailRequestRow) {
  return request.jr_req_detail?.trim() || "-";
}

function formatMachineForDetail(request: JrEmailRequestRow) {
  const machineCode = request.jr_req_mc_code?.trim();
  const machineName = request.jr_req_mc_name?.trim();

  if (machineCode && machineName) return `เครื่องจักร: ${machineCode} - ${machineName}`;
  if (machineName) return `เครื่องจักร: ${machineName}`;
  if (machineCode) return `เครื่องจักร: ${machineCode}`;

  return "";
}

function standardJrEmailHtml({
  jrNo,
  title,
  request,
  attachmentNames = "-",
  approvers = [],
  extraLines = "",
  actions = "",
  footer = "",
  subjectLine,
  recipientName = "ผู้เกี่ยวข้อง",
  introText = "ระบบ JR Online ขอแจ้งให้ท่านตรวจสอบและดำเนินการเอกสาร JR ตามรายละเอียดด้านล่าง",
}: {
  jrNo: string;
  title: string;
  request: JrEmailRequestRow;
  attachmentNames?: string;
  approvers?: JrEmailApproverRow[];
  extraLines?: string;
  actions?: string;
  footer?: string;
  subjectLine?: string;
  recipientName?: string;
  introText?: string;
}) {
  return `
    <div style="margin: 0; padding: 18px 0; background: #f3f4f6; font-family: Tahoma, Arial, sans-serif; color: #111827; line-height: 1.45;">
      <div style="max-width: 720px; margin: 0 auto; border: 1px solid #d9e2ec; background: #ffffff;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: collapse; background: #0f172a;">
          <tr>
            <td style="padding: 16px 18px;">
              <div style="color: #cbd5e1; font-size: 11px; font-weight: 800; letter-spacing: 1.4px;">JR ONLINE</div>
              <div style="margin-top: 5px; color: #ffffff; font-size: 20px; font-weight: 800; line-height: 1.3;">${escapeHtml(title)}</div>
            </td>
            <td align="right" style="padding: 16px 18px; vertical-align: top;">
              <div style="display: inline-block; border: 1px solid #fecaca; background: #fff1f2; padding: 7px 10px; color: #b91c1c; font-size: 15px; font-weight: 800; line-height: 1.2;">
                JR No. ${escapeHtml(jrNo)}
              </div>
            </td>
          </tr>
        </table>

        <div style="padding: 18px;">
        ${formalNoticeHeader({
          subjectLine: subjectLine || title,
          recipientName,
          introText,
        })}
        ${attachmentNames.includes("Skipped over 7MB or unavailable") ? largeAttachmentWarningLine() : ""}
        ${detailHighlightLine("รายละเอียดงาน", formatDetailWithMachine(request), formatMachineForDetail(request))}
        ${extraLines}
        <div style="border: 1px solid #e5e7eb;">
        ${formLine("ผู้สร้าง", formatCreatorDisplay(request))}
        ${formLine("ผู้แจ้ง", formatPersonDisplay(request.jr_req_emp_name, request.jr_req_emp_no))}
        ${formLine("แผนก", request.jr_req_dept || "-")}
        ${formLine("วันที่ผู้ขอต้องการ", request.jr_req_need_dt || "-")}
        ${formLine("รหัสเครื่องจักร", formatCodeName(request.jr_req_mc_code, request.jr_req_mc_name))}
        ${formLine("ประเภทค่า", request.jr_req_cost_type || "-")}
        ${formLine("เลขที่งบประมาณ", request.jr_req_budget_no || "-")}
        ${formLine("Cost Center", formatCodeName(request.jr_req_cc, request.jr_req_cc_name))}
        ${formLine("Cost Element", formatCodeName(request.jr_req_ac_code, request.jr_req_ac_name))}
        ${formLine("Ranking", formatRanking(request.jr_req_rank || ""))}
        ${formLine("ประเภทงาน", request.jr_req_work_type || "-")}
        ${formLine("ไฟล์แนบ", attachmentNames)}
        ${formLine("Operation status", request.jr_req_op_status || "-")}
        ${approvers.map((approver) => approverStatusLine(approver)).join("")}
        </div>

        <div style="margin-top: 16px; border-top: 1px solid #e5e7eb; padding-top: 14px;">
          ${actions}
          ${footer ? `<div style="clear: both; color: #6b7280; font-size: 12px; margin-top: 8px;">${escapeHtml(footer)}</div>` : ""}
          ${formalSignoff()}
        </div>
        </div>
      </div>
    </div>
  `;
}

function formalNoticeHeader({
  subjectLine,
  recipientName,
  introText,
}: {
  subjectLine: string;
  recipientName: string;
  introText: string;
}) {
  return `
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: separate; margin: 0 0 14px 0; border: 1px solid #dbe3ee; background: #f8fafc;">
      <tr>
        <td style="padding: 14px 16px;">
          <div style="font-size: 14px; line-height: 1.65; color: #111827;">
            <div><span style="font-weight: 800; color: #334155;">เรื่อง</span> ${escapeHtml(subjectLine || "-")}</div>
            <div style="margin-top: 5px;"><span style="font-weight: 800; color: #334155;">เรียนคุณ</span> ${escapeHtml(recipientName || "ผู้เกี่ยวข้อง")}</div>
            <div style="margin-top: 10px; color: #475569; font-weight: 600;">${escapeHtml(introText || "ระบบ JR Online ขอแจ้งให้ท่านตรวจสอบและดำเนินการเอกสาร JR ตามรายละเอียดด้านล่าง")}</div>
          </div>
        </td>
      </tr>
    </table>
  `;
}

function formalSignoff() {
  return `
    <div style="clear: both; margin-top: 18px; padding-top: 12px; border-top: 1px solid #e5e7eb; color: #475569; font-size: 13px; line-height: 1.7;">
      <div>ขอแสดงความนับถือ</div>
      <div style="font-weight: 800; color: #111827;">ระบบ JR Online</div>
    </div>
  `;
}

function largeAttachmentWarningLine() {
  return `
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: separate; margin: 0 0 14px 0; border: 2px solid #b91c1c; background: #fef2f2;">
      <tr>
        <td style="padding: 14px 16px;">
          <div style="color: #991b1b; font-size: 18px; font-weight: 900; line-height: 1.35;">
            ไฟล์แนบขนาดใหญ่เกิน
          </div>
          <div style="margin-top: 5px; color: #7f1d1d; font-size: 15px; font-weight: 800; line-height: 1.5;">
            ท่านสามารถกด Open JR เพื่อล็อคอินเข้าไปดูไฟล์แนบในเว็บ
          </div>
        </td>
      </tr>
    </table>
  `;
}

function approverStatusLine(approver: JrEmailApproverRow) {
  const statusText = formatApprovalStatus(approver.jr_appr_status);
  const style = getApproverStatusStyle(approver.jr_appr_status);

  return `
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td style="width: 190px; padding: 9px 12px; border-bottom: 1px solid #e5e7eb; background: #f8fafc; color: #475569; font-size: 13px; font-weight: 700; vertical-align: middle;">
        ${escapeHtml(`ผู้อนุมัติ ${approver.jr_appr_seq}`)}
      </td>
      <td style="padding: 8px 12px; border-bottom: 1px solid #e5e7eb; color: #111827; font-size: 14px; font-weight: 700; vertical-align: middle;">
        <span style="display: inline-block; min-width: 190px; padding: 7px 10px; border: 1px solid ${style.border}; background: ${style.background}; color: ${style.color}; font-size: 13px; font-weight: 800; line-height: 1.2;">
          ${escapeHtml(formatPersonDisplay(approver.jr_appr_name, approver.jr_appr_emp_no))}
        </span>
        <span style="display: inline-block; margin-left: 8px; color: ${style.color}; font-size: 11px; font-weight: 800; line-height: 1.2; vertical-align: middle;">
          ${escapeHtml(statusText)}
        </span>
      </td>
    </tr>
    </table>
  `;
}

function getApproverStatusStyle(status: string | null) {
  switch (status) {
    case "APPROVED":
      return {
        background: "#dcfce7",
        border: "#86efac",
        color: "#166534",
      };
    case "REJECTED":
      return {
        background: "#fee2e2",
        border: "#fca5a5",
        color: "#991b1b",
      };
    case "REVISE":
      return {
        background: "#fef3c7",
        border: "#fcd34d",
        color: "#92400e",
      };
    case "WAIT":
      return {
        background: "#eff6ff",
        border: "#bfdbfe",
        color: "#1d4ed8",
      };
    default:
      return {
        background: "#f1f5f9",
        border: "#cbd5e1",
        color: "#475569",
      };
  }
}

function formatApproverTextLines(
  approvers: JrEmailApproverRow[],
  currentApprover: FirstApproverRow,
) {
  if (approvers.length === 0) {
    return [
      `ผู้อนุมัติ 1: ${formatPersonDisplay(currentApprover.jr_appr_name, currentApprover.jr_appr_emp_no)}`.trim(),
    ];
  }

  return approvers.map((approver) => {
    const isCurrent = approver.jr_appr_emp_no === currentApprover.jr_appr_emp_no;
    const statusText = isCurrent ? "รออนุมัติรอบนี้" : formatApprovalStatus(approver.jr_appr_status);

    return `ผู้อนุมัติ ${approver.jr_appr_seq}: ${formatPersonDisplay(approver.jr_appr_name, approver.jr_appr_emp_no)} (${statusText})`.trim();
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
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: collapse; margin: 0;">
      <tr>
        <td style="width: 150px; padding: 8px 10px; border-bottom: 1px solid #e5e7eb; background: #f8fafc; color: #475569; font-size: 13px; font-weight: 700; vertical-align: top;">${escapeHtml(label)}</td>
        <td style="padding: 8px 10px; border-bottom: 1px solid #e5e7eb; color: #111827; font-size: 14px; font-weight: 800; vertical-align: top;">${escapeHtml(value || "-")}</td>
      </tr>
    </table>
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
    ccRecipients: "",
    requestDate: row.jr_req_need_dt || "",
    accountingCostType: row.jr_req_cost_type || "",
    budgetNo: row.jr_req_budget_no || "",
    costElement: row.jr_req_ac_code || "",
    costElementName: row.jr_req_ac_name || "",
    workType: row.jr_req_work_type || "",
    targetUnit: "",
    targetPlant: "",
    approvers: "",
    ranking: row.jr_req_rank || "",
    workDetail: row.jr_req_detail || "",
    operationStatus: row.jr_req_op_status || "",
    attachmentTempIds: "",
    attachmentMeta: "",
    attachmentExistingTouched: "0",
  };
}

async function getJrCcRecipientEmails(jrReqId: string) {
  await ensureJrRequestColumns();

  const rows = await prisma.$queryRaw<Array<{ jr_req_people_cc: string | null }>>`
    SELECT TOP (1) jr_req_people_cc
    FROM dbo.jr_req
    WHERE jr_req_id = ${jrReqId}
  `;
  const recipients = parseCcRecipients(rows[0]?.jr_req_people_cc || "");
  const lookupValues = Array.from(
    new Set(
      recipients
        .flatMap((recipient) => [recipient.id, recipient.username])
        .filter((value): value is string => Boolean(value?.trim()))
        .flatMap((value) => [value.trim(), value.trim().replace(/-/g, "")]),
    ),
  );

  if (lookupValues.length === 0) return [];

  const employees = await prisma.$queryRaw<Array<{ emp_email_bus: string | null }>>`
    SELECT DISTINCT emp_email_bus
    FROM dbo.emp_mstr
    WHERE emp_person_num IN (${Prisma.join(lookupValues)})
      OR emp_scg_emp_id IN (${Prisma.join(lookupValues)})
      OR REPLACE(emp_person_num, '-', '') IN (${Prisma.join(lookupValues)})
      OR REPLACE(emp_scg_emp_id, '-', '') IN (${Prisma.join(lookupValues)})
      OR emp_user_id IN (${Prisma.join(lookupValues)})
  `;

  return Array.from(
    new Set(
      employees
        .map((employee) => employee.emp_email_bus?.trim().toLowerCase() || "")
        .filter(Boolean),
    ),
  );
}

type JrMailInput = Parameters<typeof sendMail>[0];

async function sendMailWithJrCc(
  jrReqId: string,
  input: JrMailInput,
  options: { delivery?: JrCcDelivery } = {},
) {
  const delivery = options.delivery ?? "header";

  if (delivery === "none") {
    return await sendMail(input);
  }

  let selectedCcEmails: string[] = [];
  try {
    selectedCcEmails = await getJrCcRecipientEmails(jrReqId);
  } catch (error) {
    console.error("[mail] CC recipient lookup failed", {
      jrReqId,
      subject: input.subject,
      error,
    });
  }

  const toEmails = new Set(splitEmailAddresses(input.to));
  const existingCcEmails = input.cc ? splitEmailAddresses(input.cc) : [];
  const mergedCcEmails = Array.from(
    new Set([...existingCcEmails, ...selectedCcEmails]),
  ).filter((email) => !toEmails.has(email));

  if (delivery === "header") {
    return await sendMail({
      ...input,
      cc: mergedCcEmails.join(",") || undefined,
    });
  }

  const primaryResult = await sendMail(input);
  const primaryRecipientEmails = new Set([...toEmails, ...existingCcEmails]);
  const viewOnlyRecipients = selectedCcEmails.filter(
    (email) => !primaryRecipientEmails.has(email.toLowerCase()),
  );

  if (viewOnlyRecipients.length === 0) return primaryResult;

  try {

    const [request, attachments, approvers] = await Promise.all([
      getJrRequest(jrReqId),
      getAttachments(jrReqId),
      getAllApprovers(jrReqId),
    ]);

    if (!request) return primaryResult;

    const viewUrl = `${getAppBaseUrl()}/preview-jr?jrId=${encodeURIComponent(jrReqId)}`;
    const attachmentNames = getAttachmentNames(
      attachments,
      buildRequestInputFromEmailRow(request),
    );
    const text = [
      input.subject,
      `JR No.: ${request.jr_req_no}`,
      "คุณได้รับอีเมลนี้ในฐานะ CC / ผู้เกี่ยวข้อง",
      "อีเมลฉบับนี้ใช้สำหรับติดตามข้อมูลเท่านั้น ไม่มีลิงก์สำหรับอนุมัติ รับงาน ปฏิเสธ หรือแก้ไขเอกสาร",
      `ผู้แจ้งงาน: ${formatPersonDisplay(request.jr_req_emp_name, request.jr_req_emp_no)}`,
      `ประเภทงาน: ${request.jr_req_work_type || "-"}`,
      `รหัสเครื่องจักร: ${request.jr_req_mc_code || "-"}`,
      `รายละเอียดงาน: ${request.jr_req_detail || "-"}`,
      `เปิดดู JR: ${viewUrl}`,
    ].join("\n");
    const html = standardJrEmailHtml({
      jrNo: request.jr_req_no,
      title: input.subject.replace(/^\[JR Online\]\s*/i, ""),
      recipientName: "CC / ผู้เกี่ยวข้อง",
      request,
      attachmentNames,
      approvers,
      extraLines: `
        <div style="margin: 10px 0 16px; border: 1px solid #cbd5e1; background: #f8fafc; color: #334155; padding: 12px; font-size: 14px; font-weight: 700;">
          สำเนาสำหรับผู้เกี่ยวข้อง ใช้เพื่อติดตามข้อมูลเท่านั้น และไม่มีสิทธิ์ดำเนินการแทนผู้แจ้ง ผู้อนุมัติ หรือช่าง
        </div>
      `,
      actions: emailButton({
        href: viewUrl,
        label: "เปิดดู JR",
        color: "#111827",
        width: 108,
      }),
      footer: "อีเมลนี้ส่งถึง CC / ผู้เกี่ยวข้อง โดยไม่มี action token สำหรับดำเนินการใน Workflow",
    });

    await sendMail({
      to: viewOnlyRecipients.join(","),
      subject: input.subject,
      text,
      html,
      attachments: input.attachments,
    });
  } catch (error) {
    console.error("[mail] CC notification failed", {
      jrReqId,
      subject: input.subject,
      error,
    });
  }

  return primaryResult;
}

function splitEmailAddresses(value: string) {
  return value
    .split(/[;,]/)
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

function getAttachmentNames(attachments: JrEmailAttachmentRow[], requestInput: JrRequestInput) {
  if (attachments.length > 0) {
    return attachments.map((attachment) => attachment.jr_attach_org_name).join(", ");
  }

  return requestInput.attachmentTempIds ? "มีไฟล์แนบ" : "-";
}

async function buildMailAttachmentInfo(
  attachments: JrEmailAttachmentRow[],
  requestInput: JrRequestInput,
) {
  const attachmentNames = getAttachmentNames(attachments, requestInput);
  const mailAttachments = await buildMailAttachments(attachments);
  const skippedAttachmentNames = attachments
    .filter(
      (attachment) =>
        !mailAttachments.some(
          (mailAttachment) => mailAttachment.filename === attachment.jr_attach_org_name,
        ),
    )
    .map((attachment) => attachment.jr_attach_org_name);
  const attachmentSummary = skippedAttachmentNames.length > 0
    ? `${attachmentNames} (Skipped over 7MB or unavailable: ${skippedAttachmentNames.join(", ")})`
    : attachmentNames;

  return {
    attachmentSummary,
    mailAttachments,
  };
}

async function buildMailAttachments(attachments: JrEmailAttachmentRow[]) {
  const mailAttachments: Array<{
    filename: string;
    content: Buffer;
    contentType?: string;
  }> = [];

  for (const attachment of attachments) {
    if (!attachment.jr_attach_path) continue;

    const storedSize = Number(attachment.jr_attach_size ?? 0);

    if (storedSize > MAX_MAIL_ATTACHMENT_BYTES) {
      continue;
    }

    try {
      const filePath = resolveUploadPath(attachment.jr_attach_path);
      const fileStat = await stat(filePath);

      if (!fileStat.isFile() || fileStat.size > MAX_MAIL_ATTACHMENT_BYTES) {
        continue;
      }

      mailAttachments.push({
        filename: attachment.jr_attach_org_name || "attachment",
        content: await readFile(filePath),
        contentType: attachment.jr_attach_type || undefined,
      });
    } catch (error) {
      console.error("[mail] attachment skipped", {
        name: attachment.jr_attach_org_name,
        error,
      });
    }
  }

  return mailAttachments;
}

function getCenterNotificationRolesForJrNo(jrNo: string, workType?: string | null) {
  const responsibleUnit = workType?.trim().toUpperCase();

  if (responsibleUnit === "M" || responsibleUnit === "UT" || responsibleUnit === "ENG") {
    return getCenterTransferNotificationRolesForJrNo(jrNo, responsibleUnit);
  }

  const prefix = jrNo.split("-")[0]?.trim().toUpperCase() ?? "";

  if (!prefix) {
    return [...CENTER_NOTIFICATION_ROLES];
  }

  return normalizeCenterRoleValues([
    `C_${prefix}`,
    ...getKnownCenterRoleAliasesForPlant(prefix),
    "DISPATCHER",
  ]);
}

function getCenterTransferNotificationRolesForJrNo(
  jrNo: string,
  toUnit: "M" | "UT" | "ENG",
) {
  const plantRoles = getPlantSpecificCenterRolesForJrNo(jrNo);
  const targetRoles = plantRoles
    .filter((role) => role.startsWith("C_"))
    .flatMap((role) => {
      if (toUnit === "M") return [role, `C_M_${role.slice(2)}`];

      return `C_${toUnit}_${role.slice(2)}`;
    });

  return normalizeCenterRoleValues([
    ...targetRoles,
    toUnit === "M" ? "C_MTN_ADMIN" : `C_${toUnit}_ADMIN`,
  ]);
}

function getPlantSpecificCenterRolesForJrNo(jrNo: string) {
  const prefix = jrNo.split("-")[0]?.trim().toUpperCase() ?? "";

  if (!prefix) {
    return [];
  }

  return normalizeCenterRoleValues([
    `C_${prefix}`,
    ...getKnownCenterRoleAliasesForPlant(prefix),
  ]);
}

function getPlantAgnosticCenterRoles(roles: readonly string[]) {
  const hasCenterRole = roles.some((role) => role.trim().toUpperCase().startsWith("C_"));

  return hasCenterRole ? CENTER_NOTIFICATION_ROLES : roles;
}

function expandCenterRoleAliases(role: string) {
  const roleAliases: Record<string, readonly string[]> = {
    C_NE1: ["C_NE1", "C_NKIE"],
    C_NKIE: ["C_NKIE", "C_NE1"],
    C_HK1: ["C_HK1", "C_HK"],
    C_HK: ["C_HK", "C_HK1"],
  };

  return roleAliases[role] ?? [role];
}

function getKnownCenterRoleAliasesForPlant(plantCode: string) {
  const roleAliases: Record<string, readonly string[]> = {
    NKIE: ["C_NE1", "C_NKIE"],
    NE1: ["C_NE1", "C_NKIE"],
    HK: ["C_HK1", "C_HK"],
    HK1: ["C_HK1", "C_HK"],
    NK1: ["C_NK1"],
    NK2: ["C_NK2"],
  };

  return roleAliases[plantCode] ?? [];
}

function formatRanking(value: string) {
  const cleanValue = value.trim();
  const rankingLabels: Record<string, string> = {
    B1: "B1 (ภายในวันที่รับ)",
    B2: "B2 (ภายใน 2 วัน)",
    P1: "P1 (ภายใน 15 วัน)",
    P2: "P2 (ภายใน 30 วัน)",
    P3: "P3 (ภายใน 90 วัน)",
    E1: "E1 (ภายใน 120 วัน)",
    E2: "E2 (ภายใน 180 วัน)",
  };

  if (rankingLabels[cleanValue]) {
    return rankingLabels[cleanValue];
  }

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

function formatAssignmentUnitForEmail(value: string | null | undefined) {
  const unit = value?.trim().toUpperCase();

  switch (unit) {
    case "M":
      return "Maintenance";
    case "UT":
      return "Utility";
    case "ENG":
      return "Engineering";
    default:
      return value?.trim() || "-";
  }
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

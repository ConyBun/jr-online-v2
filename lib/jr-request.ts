import { formatJrNo, getBangkokDateKey } from "@/lib/jr-number";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { getAuditUserId } from "@/lib/audit-user";
import type { SessionUser } from "@/lib/session";
import {
  moveTempAttachmentToJr,
  validateTempAttachmentSet,
} from "@/lib/attachments";
import { isAdminUser } from "@/lib/roles";
import { clearJrAssignmentsForNewApprovalRound } from "@/lib/jr-assignment";
import { ensureJrReferenceColumns } from "@/lib/jr-reference-columns";
import {
  ensureJrStatusInfrastructure,
  getDefaultStatusSeq,
  getDefaultStatusSeqSup,
  JR_STATUS,
} from "@/lib/jr-status";
import {
  ensureJrWhoCanReadColumn,
  syncJrWhoCanReadUsers,
} from "@/lib/jr-who-can-read";
import { ensureJrVisibilityColumn } from "@/lib/jr-visibility";
import {
  ensureJrRoutingColumns,
  getJrNumberPlantCode,
} from "@/lib/jr-routing";

export type JrRequestInput = {
  requesterId: string;
  requesterName: string;
  requesterDepartment: string;
  requesterCostCenter: string;
  machineCode: string;
  machineName: string;
  problemCode: string;
  problemDetail: string;
  ccRecipients: string;
  requestDate: string;
  accountingCostType: string;
  budgetNo: string;
  costElement: string;
  costElementName: string;
  workType: string;
  targetUnit: string;
  targetPlant: string;
  approvers: string;
  ranking: string;
  workDetail: string;
  operationStatus: string;
  attachmentTempIds: string;
  attachmentMeta: string;
  attachmentExistingTouched: string;
};

export type JrCcRecipient = {
  id: string;
  username: string | null;
  name: string;
  department: string | null;
  costCenter: string | null;
  email: string | null;
};

const MAX_CC_RECIPIENTS = 20;
const MAX_CC_RECIPIENTS_JSON_LENGTH = 20_000;

type JrNoRow = {
  next_no: number;
};

type InsertedJrRow = {
  jr_req_id: bigint;
  jr_req_no: string;
};

type RevisableJrRow = {
  jr_req_id: string;
  jr_req_no: string;
  jr_req_need_dt: string | null;
  jr_req_emp_no: string | null;
  jr_req_emp_name: string | null;
  jr_req_dept: string | null;
  jr_req_cc: string | null;
  jr_req_mc_code: string | null;
  jr_req_pbm_code: string | null;
  jr_req_pbm_detail: string | null;
  jr_req_people_cc: string | null;
  jr_req_cost_type: string | null;
  jr_req_work_type: string | null;
  jr_req_target_unit: string | null;
  jr_req_target_plant: string | null;
  jr_req_rank: string | null;
  jr_req_budget_no: string | null;
  jr_req_ac_code: string | null;
  jr_req_ac_name: string | null;
  jr_req_detail: string | null;
  jr_req_op_status: string | null;
  jr_req_status: string | null;
};

type RevisableApproverRow = {
  jr_appr_seq: number;
  jr_appr_emp_no: string | null;
  jr_appr_name: string | null;
};

type AttachmentNameRow = {
  jr_attach_id: string;
  jr_attach_org_name: string | null;
  jr_attach_type: string | null;
  jr_attach_size: string | null;
};

type RemovedAttachmentRow = {
  jr_attach_id: bigint;
};

type RequesterIdentityRow = {
  emp_person_num: string | null;
  emp_scg_emp_id: string | null;
  emp_user_id: string | null;
  emp_email_bus: string | null;
};

type ApproverEmailRow = {
  emp_email_bus: string | null;
};

type ManagerEmailRow = {
  emp_manager_email: string | null;
};

export async function ensureJrRequestColumns() {
  await ensureJrStatusInfrastructure();
  await ensureJrReferenceColumns();
  await ensureJrWhoCanReadColumn();
  await ensureJrVisibilityColumn();

  await prisma.$executeRaw`
    IF COL_LENGTH('dbo.jr_req', 'jr_req_pbm_code') IS NULL
    BEGIN
      ALTER TABLE dbo.jr_req
      ADD jr_req_pbm_code nvarchar(100) NULL;
    END

    IF COL_LENGTH('dbo.jr_req', 'jr_req_pbm_detail') IS NULL
    BEGIN
      ALTER TABLE dbo.jr_req
      ADD jr_req_pbm_detail nvarchar(255) NULL;
    END

    IF COL_LENGTH('dbo.jr_req', 'jr_req_people_cc') IS NULL
    BEGIN
      ALTER TABLE dbo.jr_req
      ADD jr_req_people_cc nvarchar(max) NULL;
    END
  `;
  await ensureJrRoutingColumns();
}

export async function createJrRequest(input: JrRequestInput, user: SessionUser) {
  const missingFields = validateJrRequestInput(input);

  if (missingFields.length > 0) {
    throw new JrRequestValidationError(missingFields);
  }

  const tempAttachmentIds = parseTempAttachmentIds(input.attachmentTempIds);
  await validateRequestAttachments(tempAttachmentIds, user.id);

  const dateKey = getBangkokDateKey();
  const jrNumberPlantCode = getJrNumberPlantCode(input, user);
  const jrNoPrefix = jrNumberPlantCode ? `${jrNumberPlantCode.trim().toUpperCase()}-` : "";
  const bypassApproval = isBreakdownRequest(input);
  const submittedStatus = bypassApproval ? JR_STATUS.WAIT_ASSIGN : JR_STATUS.WAIT_APPROVE;
  const submittedStatusSeq = getDefaultStatusSeq(submittedStatus);
  const submittedStatusSeqSup = getDefaultStatusSeqSup(submittedStatus);
  const auditUserId = await getAuditUserId(user);

  await ensureJrRequestColumns();

  return await prisma.$transaction(async (tx) => {
    const nextRows = await tx.$queryRaw<JrNoRow[]>`
      SELECT
        ISNULL(MAX(TRY_CONVERT(int, RIGHT(jr_req_no, 3))), 0) + 1 AS next_no
      FROM dbo.jr_req WITH (UPDLOCK, HOLDLOCK)
      WHERE jr_req_no LIKE ${`${jrNoPrefix}${dateKey}-%`}
    `;
    const nextNo = nextRows[0]?.next_no ?? 1;
    const jrNo = formatJrNo(dateKey, nextNo, jrNumberPlantCode);

    const insertedRows = await tx.$queryRaw<InsertedJrRow[]>`
      DECLARE @inserted TABLE (
        jr_req_id bigint,
        jr_req_no nvarchar(80)
      );

      INSERT INTO dbo.jr_req (
        jr_req_no,
        jr_req_rev,
        jr_req_dt,
        jr_req_need_dt,
        jr_req_emp_no,
        jr_req_emp_name,
        jr_req_dept,
        jr_req_cc,
        jr_req_com_code,
        jr_req_mc_code,
        jr_req_pbm_code,
        jr_req_pbm_detail,
        jr_req_people_cc,
        jr_req_cost_type,
        jr_req_work_type,
        jr_req_target_unit,
        jr_req_target_plant,
        jr_req_rank,
        jr_req_budget_no,
        jr_req_ac_code,
        jr_req_ac_name,
        jr_req_detail,
        jr_req_op_status,
        jr_req_status,
        jr_req_status_seq,
        jr_req_status_seq_sup,
        jr_req_draft_data,
        jr_req_cr_by,
        jr_req_cr_dt,
        jr_req_upd_by,
        jr_req_upd_dt
      )
      OUTPUT inserted.jr_req_id, inserted.jr_req_no INTO @inserted
      VALUES (
        ${jrNo},
        0,
        SYSDATETIME(),
        ${input.requestDate || null},
        ${input.requesterId || user.id},
        ${input.requesterName || user.name},
        ${input.requesterDepartment || null},
        ${input.requesterCostCenter || null},
        ${user.companyCode},
        ${input.machineCode || null},
        ${input.problemCode || null},
        ${input.problemDetail || null},
        ${input.ccRecipients || null},
        ${input.accountingCostType || null},
        ${input.workType || null},
        ${input.targetUnit || null},
        ${input.targetPlant || null},
        ${input.ranking || null},
        ${input.budgetNo || null},
        ${input.costElement || null},
        ${input.costElementName || null},
        ${input.workDetail || null},
        ${input.operationStatus || null},
        ${submittedStatus},
        ${submittedStatusSeq},
        ${submittedStatusSeqSup},
        ${null},
        ${auditUserId},
        SYSDATETIME(),
        ${auditUserId},
        SYSDATETIME()
      );

      SELECT jr_req_id, jr_req_no FROM @inserted;
    `;
    const jrReqId = insertedRows[0]?.jr_req_id;

    if (jrReqId) {
      const whoCanReadCandidates = await getWhoCanReadCandidates(tx, input, user);
      await syncJrWhoCanReadUsers(tx, jrReqId, [
        ...whoCanReadCandidates,
      ]);

      const approvers = bypassApproval ? [] : parseApprovers(input.approvers);

      for (const approver of approvers) {
        const approverEmail = await resolveApproverEmail(tx, approver, input);

        await tx.$executeRaw`
          INSERT INTO dbo.jr_appr (
            jr_appr_req_id,
            jr_appr_req_no,
            jr_appr_seq,
            jr_appr_emp_no,
            jr_appr_name,
            jr_appr_email,
            jr_appr_pos,
            jr_appr_status,
            jr_appr_dt,
            jr_appr_remark,
            jr_appr_cr_by,
            jr_appr_cr_dt,
            jr_appr_upd_by,
            jr_appr_upd_dt
          )
          VALUES (
            ${jrReqId},
            ${jrNo},
            ${approver.seq},
            ${approver.empNo},
            ${approver.name},
            ${approverEmail},
            ${null},
            ${"WAIT"},
            ${null},
            ${null},
            ${user.id},
            SYSDATETIME(),
            ${user.id},
            SYSDATETIME()
          )
        `;
      }

      for (const tempId of tempAttachmentIds) {
        const attachment = await moveTempAttachmentToJr(tempId, jrNo, user.id);

        await tx.$executeRaw`
          INSERT INTO dbo.jr_attach (
            jr_attach_req_id,
            jr_attach_req_no,
            jr_attach_name,
            jr_attach_org_name,
            jr_attach_path,
            jr_attach_type,
            jr_attach_size,
            jr_attach_by,
            jr_attach_dt
          )
          VALUES (
            ${jrReqId},
            ${jrNo},
            ${attachment.storedName},
            ${attachment.originalName},
            ${attachment.filePath},
            ${attachment.mimeType},
            ${attachment.fileSize},
            ${user.id},
            SYSDATETIME()
          )
        `;
      }

      await tx.$executeRaw`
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
          ${"SUBMIT"},
          ${JR_STATUS.DRAFT},
          ${submittedStatus},
          ${user.id},
          SYSDATETIME(),
          ${bypassApproval ? `Create JR ${jrNo} and send directly to Center` : `Create JR ${jrNo} and submit for approval`}
        )
      `;
    }

    return {
      id: insertedRows[0]?.jr_req_id.toString() ?? "",
      jrNo: insertedRows[0]?.jr_req_no ?? jrNo,
      submittedDirectly: bypassApproval,
    };
  });
}

export async function submitDraftJrRequest(
  draftId: string,
  input: JrRequestInput,
  user: SessionUser,
) {
  const isAdmin = await isAdminUser(user);
  const missingFields = validateJrRequestInput(input);

  if (missingFields.length > 0) {
    throw new JrRequestValidationError(missingFields);
  }

  const dateKey = getBangkokDateKey();
  const jrNumberPlantCode = getJrNumberPlantCode(input, user);
  const jrNoPrefix = jrNumberPlantCode ? `${jrNumberPlantCode.trim().toUpperCase()}-` : "";
  const bypassApproval = isBreakdownRequest(input);
  const submittedStatus = bypassApproval ? JR_STATUS.WAIT_ASSIGN : JR_STATUS.WAIT_APPROVE;
  const submittedStatusSeq = getDefaultStatusSeq(submittedStatus);
  const submittedStatusSeqSup = getDefaultStatusSeqSup(submittedStatus);
  const auditUserId = await getAuditUserId(user);

  if (!/^\d+$/.test(draftId)) {
    return await createJrRequest(input, user);
  }

  const tempAttachmentIds = parseTempAttachmentIds(input.attachmentTempIds);
  const existingDraftTempIds = isAdmin
    ? await getDraftTempAttachmentIds(draftId)
    : [];
  await validateRequestAttachments(
    tempAttachmentIds,
    user.id,
    existingDraftTempIds,
  );

  await ensureJrRequestColumns();

  return await prisma.$transaction(async (tx) => {
    const draftRows = await tx.$queryRaw<Array<{ jr_req_id: bigint }>>`
      SELECT TOP (1)
        jr_req_id
      FROM dbo.jr_req WITH (UPDLOCK, HOLDLOCK)
      WHERE CONVERT(varchar(30), jr_req_id) = ${draftId}
        AND jr_req_status = ${JR_STATUS.DRAFT}
        AND (
          jr_req_emp_no = ${user.id}
          OR jr_req_cr_by = ${user.id}
          OR jr_req_cr_by = ${user.username}
          OR ${isAdmin ? 1 : 0} = 1
        )
    `;
    const draft = draftRows[0];

    if (!draft) {
      throw new JrRequestValidationError(["Draft not found or forbidden"]);
    }

    const nextRows = await tx.$queryRaw<JrNoRow[]>`
      SELECT
        ISNULL(MAX(TRY_CONVERT(int, RIGHT(jr_req_no, 3))), 0) + 1 AS next_no
      FROM dbo.jr_req WITH (UPDLOCK, HOLDLOCK)
      WHERE jr_req_no LIKE ${`${jrNoPrefix}${dateKey}-%`}
    `;
    const nextNo = nextRows[0]?.next_no ?? 1;
    const jrNo = formatJrNo(dateKey, nextNo, jrNumberPlantCode);

    await tx.$executeRaw`
      UPDATE dbo.jr_req
      SET jr_req_no = ${jrNo},
          jr_req_need_dt = ${input.requestDate || null},
          jr_req_emp_no = ${input.requesterId || user.id},
          jr_req_emp_name = ${input.requesterName || user.name},
          jr_req_dept = ${input.requesterDepartment || null},
          jr_req_cc = ${input.requesterCostCenter || null},
          jr_req_com_code = ${user.companyCode},
          jr_req_mc_code = ${input.machineCode || null},
          jr_req_pbm_code = ${input.problemCode || null},
          jr_req_pbm_detail = ${input.problemDetail || null},
          jr_req_people_cc = ${input.ccRecipients || null},
          jr_req_cost_type = ${input.accountingCostType || null},
          jr_req_work_type = ${input.workType || null},
          jr_req_target_unit = ${input.targetUnit || null},
          jr_req_target_plant = ${input.targetPlant || null},
          jr_req_rank = ${input.ranking || null},
          jr_req_budget_no = ${input.budgetNo || null},
          jr_req_ac_code = ${input.costElement || null},
          jr_req_ac_name = ${input.costElementName || null},
          jr_req_detail = ${input.workDetail || null},
          jr_req_op_status = ${input.operationStatus || null},
          jr_req_status = ${submittedStatus},
          jr_req_status_seq = ${submittedStatusSeq},
          jr_req_status_seq_sup = ${submittedStatusSeqSup},
          jr_req_draft_data = NULL,
          jr_req_upd_by = ${auditUserId},
          jr_req_upd_dt = SYSDATETIME()
      WHERE jr_req_id = ${draft.jr_req_id}
    `;

    const whoCanReadCandidates = await getWhoCanReadCandidates(tx, input, user);
    await syncJrWhoCanReadUsers(tx, draft.jr_req_id, [...whoCanReadCandidates]);

    const approvers = bypassApproval ? [] : parseApprovers(input.approvers);

    for (const approver of approvers) {
      const approverEmail = await resolveApproverEmail(tx, approver, input);

      await tx.$executeRaw`
        INSERT INTO dbo.jr_appr (
          jr_appr_req_id,
          jr_appr_req_no,
          jr_appr_seq,
          jr_appr_emp_no,
          jr_appr_name,
          jr_appr_email,
          jr_appr_pos,
          jr_appr_status,
          jr_appr_dt,
          jr_appr_remark,
          jr_appr_cr_by,
          jr_appr_cr_dt,
          jr_appr_upd_by,
          jr_appr_upd_dt
        )
        VALUES (
          ${draft.jr_req_id},
          ${jrNo},
          ${approver.seq},
          ${approver.empNo},
          ${approver.name},
          ${approverEmail},
          ${null},
          ${"WAIT"},
          ${null},
          ${null},
          ${user.id},
          SYSDATETIME(),
          ${user.id},
          SYSDATETIME()
        )
      `;
    }

    for (const tempId of tempAttachmentIds) {
      const attachment = await moveTempAttachmentToJr(
        tempId,
        jrNo,
        isAdmin ? undefined : user.id,
      );

      await tx.$executeRaw`
        INSERT INTO dbo.jr_attach (
          jr_attach_req_id,
          jr_attach_req_no,
          jr_attach_name,
          jr_attach_org_name,
          jr_attach_path,
          jr_attach_type,
          jr_attach_size,
          jr_attach_by,
          jr_attach_dt
        )
        VALUES (
          ${draft.jr_req_id},
          ${jrNo},
          ${attachment.storedName},
          ${attachment.originalName},
          ${attachment.filePath},
          ${attachment.mimeType},
          ${attachment.fileSize},
          ${user.id},
          SYSDATETIME()
        )
      `;
    }

    await tx.$executeRaw`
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
        ${draft.jr_req_id},
        ${jrNo},
        ${"SUBMIT"},
        ${JR_STATUS.DRAFT},
        ${submittedStatus},
        ${user.id},
        SYSDATETIME(),
        ${bypassApproval ? `Submit draft JR ${jrNo} directly to Center` : `Submit draft JR ${jrNo} for approval`}
      )
    `;

    return {
      id: draft.jr_req_id.toString(),
      jrNo,
      submittedDirectly: bypassApproval,
    };
  });
}

export async function getRevisableJrRequest(jrId: string, user: SessionUser) {
  const isAdmin = await isAdminUser(user);
  await ensureJrRequestColumns();

  const rows = await prisma.$queryRaw<RevisableJrRow[]>`
    SELECT TOP (1)
      CONVERT(varchar(30), jr_req_id) AS jr_req_id,
      jr_req_no,
      CONVERT(varchar(10), jr_req_need_dt, 23) AS jr_req_need_dt,
      jr_req_emp_no,
      jr_req_emp_name,
      jr_req_dept,
      jr_req_cc,
      jr_req_mc_code,
      jr_req_pbm_code,
      jr_req_pbm_detail,
      jr_req_people_cc,
      jr_req_cost_type,
      jr_req_work_type,
      jr_req_target_unit,
      jr_req_target_plant,
      jr_req_rank,
      jr_req_budget_no,
      jr_req_ac_code,
      jr_req_ac_name,
      jr_req_detail,
      jr_req_op_status,
      jr_req_status
    FROM dbo.jr_req
    WHERE jr_req_id = ${jrId}
      AND jr_req_status = ${"REVISE"}
      AND (
        jr_req_emp_no = ${user.id}
        OR jr_req_cr_by = ${user.id}
        OR jr_req_cr_by = ${user.username}
        OR ${isAdmin ? 1 : 0} = 1
      )
  `;
  const jr = rows[0];

  if (!jr) return null;
  const legacyDetail = parseLegacyWorkDetail(jr.jr_req_detail || "");

  const [approvers, attachments] = await Promise.all([
    prisma.$queryRaw<RevisableApproverRow[]>`
      SELECT
        jr_appr_seq,
        jr_appr_emp_no,
        jr_appr_name
      FROM dbo.jr_appr
      WHERE jr_appr_req_id = ${jrId}
      ORDER BY jr_appr_seq ASC
    `,
    prisma.$queryRaw<AttachmentNameRow[]>`
      SELECT
        CONVERT(varchar(30), jr_attach_id) AS jr_attach_id,
        jr_attach_org_name,
        jr_attach_type,
        CONVERT(varchar(30), jr_attach_size) AS jr_attach_size
      FROM dbo.jr_attach
      WHERE jr_attach_req_id = ${jrId}
      ORDER BY jr_attach_id ASC
    `,
  ]);

  return {
    jrId: jr.jr_req_id,
    jrNo: jr.jr_req_no,
    data: {
      requesterId: jr.jr_req_emp_no || "",
      requesterName: jr.jr_req_emp_name || "",
      requesterDepartment: jr.jr_req_dept || "",
      requesterCostCenter: jr.jr_req_cc || "",
      machineCode: jr.jr_req_mc_code || "",
      machineName: "",
      problemCode: jr.jr_req_pbm_code || legacyDetail.problemCode,
      problemDetail: jr.jr_req_pbm_detail || legacyDetail.problemDetail,
      ccRecipients: jr.jr_req_people_cc || "",
      requestDate: jr.jr_req_need_dt || "",
      accountingCostType: jr.jr_req_cost_type || "",
      budgetNo: jr.jr_req_budget_no || "",
      costElement: jr.jr_req_ac_code || "",
      costElementName: jr.jr_req_ac_name || "",
      workType: jr.jr_req_work_type || "",
      targetUnit: jr.jr_req_target_unit || "",
      targetPlant: jr.jr_req_target_plant || "",
      approvers: approvers
        .map((approver) =>
          `${approver.jr_appr_emp_no || ""} ${approver.jr_appr_name || ""}`.trim(),
        )
        .filter(Boolean)
        .join(", "),
      ranking: jr.jr_req_rank || "",
      workDetail: legacyDetail.workDetail,
      operationStatus: jr.jr_req_op_status || "",
      attachmentTempIds: "",
      attachmentNames: attachments
        .map((attachment) => attachment.jr_attach_org_name || "")
        .filter(Boolean)
        .join(", "),
      attachmentCount: attachments.length.toString(),
      attachmentMeta: JSON.stringify(
        attachments
          .map((attachment) => ({
            id: attachment.jr_attach_id,
            name: attachment.jr_attach_org_name || "",
            type: attachment.jr_attach_type || "",
            size: Number(attachment.jr_attach_size || 0),
            source: "existing" as const,
          }))
          .filter((attachment) => attachment.id && attachment.name),
      ),
      jrNo: jr.jr_req_no,
    },
  };
}

export async function resubmitRevisedJrRequest(
  jrId: string,
  input: JrRequestInput,
  user: SessionUser,
) {
  const isAdmin = await isAdminUser(user);
  const missingFields = validateJrRequestInput(input);
  const bypassApproval = isBreakdownRequest(input);
  const submittedStatus = bypassApproval ? JR_STATUS.WAIT_ASSIGN : JR_STATUS.WAIT_APPROVE;
  const submittedStatusSeq = getDefaultStatusSeq(submittedStatus);
  const submittedStatusSeqSup = getDefaultStatusSeqSup(submittedStatus);
  const auditUserId = await getAuditUserId(user);
  await ensureJrRequestColumns();

  if (missingFields.length > 0) {
    throw new JrRequestValidationError(missingFields);
  }

  const tempAttachmentIds = parseTempAttachmentIds(input.attachmentTempIds);
  const retainedExistingAttachmentIds = parseExistingAttachmentIds(
    input.attachmentMeta,
    input.attachmentExistingTouched === "1",
  );
  await validateRequestAttachments(tempAttachmentIds, user.id);

  return await prisma.$transaction(async (tx) => {
    const existingRows = await tx.$queryRaw<InsertedJrRow[]>`
      SELECT TOP (1)
        jr_req_id,
        jr_req_no
      FROM dbo.jr_req WITH (UPDLOCK, HOLDLOCK)
      WHERE jr_req_id = ${jrId}
        AND jr_req_status = ${"REVISE"}
        AND (
          jr_req_emp_no = ${user.id}
          OR jr_req_cr_by = ${user.id}
          OR jr_req_cr_by = ${user.username}
          OR ${isAdmin ? 1 : 0} = 1
        )
    `;
    const existing = existingRows[0];

    if (!existing) {
      throw new JrRequestValidationError(["JR ไม่อยู่ในสถานะ Revise หรือไม่มีสิทธิ์แก้ไข"]);
    }

    await tx.$executeRaw`
      UPDATE dbo.jr_req
      SET jr_req_rev = ISNULL(jr_req_rev, 0) + 1,
          jr_req_need_dt = ${input.requestDate || null},
          jr_req_emp_no = ${input.requesterId || user.id},
          jr_req_emp_name = ${input.requesterName || user.name},
          jr_req_dept = ${input.requesterDepartment || null},
          jr_req_cc = ${input.requesterCostCenter || null},
          jr_req_com_code = ${user.companyCode},
          jr_req_mc_code = ${input.machineCode || null},
          jr_req_pbm_code = ${input.problemCode || null},
          jr_req_pbm_detail = ${input.problemDetail || null},
          jr_req_people_cc = ${input.ccRecipients || null},
          jr_req_cost_type = ${input.accountingCostType || null},
          jr_req_work_type = ${input.workType || null},
          jr_req_target_unit = ${input.targetUnit || null},
          jr_req_target_plant = ${input.targetPlant || null},
          jr_req_rank = ${input.ranking || null},
          jr_req_budget_no = ${input.budgetNo || null},
          jr_req_ac_code = ${input.costElement || null},
          jr_req_ac_name = ${input.costElementName || null},
          jr_req_detail = ${input.workDetail || null},
          jr_req_op_status = ${input.operationStatus || null},
          jr_req_status = ${submittedStatus},
          jr_req_status_seq = ${submittedStatusSeq},
          jr_req_status_seq_sup = ${submittedStatusSeqSup},
          jr_req_upd_by = ${auditUserId},
          jr_req_upd_dt = SYSDATETIME()
      WHERE jr_req_id = ${jrId}
    `;

    const whoCanReadCandidates = await getWhoCanReadCandidates(tx, input, user);
    await clearJrAssignmentsForNewApprovalRound(tx, jrId);
    await syncJrWhoCanReadUsers(tx, jrId, [...whoCanReadCandidates]);
    await removeDeletedExistingAttachments(tx, jrId, retainedExistingAttachmentIds);

    await tx.$executeRaw`
      DELETE FROM dbo.jr_appr_token
      WHERE jr_tok_req_id = ${jrId}
    `;

    await tx.$executeRaw`
      DELETE FROM dbo.jr_appr
      WHERE jr_appr_req_id = ${jrId}
    `;

    const approvers = bypassApproval ? [] : parseApprovers(input.approvers);

    for (const approver of approvers) {
      const approverEmail = await resolveApproverEmail(tx, approver, input);

      await tx.$executeRaw`
        INSERT INTO dbo.jr_appr (
          jr_appr_req_id,
          jr_appr_req_no,
          jr_appr_seq,
          jr_appr_emp_no,
          jr_appr_name,
          jr_appr_email,
          jr_appr_pos,
          jr_appr_status,
          jr_appr_dt,
          jr_appr_remark,
          jr_appr_cr_by,
          jr_appr_cr_dt,
          jr_appr_upd_by,
          jr_appr_upd_dt
        )
        VALUES (
          ${jrId},
          ${existing.jr_req_no},
          ${approver.seq},
          ${approver.empNo},
          ${approver.name},
          ${approverEmail},
          ${null},
          ${"WAIT"},
          ${null},
          ${null},
          ${user.id},
          SYSDATETIME(),
          ${user.id},
          SYSDATETIME()
        )
      `;
    }

    for (const tempId of tempAttachmentIds) {
      const attachment = await moveTempAttachmentToJr(
        tempId,
        existing.jr_req_no,
        user.id,
      );

      await tx.$executeRaw`
        INSERT INTO dbo.jr_attach (
          jr_attach_req_id,
          jr_attach_req_no,
          jr_attach_name,
          jr_attach_org_name,
          jr_attach_path,
          jr_attach_type,
          jr_attach_size,
          jr_attach_by,
          jr_attach_dt
        )
        VALUES (
          ${jrId},
          ${existing.jr_req_no},
          ${attachment.storedName},
          ${attachment.originalName},
          ${attachment.filePath},
          ${attachment.mimeType},
          ${attachment.fileSize},
          ${user.id},
          SYSDATETIME()
        )
      `;
    }

    await tx.$executeRaw`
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
        ${jrId},
        ${existing.jr_req_no},
        ${"RESUBMIT"},
        ${"REVISE"},
        ${submittedStatus},
        ${user.id},
        SYSDATETIME(),
        ${bypassApproval ? `Revise JR ${existing.jr_req_no} and send directly to Center` : `Revise JR ${existing.jr_req_no} and resubmit for approval`}
      )
    `;

    return {
      id: existing.jr_req_id.toString(),
      jrNo: existing.jr_req_no,
      submittedDirectly: bypassApproval,
    };
  });
}

export async function saveRevisedJrRequest(
  jrId: string,
  input: JrRequestInput,
  user: SessionUser,
) {
  const isAdmin = await isAdminUser(user);
  const auditUserId = await getAuditUserId(user);
  const tempAttachmentIds = parseTempAttachmentIds(input.attachmentTempIds);
  const retainedExistingAttachmentIds = parseExistingAttachmentIds(
    input.attachmentMeta,
    input.attachmentExistingTouched === "1",
  );
  await ensureJrRequestColumns();
  await validateRequestAttachments(tempAttachmentIds, user.id);

  const result = await prisma.$executeRaw`
    UPDATE dbo.jr_req
    SET jr_req_need_dt = ${input.requestDate || null},
        jr_req_emp_no = ${input.requesterId || user.id},
        jr_req_emp_name = ${input.requesterName || user.name},
        jr_req_dept = ${input.requesterDepartment || null},
        jr_req_cc = ${input.requesterCostCenter || null},
        jr_req_com_code = ${user.companyCode},
        jr_req_mc_code = ${input.machineCode || null},
        jr_req_pbm_code = ${input.problemCode || null},
        jr_req_pbm_detail = ${input.problemDetail || null},
        jr_req_people_cc = ${input.ccRecipients || null},
        jr_req_cost_type = ${input.accountingCostType || null},
        jr_req_work_type = ${input.workType || null},
        jr_req_target_unit = ${input.targetUnit || null},
        jr_req_target_plant = ${input.targetPlant || null},
        jr_req_rank = ${input.ranking || null},
        jr_req_budget_no = ${input.budgetNo || null},
        jr_req_ac_code = ${input.costElement || null},
        jr_req_ac_name = ${input.costElementName || null},
        jr_req_detail = ${input.workDetail || null},
        jr_req_op_status = ${input.operationStatus || null},
        jr_req_upd_by = ${auditUserId},
        jr_req_upd_dt = SYSDATETIME()
    WHERE jr_req_id = ${jrId}
      AND jr_req_status = ${"REVISE"}
      AND (
        jr_req_emp_no = ${user.id}
        OR jr_req_cr_by = ${user.id}
        OR jr_req_cr_by = ${user.username}
        OR ${isAdmin ? 1 : 0} = 1
      )
  `;

  if (result === 0) {
    throw new JrRequestValidationError(["JR ไม่อยู่ในสถานะ Revise หรือไม่มีสิทธิ์แก้ไข"]);
  }

  await prisma.$transaction(async (tx) => {
    const whoCanReadCandidates = await getWhoCanReadCandidates(tx, input, user);
    await syncJrWhoCanReadUsers(tx, jrId, [...whoCanReadCandidates]);
    await removeDeletedExistingAttachments(tx, jrId, retainedExistingAttachmentIds);
  });

  const jrRows = await prisma.$queryRaw<Array<{ jr_req_no: string | null }>>`
    SELECT TOP (1) jr_req_no
    FROM dbo.jr_req
    WHERE jr_req_id = ${jrId}
  `;
  const jrNo = jrRows[0]?.jr_req_no ?? null;

  if (tempAttachmentIds.length > 0) {
    if (!jrNo) {
      throw new JrRequestValidationError(["JR No."]);
    }

    for (const tempId of tempAttachmentIds) {
      const attachment = await moveTempAttachmentToJr(
        tempId,
        jrNo,
        user.id,
      );

      await prisma.$executeRaw`
        INSERT INTO dbo.jr_attach (
          jr_attach_req_id,
          jr_attach_req_no,
          jr_attach_name,
          jr_attach_org_name,
          jr_attach_path,
          jr_attach_type,
          jr_attach_size,
          jr_attach_by,
          jr_attach_dt
        )
        VALUES (
          ${jrId},
          ${jrNo},
          ${attachment.storedName},
          ${attachment.originalName},
          ${attachment.filePath},
          ${attachment.mimeType},
          ${attachment.fileSize},
          ${user.id},
          SYSDATETIME()
        )
      `;
    }
  }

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
      ${jrId},
      ${jrNo},
      ${"SAVE_REVISE"},
      ${"REVISE"},
      ${"REVISE"},
      ${user.id},
      SYSDATETIME(),
      ${"Save revised JR changes"}
    )
  `;

  return { id: jrId };
}

async function getWhoCanReadCandidates(
  tx: Prisma.TransactionClient,
  input: JrRequestInput,
  user: SessionUser,
) {
  const baseCandidates = [
    input.requesterId,
    input.requesterName,
    user.username,
    user.id,
    user.name,
    user.email,
  ];
  const verifiedCcCandidates = await getVerifiedCcCandidates(tx, input.ccRecipients);
  const requesterLookupValues = Array.from(
    new Set(
      [input.requesterId, input.requesterName]
        .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
        .flatMap((value) => {
          const trimmed = value.trim();
          return [trimmed, trimmed.replace(/-/g, "")];
        }),
    ),
  );

  if (requesterLookupValues.length === 0) {
    return [...baseCandidates, ...verifiedCcCandidates];
  }

  const requesterRows = await tx.$queryRaw<RequesterIdentityRow[]>`
    SELECT TOP (1)
      emp_person_num,
      emp_scg_emp_id,
      emp_user_id,
      emp_email_bus
    FROM dbo.emp_mstr
    WHERE emp_person_num IN (${Prisma.join(requesterLookupValues)})
      OR emp_scg_emp_id IN (${Prisma.join(requesterLookupValues)})
      OR REPLACE(emp_person_num, '-', '') IN (${Prisma.join(requesterLookupValues)})
      OR REPLACE(emp_scg_emp_id, '-', '') IN (${Prisma.join(requesterLookupValues)})
      OR emp_user_id IN (${Prisma.join(requesterLookupValues)})
      OR emp_email_bus IN (${Prisma.join(requesterLookupValues)})
      OR LTRIM(RTRIM(CONCAT(emp_th_firstname, N' ', emp_th_lastname))) IN (${Prisma.join(requesterLookupValues)})
      OR LTRIM(RTRIM(CONCAT(emp_en_firstname, N' ', emp_en_lastname))) IN (${Prisma.join(requesterLookupValues)})
    ORDER BY emp_person_num ASC
  `;
  const requester = requesterRows[0];

  return [
    ...baseCandidates,
    requester?.emp_person_num,
    requester?.emp_scg_emp_id,
    requester?.emp_user_id,
    requester?.emp_email_bus,
    ...verifiedCcCandidates,
  ];
}

async function getVerifiedCcCandidates(
  tx: Prisma.TransactionClient,
  value?: string | null,
) {
  const lookupValues = getIdentityLookupValues(
    parseCcRecipients(value).flatMap((recipient) => [recipient.id, recipient.username]),
  );

  if (lookupValues.length === 0) return [];

  const rows = await tx.$queryRaw<RequesterIdentityRow[]>`
    SELECT
      emp_person_num,
      emp_scg_emp_id,
      emp_user_id,
      emp_email_bus
    FROM dbo.emp_mstr
    WHERE emp_person_num IN (${Prisma.join(lookupValues)})
      OR emp_scg_emp_id IN (${Prisma.join(lookupValues)})
      OR REPLACE(emp_person_num, '-', '') IN (${Prisma.join(lookupValues)})
      OR REPLACE(emp_scg_emp_id, '-', '') IN (${Prisma.join(lookupValues)})
      OR emp_user_id IN (${Prisma.join(lookupValues)})
  `;

  return rows.flatMap((row) => [
    row.emp_person_num,
    row.emp_scg_emp_id,
    row.emp_user_id,
    row.emp_email_bus,
  ]);
}

async function resolveApproverEmail(
  tx: Prisma.TransactionClient,
  approver: ReturnType<typeof parseApprovers>[number],
  input: JrRequestInput,
) {
  const approverLookupValues = getIdentityLookupValues([approver.empNo, approver.name]);

  if (approverLookupValues.length === 0) {
    return null;
  }

  const directRows = await tx.$queryRaw<ApproverEmailRow[]>`
    SELECT TOP (1)
      emp_email_bus
    FROM dbo.emp_mstr
    WHERE emp_person_num IN (${Prisma.join(approverLookupValues)})
      OR emp_scg_emp_id IN (${Prisma.join(approverLookupValues)})
      OR REPLACE(emp_person_num, '-', '') IN (${Prisma.join(approverLookupValues)})
      OR REPLACE(emp_scg_emp_id, '-', '') IN (${Prisma.join(approverLookupValues)})
      OR emp_user_id IN (${Prisma.join(approverLookupValues)})
      OR emp_email_bus IN (${Prisma.join(approverLookupValues)})
      OR LTRIM(RTRIM(CONCAT(emp_th_firstname, N' ', emp_th_lastname))) IN (${Prisma.join(approverLookupValues)})
      OR LTRIM(RTRIM(CONCAT(emp_en_firstname, N' ', emp_en_lastname))) IN (${Prisma.join(approverLookupValues)})
    ORDER BY
      CASE WHEN emp_scg_emp_id IN (${Prisma.join(approverLookupValues)}) THEN 0 ELSE 1 END,
      CASE WHEN emp_person_num IN (${Prisma.join(approverLookupValues)}) THEN 0 ELSE 1 END,
      emp_person_num ASC
  `;
  const directEmail = directRows[0]?.emp_email_bus?.trim();

  if (directEmail) {
    return directEmail;
  }

  const requesterLookupValues = getIdentityLookupValues([input.requesterId, input.requesterName]);

  if (requesterLookupValues.length === 0) {
    return null;
  }

  const managerRows = await tx.$queryRaw<ManagerEmailRow[]>`
    SELECT TOP (1)
      emp_manager_email
    FROM dbo.emp_mstr
    WHERE (
        emp_person_num IN (${Prisma.join(requesterLookupValues)})
        OR emp_scg_emp_id IN (${Prisma.join(requesterLookupValues)})
        OR REPLACE(emp_person_num, '-', '') IN (${Prisma.join(requesterLookupValues)})
        OR REPLACE(emp_scg_emp_id, '-', '') IN (${Prisma.join(requesterLookupValues)})
        OR emp_user_id IN (${Prisma.join(requesterLookupValues)})
        OR emp_email_bus IN (${Prisma.join(requesterLookupValues)})
        OR LTRIM(RTRIM(CONCAT(emp_th_firstname, N' ', emp_th_lastname))) IN (${Prisma.join(requesterLookupValues)})
        OR LTRIM(RTRIM(CONCAT(emp_en_firstname, N' ', emp_en_lastname))) IN (${Prisma.join(requesterLookupValues)})
      )
      AND (
        emp_manager_per_num IN (${Prisma.join(approverLookupValues)})
        OR emp_manager_user_id IN (${Prisma.join(approverLookupValues)})
        OR emp_manager_email IN (${Prisma.join(approverLookupValues)})
        OR emp_manager_name IN (${Prisma.join(approverLookupValues)})
      )
    ORDER BY emp_person_num ASC
  `;

  return managerRows[0]?.emp_manager_email?.trim() || null;
}

function getIdentityLookupValues(values: Array<string | null | undefined>) {
  return Array.from(
    new Set(
      values
        .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
        .flatMap((value) => {
          const trimmed = value.trim();
          return [trimmed, trimmed.replace(/-/g, "")];
        })
        .filter(Boolean),
    ),
  );
}

export class JrRequestValidationError extends Error {
  constructor(public readonly missingFields: string[]) {
    super("Missing required JR request fields");
    this.name = "JrRequestValidationError";
  }
}

export function validateJrRequestInput(input: JrRequestInput) {
  const isBreakdown = isBreakdownRequest(input);
  const requiresCapexAttachment =
    input.accountingCostType.trim().toUpperCase() === "CAPEX" &&
    !hasAttachmentInput(input);
  const requiresCapexBudget =
    input.accountingCostType.trim().toUpperCase() === "CAPEX" &&
    !input.budgetNo.trim();
  const requiredFields: Array<[keyof JrRequestInput, string]> = [
    ["requesterId", "ผู้แจ้งงาน"],
    ["requesterName", "ชื่อผู้แจ้งงาน"],
    ["requesterDepartment", "แผนก/หน่วยงาน"],
    ["requesterCostCenter", "Cost Center"],
    ["requestDate", "วันที่ผู้ขอต้องการ"],
    ["accountingCostType", "ประเภทค่าใช้จ่ายทางบัญชี"],
    ["workType", "ประเภทงาน"],
    ...(isBreakdown ? [] : ([["approvers", "ผู้อนุมัติ"]] as Array<[keyof JrRequestInput, string]>)),
    ...(isBreakdown ? ([["ccRecipients", "งาน BD ต้องเพิ่มผู้บังคับบัญชาใน CC"]] as Array<[keyof JrRequestInput, string]>) : []),
    ...(isBreakdown ? [] : ([["ranking", "Ranking"]] as Array<[keyof JrRequestInput, string]>)),
    ["workDetail", "รายละเอียดงาน"],
    ["operationStatus", "Operation status"],
    ...(requiresCapexBudget
      ? ([["budgetNo", "CAPEX ต้องกรอกเลขที่งบประมาณ"]] as Array<[keyof JrRequestInput, string]>)
      : []),
    ...(requiresCapexAttachment
      ? ([["attachmentTempIds", "CAPEX ที่ระบุเลขที่งบประมาณต้องแนบไฟล์"]] as Array<[keyof JrRequestInput, string]>)
      : []),
  ];

  return requiredFields
    .filter(([field]) => !input[field]?.trim())
    .map(([, label]) => label)
    .concat(input.budgetNo.length > 12 ? ["เลขที่งบประมาณต้องไม่เกิน 12 ตัว"] : [])
    .concat(getCcRecipientsValidationErrors(input.ccRecipients));
}

function hasAttachmentInput(input: JrRequestInput) {
  if (input.attachmentTempIds.trim()) {
    return true;
  }

  try {
    const attachments = JSON.parse(input.attachmentMeta) as unknown;
    return Array.isArray(attachments) && attachments.length > 0;
  } catch {
    return false;
  }
}

export function getJrRequestInput(formData: FormData): JrRequestInput {
  return {
    requesterId: getString(formData, "requesterId"),
    requesterName: getString(formData, "requesterName"),
    requesterDepartment: getString(formData, "requesterDepartment"),
    requesterCostCenter: getString(formData, "requesterCostCenter"),
    machineCode: getString(formData, "machineCode"),
    machineName: getString(formData, "machineName"),
    problemCode: getString(formData, "problemCode"),
    problemDetail: getString(formData, "problemDetail"),
    ccRecipients: getString(formData, "ccRecipients"),
    requestDate: getString(formData, "requestDate"),
    accountingCostType: getString(formData, "accountingCostType"),
    budgetNo: getString(formData, "budgetNo"),
    costElement: getString(formData, "costElement"),
    costElementName: getString(formData, "costElementName"),
    workType: getString(formData, "workType"),
    targetUnit: getString(formData, "targetUnit"),
    targetPlant: getString(formData, "targetPlant"),
    approvers: getString(formData, "approvers"),
    ranking: getString(formData, "ranking"),
    workDetail: getString(formData, "workDetail"),
    operationStatus: getString(formData, "operationStatus"),
    attachmentTempIds: getString(formData, "attachmentTempIds"),
    attachmentMeta: getString(formData, "attachmentMeta"),
    attachmentExistingTouched: getString(formData, "attachmentExistingTouched"),
  };
}

function isBreakdownRequest(input: Pick<JrRequestInput, "targetUnit" | "workType">) {
  const targetUnit = input.targetUnit.trim().toUpperCase();
  return input.workType.includes("Breakdown") ||
    input.workType.includes("(JRB)") ||
    (["UT", "ENG"].includes(targetUnit) && input.workType === "งานเร่งด่วน");
}

export function parseCcRecipients(value?: string | null): JrCcRecipient[] {
  if (!value?.trim()) return [];

  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];

    const recipients = parsed
      .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
      .map((item) => ({
        id: typeof item.id === "string" ? item.id.trim() : "",
        username: typeof item.username === "string" ? item.username.trim() || null : null,
        name: typeof item.name === "string" ? item.name.trim() : "",
        department: typeof item.department === "string" ? item.department.trim() || null : null,
        costCenter: typeof item.costCenter === "string" ? item.costCenter.trim() || null : null,
        email: typeof item.email === "string" ? item.email.trim() || null : null,
      }))
      .filter((recipient) => recipient.id && recipient.name);

    const seen = new Set<string>();
    return recipients.filter((recipient) => {
      const key = (recipient.id || recipient.username || recipient.email || recipient.name).toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  } catch {
    return [];
  }
}

function getCcRecipientsValidationErrors(value?: string | null) {
  if (!value?.trim()) return [];
  if (value.length > MAX_CC_RECIPIENTS_JSON_LENGTH) {
    return ["ข้อมูล CC / ผู้เกี่ยวข้องมีขนาดใหญ่เกินไป"];
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return ["ข้อมูล CC / ผู้เกี่ยวข้องไม่ถูกต้อง"];
  }

  if (!Array.isArray(parsed)) return ["ข้อมูล CC / ผู้เกี่ยวข้องไม่ถูกต้อง"];
  if (parsed.length > MAX_CC_RECIPIENTS) {
    return [`เพิ่ม CC / ผู้เกี่ยวข้องได้สูงสุด ${MAX_CC_RECIPIENTS} คน`];
  }

  const hasInvalidRecipient = parsed.some((item) => {
    if (!item || typeof item !== "object") return true;
    const recipient = item as Record<string, unknown>;
    return (
      typeof recipient.id !== "string" ||
      !recipient.id.trim() ||
      recipient.id.length > 50 ||
      typeof recipient.name !== "string" ||
      !recipient.name.trim() ||
      recipient.name.length > 255
    );
  });

  return hasInvalidRecipient ? ["ข้อมูล CC / ผู้เกี่ยวข้องไม่ถูกต้อง"] : [];
}

export function formatWorkDetailForStorage(input: JrRequestInput) {
  const problem = [input.problemCode, input.problemDetail].filter(Boolean).join(" - ");

  if (!problem) {
    return input.workDetail;
  }

  return [`ปัญหา: ${problem}`, input.workDetail].filter(Boolean).join("\n");
}

function parseLegacyWorkDetail(value: string) {
  const lines = value.split(/\r?\n/);
  const firstLine = lines[0]?.trim() ?? "";
  const thaiPrefix = "ปัญหา:";
  const mojibakePrefix = "\u0e40\u0e18\u009b\u0e40\u0e18\u0e11\u0e40\u0e18\u008d\u0e40\u0e18\u0e0b\u0e40\u0e18\u0e12:";
  const isProblemLine =
    firstLine.startsWith(thaiPrefix) ||
    firstLine.startsWith(mojibakePrefix) ||
    firstLine.toLowerCase().startsWith("problem:");

  if (!isProblemLine) {
    return { problemCode: "", problemDetail: "", workDetail: value };
  }

  const problemText = firstLine
    .replace(thaiPrefix, "")
    .replace(mojibakePrefix, "")
    .replace(/^problem:/i, "")
    .trim();
  const [problemCode = "", ...detailParts] = problemText.split(/\s+-\s+/);

  return {
    problemCode: problemCode.trim(),
    problemDetail: detailParts.join(" - ").trim(),
    workDetail: lines.slice(1).join("\n").trim(),
  };
}

function parseApprovers(approversText: string) {
  return approversText
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value, index) => {
      const [empNo, ...nameParts] = value.split(/\s+/);
      const name = nameParts.join(" ").trim();

      return {
        seq: index + 1,
        empNo: empNo || value,
        name: name || value,
      };
    });
}

function parseTempAttachmentIds(value: string) {
  return value
    .split(",")
    .map((tempId) => tempId.trim())
    .filter(Boolean);
}

function parseExistingAttachmentIds(value: string, existingTouched: boolean) {
  if (!existingTouched) return null;
  if (!value.trim()) return null;

  try {
    const parsed: unknown = JSON.parse(value);

    if (!Array.isArray(parsed)) {
      throw new Error("INVALID_ATTACHMENT_META");
    }

    const ids = parsed
      .map((attachment) => {
        if (!attachment || typeof attachment !== "object") return null;

        const id = (attachment as { id?: unknown }).id;
        const stringId = typeof id === "number"
          ? String(id)
          : typeof id === "string"
          ? id.trim()
          : "";

        return /^\d+$/.test(stringId) && stringId !== "0" ? stringId : null;
      })
      .filter((id): id is string => id !== null);

    return Array.from(new Set(ids));
  } catch {
    throw new JrRequestValidationError(["ไฟล์แนบไม่ถูกต้อง"]);
  }
}

async function removeDeletedExistingAttachments(
  tx: Prisma.TransactionClient,
  jrId: string,
  retainedAttachmentIds: readonly string[] | null,
) {
  if (retainedAttachmentIds === null) {
    console.warn("[jr-attachment] skip delete because attachmentMeta was not submitted", {
      jrId,
    });
    return;
  }

  if (retainedAttachmentIds.length > 0) {
    const removedRows = await tx.$queryRaw<RemovedAttachmentRow[]>`
      SELECT jr_attach_id
      FROM dbo.jr_attach
      WHERE CONVERT(varchar(30), jr_attach_req_id) = ${jrId}
        AND CONVERT(varchar(30), jr_attach_id) NOT IN (${Prisma.join(retainedAttachmentIds)})
    `;

    if (removedRows.length === 0) {
      return;
    }

    await tx.$executeRaw`
      DELETE FROM dbo.jr_attach
      WHERE CONVERT(varchar(30), jr_attach_req_id) = ${jrId}
        AND CONVERT(varchar(30), jr_attach_id) NOT IN (${Prisma.join(retainedAttachmentIds)})
    `;

    return;
  }

  await tx.$executeRaw`
    DELETE FROM dbo.jr_attach
    WHERE CONVERT(varchar(30), jr_attach_req_id) = ${jrId}
  `;
}

async function validateRequestAttachments(
  tempIds: string[],
  userId: string,
  additionalAllowedTempIds: readonly string[] = [],
) {
  try {
    await validateTempAttachmentSet(tempIds, userId, additionalAllowedTempIds);
  } catch (error) {
    const errorCode = error instanceof Error ? error.message : "";
    const knownAttachmentErrors = new Set([
      "ATTACHMENTS_TOO_LARGE",
      "ATTACHMENT_FORBIDDEN",
      "DUPLICATE_ATTACHMENTS",
      "FILE_TYPE_MISMATCH",
      "FILE_TYPE_NOT_ALLOWED",
      "INVALID_ATTACHMENT_META",
      "INVALID_ATTACHMENT_PATH",
      "INVALID_FILE_SIGNATURE",
      "INVALID_TEMP_ID",
      "TEMP_FILE_NOT_FOUND",
      "TOO_MANY_ATTACHMENTS",
    ]);

    if (knownAttachmentErrors.has(errorCode)) {
      throw new JrRequestValidationError(["ไฟล์แนบไม่ถูกต้องหรือไม่มีสิทธิ์ใช้งาน"]);
    }

    throw error;
  }
}

async function getDraftTempAttachmentIds(draftId: string) {
  const rows = await prisma.$queryRaw<Array<{ jr_req_draft_data: string | null }>>`
    SELECT TOP (1) jr_req_draft_data
    FROM dbo.jr_req
    WHERE CONVERT(varchar(30), jr_req_id) = ${draftId}
      AND jr_req_status = ${JR_STATUS.DRAFT}
  `;
  const rawDraftData = rows[0]?.jr_req_draft_data;

  if (!rawDraftData) {
    throw new JrRequestValidationError(["Draft not found or forbidden"]);
  }

  try {
    const draftData = JSON.parse(rawDraftData) as {
      attachmentTempIds?: unknown;
      attachmentMeta?: unknown;
    };

    if (typeof draftData.attachmentTempIds === "string") {
      return parseTempAttachmentIds(draftData.attachmentTempIds);
    }

    if (typeof draftData.attachmentMeta === "string") {
      const attachmentMeta = JSON.parse(draftData.attachmentMeta) as Array<{ tempId?: unknown }>;

      if (Array.isArray(attachmentMeta)) {
        return attachmentMeta
          .map((attachment) =>
            typeof attachment.tempId === "string" ? attachment.tempId.trim() : "",
          )
          .filter(Boolean);
      }
    }
  } catch {
    throw new JrRequestValidationError(["ข้อมูลไฟล์แนบใน Draft ไม่ถูกต้อง"]);
  }

  return [];
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

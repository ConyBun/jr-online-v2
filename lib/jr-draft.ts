import { randomUUID } from "crypto";
import { prisma } from "@/lib/db";
import {
  MAX_ATTACHMENT_COUNT,
  MAX_FILE_SIZE_BYTES,
  MAX_TOTAL_SIZE_BYTES,
  removeTempAttachment,
  validateTempAttachmentSet,
} from "@/lib/attachments";
import {
  ensureJrRequestColumns,
  getJrRequestInput,
  type JrRequestInput,
} from "@/lib/jr-request";
import { getDefaultStatusSeq, getDefaultStatusSeqSup, JR_STATUS } from "@/lib/jr-status";
import { isAdminUser } from "@/lib/roles";
import { getAuditUserId } from "@/lib/audit-user";
import type { SessionUser } from "@/lib/session";

export type JrDraftData = JrRequestInput & {
  jrNo?: string;
  attachmentNames: string;
  attachmentCount: string;
  attachmentMeta: string;
};

type JrReqDraftRow = {
  jr_req_id: string;
  jr_req_no: string | null;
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
  jr_req_status: string;
  jr_req_cr_by: string | null;
  jr_req_draft_data: string | null;
};

const MAX_DRAFT_JSON_LENGTH = 50_000;
const MAX_FIELD_LENGTHS: Partial<Record<keyof JrDraftData, number>> = {
  requesterId: 50,
  requesterName: 255,
  requesterDepartment: 255,
  requesterCostCenter: 100,
  machineCode: 100,
  machineName: 255,
  problemCode: 100,
  problemDetail: 255,
  ccRecipients: 20_000,
  requestDate: 10,
  accountingCostType: 20,
  budgetNo: 12,
  costElement: 50,
  costElementName: 255,
  workType: 120,
  targetUnit: 20,
  targetPlant: 20,
  approvers: 2_000,
  ranking: 20,
  workDetail: 4_000,
  operationStatus: 30,
  attachmentTempIds: 4_000,
  jrNo: 30,
  attachmentNames: 4_000,
  attachmentCount: 5,
  attachmentMeta: 30_000,
};

export async function saveJrDraft(formData: FormData, user: SessionUser) {
  const draftId = getString(formData, "draftId") || randomUUID();
  const data = getJrDraftData(formData);
  validateJrDraftData(data);
  await validateDraftAttachments(getDraftTempAttachmentIds(data), user.id);
  await ensureJrRequestColumns();

  const existing = await getJrDraft(draftId, user);
  const isAdmin = await isAdminUser(user);
  const draftStatusSeq = getDefaultStatusSeq(JR_STATUS.DRAFT);
  const draftStatusSeqSup = getDefaultStatusSeqSup(JR_STATUS.DRAFT);
  const auditUserId = await getAuditUserId(user);

  if (existing) {
    const isAdminEditingOtherDraft = isAdmin && existing.employeeNo !== user.id;

    if (isAdminEditingOtherDraft) {
      await ensureJrDraftAuditTable();
    }

    await prisma.$transaction(async (tx) => {
      const result = await tx.$executeRaw`
        UPDATE dbo.jr_req
        SET jr_req_need_dt = ${data.requestDate || null},
            jr_req_emp_no = ${data.requesterId || user.id},
            jr_req_emp_name = ${data.requesterName || user.name},
            jr_req_dept = ${data.requesterDepartment || null},
            jr_req_cc = ${data.requesterCostCenter || null},
            jr_req_com_code = ${user.companyCode},
            jr_req_mc_code = ${data.machineCode || null},
            jr_req_pbm_code = ${data.problemCode || null},
            jr_req_pbm_detail = ${data.problemDetail || null},
            jr_req_people_cc = ${data.ccRecipients || null},
            jr_req_cost_type = ${data.accountingCostType || null},
            jr_req_work_type = ${data.workType || null},
            jr_req_target_unit = ${data.targetUnit || null},
            jr_req_target_plant = ${data.targetPlant || null},
            jr_req_rank = ${data.ranking || null},
            jr_req_budget_no = ${data.budgetNo || null},
            jr_req_ac_code = ${data.costElement || null},
            jr_req_ac_name = ${data.costElementName || null},
            jr_req_detail = ${data.workDetail || null},
            jr_req_op_status = ${data.operationStatus || null},
            jr_req_status = ${JR_STATUS.DRAFT},
            jr_req_status_seq = ${draftStatusSeq},
            jr_req_status_seq_sup = ${draftStatusSeqSup},
            jr_req_draft_data = ${JSON.stringify(data)},
            jr_req_upd_by = ${auditUserId},
            jr_req_upd_dt = SYSDATETIME()
        WHERE CONVERT(varchar(30), jr_req_id) = ${draftId}
          AND jr_req_status = ${JR_STATUS.DRAFT}
          AND (
            jr_req_emp_no = ${user.id}
            OR jr_req_cr_by = ${user.id}
            OR jr_req_cr_by = ${user.username}
            OR ${isAdmin ? 1 : 0} = 1
          )
      `;

      if (result === 0) {
        throw new JrDraftValidationError(["DRAFT_NOT_FOUND_OR_FORBIDDEN"]);
      }

      if (isAdminEditingOtherDraft) {
        await tx.$executeRaw`
          INSERT INTO dbo.jr_draft_log (
            jr_draft_log_draft_id,
            jr_draft_log_action,
            jr_draft_log_by,
            jr_draft_log_owner,
            jr_draft_log_dt,
            jr_draft_log_remark
          )
          VALUES (
            ${draftId},
            ${"SAVE_DRAFT_BY_ADMIN"},
            ${user.id},
            ${existing.employeeNo},
            SYSDATETIME(),
            ${`Admin saved draft owned by ${existing.employeeNo}`}
          )
        `;
      }
    });
  } else {
    const rows = await prisma.$queryRaw<Array<{ jr_req_id: bigint }>>`
      DECLARE @inserted TABLE (jr_req_id bigint);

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
      OUTPUT inserted.jr_req_id INTO @inserted
      VALUES (
        ${null},
        0,
        SYSDATETIME(),
        ${data.requestDate || null},
        ${data.requesterId || user.id},
        ${data.requesterName || user.name},
        ${data.requesterDepartment || null},
        ${data.requesterCostCenter || null},
        ${user.companyCode},
        ${data.machineCode || null},
        ${data.problemCode || null},
        ${data.problemDetail || null},
        ${data.ccRecipients || null},
        ${data.accountingCostType || null},
        ${data.workType || null},
        ${data.targetUnit || null},
        ${data.targetPlant || null},
        ${data.ranking || null},
        ${data.budgetNo || null},
        ${data.costElement || null},
        ${data.costElementName || null},
        ${data.workDetail || null},
        ${data.operationStatus || null},
        ${JR_STATUS.DRAFT},
        ${draftStatusSeq},
        ${draftStatusSeqSup},
        ${JSON.stringify(data)},
        ${auditUserId},
        SYSDATETIME(),
        ${auditUserId},
        SYSDATETIME()
      );

      SELECT jr_req_id FROM @inserted;
    `;

    return { draftId: rows[0]?.jr_req_id.toString() ?? draftId, data };
  }

  return { draftId, data };
}

export class JrDraftValidationError extends Error {
  constructor(public readonly fields: string[]) {
    super("Invalid JR draft data");
    this.name = "JrDraftValidationError";
  }
}

export async function getJrDraft(draftId: string, user: SessionUser) {
  const isAdmin = await isAdminUser(user);
  await ensureJrRequestColumns();

  const jrReqRows = await prisma.$queryRaw<JrReqDraftRow[]>`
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
      jr_req_status,
      jr_req_cr_by,
      jr_req_draft_data
    FROM dbo.jr_req
    WHERE CONVERT(varchar(30), jr_req_id) = ${draftId}
      AND jr_req_status = ${JR_STATUS.DRAFT}
      AND ISNULL(jr_req_is_active, 1) = 1
      AND (
        jr_req_emp_no = ${user.id}
        OR jr_req_cr_by = ${user.id}
        OR jr_req_cr_by = ${user.username}
        OR ${isAdmin ? 1 : 0} = 1
      )
  `;
  const jrReqDraft = jrReqRows[0];

  if (jrReqDraft) {
    const draftJsonData = jrReqDraft.jr_req_draft_data
      ? parseDraftData(jrReqDraft.jr_req_draft_data)
      : emptyJrDraftData();
    const data = mergeDraftJsonWithJrReqData(draftJsonData, parseJrReqDraftData(jrReqDraft));

    return {
      id: jrReqDraft.jr_req_id,
      status: "ACTIVE",
      employeeNo: jrReqDraft.jr_req_emp_no || jrReqDraft.jr_req_cr_by || "",
      data,
    };
  }

  return null;
}

export async function markJrDraftConverted(draftId: string, user: SessionUser) {
  const isAdmin = await isAdminUser(user);
  const auditUserId = await getAuditUserId(user);

  await prisma.$executeRaw`
    UPDATE dbo.jr_req
    SET jr_req_draft_data = NULL,
        jr_req_upd_by = ${auditUserId},
        jr_req_upd_dt = SYSDATETIME()
    WHERE CONVERT(varchar(30), jr_req_id) = ${draftId}
      AND (
        jr_req_emp_no = ${user.id}
        OR jr_req_cr_by = ${user.id}
        OR jr_req_cr_by = ${user.username}
        OR ${isAdmin ? 1 : 0} = 1
      )
  `;
}

export async function deleteJrDraft(draftId: string, user: SessionUser) {
  const draft = await getJrDraft(draftId, user);
  const isAdmin = await isAdminUser(user);

  if (!draft || draft.status !== "ACTIVE") {
    return false;
  }

  const tempIds = getDraftTempAttachmentIds(draft.data);

  const result = await prisma.$executeRaw`
    DELETE FROM dbo.jr_req
    WHERE CONVERT(varchar(30), jr_req_id) = ${draftId}
      AND jr_req_status = ${JR_STATUS.DRAFT}
      AND (
        jr_req_emp_no = ${user.id}
        OR jr_req_cr_by = ${user.id}
        OR jr_req_cr_by = ${user.username}
        OR ${isAdmin ? 1 : 0} = 1
      )
  `;

  await Promise.all(tempIds.map((tempId) => removeTempAttachment(tempId)));

  return result > 0;
}

export function getJrDraftData(formData: FormData): JrDraftData {
  return {
    ...getJrRequestInput(formData),
    jrNo: getString(formData, "jrNo"),
    attachmentNames: getString(formData, "attachmentNames"),
    attachmentCount: getString(formData, "attachmentCount"),
    attachmentMeta: getString(formData, "attachmentMeta"),
    attachmentExistingTouched: getString(formData, "attachmentExistingTouched"),
  };
}

function validateJrDraftData(data: JrDraftData) {
  const errors: string[] = [];

  for (const [field, maxLength] of Object.entries(MAX_FIELD_LENGTHS) as Array<
    [keyof JrDraftData, number]
  >) {
    const value = data[field] ?? "";

    if (value.length > maxLength) {
      errors.push(`${String(field)}_TOO_LONG`);
    }
  }

  if (JSON.stringify(data).length > MAX_DRAFT_JSON_LENGTH) {
    errors.push("DRAFT_TOO_LARGE");
  }

  const tempIds = getDraftTempAttachmentIds(data);

  if (tempIds.length > MAX_ATTACHMENT_COUNT) {
    errors.push("TOO_MANY_ATTACHMENTS");
  }

  const invalidTempId = tempIds.find(
    (tempId) => tempId.length > 80 || !/^[a-zA-Z0-9._-]+$/.test(tempId),
  );

  if (invalidTempId) {
    errors.push("INVALID_ATTACHMENT_TEMP_ID");
  }

  validateAttachmentMeta(data.attachmentMeta, errors);

  if (errors.length > 0) {
    throw new JrDraftValidationError(errors);
  }
}

function validateAttachmentMeta(value: string, errors: string[]) {
  if (!value) return;

  let attachments: unknown;

  try {
    attachments = JSON.parse(value);
  } catch {
    errors.push("INVALID_ATTACHMENT_META");
    return;
  }

  if (!Array.isArray(attachments)) {
    errors.push("INVALID_ATTACHMENT_META");
    return;
  }

  if (attachments.length > MAX_ATTACHMENT_COUNT) {
    errors.push("TOO_MANY_ATTACHMENTS");
  }

  let totalSize = 0;

  for (const attachment of attachments) {
    if (!isAttachmentMetaRecord(attachment)) {
      errors.push("INVALID_ATTACHMENT_META");
      return;
    }

    totalSize += attachment.size;

    if (
      attachment.tempId.length > 80 ||
      !/^[a-zA-Z0-9._-]+$/.test(attachment.tempId) ||
      attachment.name.length > 180 ||
      attachment.type.length > 120 ||
      attachment.size < 0 ||
      attachment.size > MAX_FILE_SIZE_BYTES
    ) {
      errors.push("INVALID_ATTACHMENT_META");
      return;
    }
  }

  if (totalSize > MAX_TOTAL_SIZE_BYTES) {
    errors.push("ATTACHMENTS_TOO_LARGE");
  }
}

function isAttachmentMetaRecord(value: unknown): value is {
  tempId: string;
  name: string;
  type: string;
  size: number;
} {
  if (!value || typeof value !== "object") return false;

  const record = value as Record<string, unknown>;

  return (
    typeof record.tempId === "string" &&
    typeof record.name === "string" &&
    typeof record.type === "string" &&
    typeof record.size === "number" &&
    Number.isFinite(record.size)
  );
}

async function ensureJrDraftAuditTable() {
  await prisma.$executeRaw`
    IF OBJECT_ID(N'dbo.jr_draft_log', N'U') IS NULL
    BEGIN
      CREATE TABLE dbo.jr_draft_log (
        jr_draft_log_id bigint IDENTITY(1,1) NOT NULL PRIMARY KEY,
        jr_draft_log_draft_id nvarchar(80) NOT NULL,
        jr_draft_log_action nvarchar(50) NOT NULL,
        jr_draft_log_by nvarchar(50) NOT NULL,
        jr_draft_log_owner nvarchar(50) NULL,
        jr_draft_log_dt datetime2 NOT NULL,
        jr_draft_log_remark nvarchar(1000) NULL
      );

      CREATE INDEX IX_jr_draft_log_draft_dt
        ON dbo.jr_draft_log (jr_draft_log_draft_id, jr_draft_log_dt);
    END
  `;
}

export function emptyJrDraftData(): JrDraftData {
  return {
    requesterId: "",
    requesterName: "",
    requesterDepartment: "",
    requesterCostCenter: "",
    machineCode: "",
    machineName: "",
    problemCode: "",
    problemDetail: "",
    ccRecipients: "",
    requestDate: "",
    accountingCostType: "",
    budgetNo: "",
    costElement: "",
    costElementName: "",
    workType: "",
    targetUnit: "",
    targetPlant: "",
    approvers: "",
    ranking: "",
    workDetail: "",
    operationStatus: "",
    attachmentTempIds: "",
    attachmentNames: "",
    attachmentCount: "",
    attachmentMeta: "",
    attachmentExistingTouched: "0",
  };
}

function getDraftTempAttachmentIds(data: JrDraftData) {
  const fromInput = data.attachmentTempIds
    .split(",")
    .map((tempId) => tempId.trim())
    .filter(Boolean);

  if (fromInput.length > 0) {
    return fromInput;
  }

  try {
    const attachments = JSON.parse(data.attachmentMeta) as Array<{ tempId?: string }>;

    return attachments
      .map((attachment) => attachment.tempId?.trim() ?? "")
      .filter(Boolean);
  } catch {
    return [];
  }
}

async function validateDraftAttachments(tempIds: string[], userId: string) {
  try {
    await validateTempAttachmentSet(tempIds, userId);
  } catch {
    throw new JrDraftValidationError(["INVALID_ATTACHMENTS"]);
  }
}

function parseDraftData(value: string) {
  try {
    return {
      ...emptyJrDraftData(),
      ...(JSON.parse(value) as Partial<JrDraftData>),
    };
  } catch {
    return emptyJrDraftData();
  }
}

function parseJrReqDraftData(row: JrReqDraftRow): JrDraftData {
  const parsedWorkDetail = parseStoredWorkDetail(row.jr_req_detail || "");

  return {
    ...emptyJrDraftData(),
    jrNo: row.jr_req_no || "",
    requesterId: row.jr_req_emp_no || "",
    requesterName: row.jr_req_emp_name || "",
    requesterDepartment: row.jr_req_dept || "",
    requesterCostCenter: row.jr_req_cc || "",
    machineCode: row.jr_req_mc_code || "",
    machineName: "",
    requestDate: row.jr_req_need_dt || "",
    accountingCostType: row.jr_req_cost_type || "",
    budgetNo: row.jr_req_budget_no || "",
    costElement: row.jr_req_ac_code || "",
    costElementName: row.jr_req_ac_name || "",
    workType: row.jr_req_work_type || "",
    targetUnit: row.jr_req_target_unit || "",
    targetPlant: row.jr_req_target_plant || "",
    ranking: row.jr_req_rank || "",
    problemCode: row.jr_req_pbm_code || parsedWorkDetail.problemCode,
    problemDetail: row.jr_req_pbm_detail || parsedWorkDetail.problemDetail,
    ccRecipients: row.jr_req_people_cc || "",
    workDetail: parsedWorkDetail.workDetail,
    operationStatus: row.jr_req_op_status || "",
  };
}

function mergeDraftJsonWithJrReqData(jsonData: JrDraftData, dbData: JrDraftData): JrDraftData {
  return {
    ...jsonData,
    ...dbData,
    approvers: jsonData.approvers,
    machineName: jsonData.machineName,
    ccRecipients: dbData.ccRecipients || jsonData.ccRecipients,
    targetUnit: dbData.targetUnit || jsonData.targetUnit,
    targetPlant: dbData.targetPlant || jsonData.targetPlant,
    attachmentTempIds: jsonData.attachmentTempIds,
    attachmentNames: jsonData.attachmentNames,
    attachmentCount: jsonData.attachmentCount,
    attachmentMeta: jsonData.attachmentMeta,
  };
}

function parseStoredWorkDetail(value: string) {
  const lines = value.split(/\r?\n/);
  const firstLine = lines[0]?.trim() ?? "";
  const problemPrefix = "ปัญหา:";
  const isProblemLine =
    firstLine.startsWith(problemPrefix) ||
    firstLine.toLowerCase().startsWith("problem:");

  if (!isProblemLine) {
    return { problemCode: "", problemDetail: "", workDetail: value };
  }

  const problemText = firstLine.replace(problemPrefix, "").replace(/^problem:/i, "").trim();
  const [problemCode = "", ...detailParts] = problemText.split(/\s+-\s+/);

  return {
    problemCode: problemCode.trim(),
    problemDetail: detailParts.join(" - ").trim(),
    workDetail: lines.slice(1).join("\n").trim(),
  };
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

import { randomUUID } from "crypto";
import { prisma } from "@/lib/db";
import {
  MAX_FILE_SIZE_BYTES,
  MAX_TOTAL_SIZE_BYTES,
  removeTempAttachment,
} from "@/lib/attachments";
import { getJrRequestInput, type JrRequestInput } from "@/lib/jr-request";
import type { SessionUser } from "@/lib/session";

export type JrDraftData = JrRequestInput & {
  jrNo?: string;
  attachmentNames: string;
  attachmentCount: string;
  attachmentMeta: string;
};

type DraftRow = {
  jr_draft_id: string;
  jr_draft_data: string;
  jr_draft_status: string;
  jr_draft_emp_no: string;
};

const MAX_DRAFT_JSON_LENGTH = 50_000;
const MAX_ATTACHMENT_COUNT = 50;
const MAX_FIELD_LENGTHS: Partial<Record<keyof JrDraftData, number>> = {
  requesterId: 50,
  requesterName: 255,
  requesterDepartment: 255,
  requesterCostCenter: 100,
  machineCode: 100,
  requestDate: 10,
  accountingCostType: 20,
  budgetNo: 50,
  costElement: 50,
  costElementName: 255,
  workType: 120,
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
  const existing = await getJrDraft(draftId, user);

  if (existing) {
    const isAdminEditingOtherDraft = user.id === "LOCAL-ADMIN" && existing.employeeNo !== user.id;

    if (isAdminEditingOtherDraft) {
      await ensureJrDraftAuditTable();
    }

    await prisma.$transaction(async (tx) => {
      const result = await tx.$executeRaw`
        UPDATE dbo.jr_draft
        SET jr_draft_data = ${JSON.stringify(data)},
            jr_draft_status = ${"ACTIVE"},
            jr_draft_upd_by = ${user.id},
            jr_draft_upd_dt = SYSDATETIME()
        WHERE jr_draft_id = ${draftId}
          AND (
            jr_draft_emp_no = ${user.id}
            OR ${user.id} = 'LOCAL-ADMIN'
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
            ${`LOCAL-ADMIN saved draft owned by ${existing.employeeNo}`}
          )
        `;
      }
    });
  } else {
    await prisma.$executeRaw`
      INSERT INTO dbo.jr_draft (
        jr_draft_id,
        jr_draft_emp_no,
        jr_draft_data,
        jr_draft_status,
        jr_draft_cr_by,
        jr_draft_cr_dt,
        jr_draft_upd_by,
        jr_draft_upd_dt
      )
      VALUES (
        ${draftId},
        ${user.id},
        ${JSON.stringify(data)},
        ${"ACTIVE"},
        ${user.id},
        SYSDATETIME(),
        ${user.id},
        SYSDATETIME()
      )
    `;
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
  const rows = await prisma.$queryRaw<DraftRow[]>`
    SELECT TOP (1)
      jr_draft_id,
      jr_draft_data,
      jr_draft_status,
      jr_draft_emp_no
    FROM dbo.jr_draft
    WHERE jr_draft_id = ${draftId}
      AND (
        jr_draft_emp_no = ${user.id}
        OR ${user.id} = 'LOCAL-ADMIN'
      )
  `;
  const draft = rows[0];

  if (!draft) return null;

  return {
    id: draft.jr_draft_id,
    status: draft.jr_draft_status,
    employeeNo: draft.jr_draft_emp_no,
    data: parseDraftData(draft.jr_draft_data),
  };
}

export async function markJrDraftConverted(draftId: string, user: SessionUser, jrNo: string) {
  await prisma.$executeRaw`
    UPDATE dbo.jr_draft
    SET jr_draft_status = ${"CONVERTED"},
        jr_draft_jr_no = ${jrNo},
        jr_draft_upd_by = ${user.id},
        jr_draft_upd_dt = SYSDATETIME()
    WHERE jr_draft_id = ${draftId}
      AND (
        jr_draft_emp_no = ${user.id}
        OR ${user.id} = 'LOCAL-ADMIN'
      )
  `;
}

export async function deleteJrDraft(draftId: string, user: SessionUser) {
  const draft = await getJrDraft(draftId, user);

  if (!draft || draft.status !== "ACTIVE") {
    return false;
  }

  const tempIds = getDraftTempAttachmentIds(draft.data);

  await prisma.$executeRaw`
    DELETE FROM dbo.jr_draft
    WHERE jr_draft_id = ${draftId}
      AND jr_draft_status = ${"ACTIVE"}
      AND (
        jr_draft_emp_no = ${user.id}
        OR ${user.id} = 'LOCAL-ADMIN'
      )
  `;

  await Promise.all(tempIds.map((tempId) => removeTempAttachment(tempId)));

  return true;
}

export function getJrDraftData(formData: FormData): JrDraftData {
  return {
    ...getJrRequestInput(formData),
    jrNo: getString(formData, "jrNo"),
    attachmentNames: getString(formData, "attachmentNames"),
    attachmentCount: getString(formData, "attachmentCount"),
    attachmentMeta: getString(formData, "attachmentMeta"),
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
    requestDate: "",
    accountingCostType: "",
    budgetNo: "",
    costElement: "",
    costElementName: "",
    workType: "",
    approvers: "",
    ranking: "",
    workDetail: "",
    operationStatus: "",
    attachmentTempIds: "",
    attachmentNames: "",
    attachmentCount: "",
    attachmentMeta: "",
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

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

import { createHash, randomBytes } from "crypto";
import { prisma } from "@/lib/db";
import type { ApprovalAction } from "@/lib/jr-approval";

type TokenRow = {
  jr_tok_id: string;
  jr_tok_req_id: string;
  jr_tok_appr_id: string;
  jr_tok_emp_no: string;
  jr_tok_action: ApprovalAction;
  jr_tok_exp_dt: Date | null;
  jr_req_no: string;
  jr_req_status: string | null;
  jr_appr_status: string | null;
  jr_appr_seq: number;
  jr_appr_emp_no: string | null;
  jr_appr_name: string | null;
};

const APPROVAL_ACTIONS: ApprovalAction[] = ["APPROVED", "REVISE", "REJECTED"];

export async function createApprovalTokens(input: {
  jrReqId: string;
  jrApprId: string;
  empNo: string;
  createdBy: string;
}) {
  await ensureApprovalTokenTable();

  const result: Record<ApprovalAction, string> = {
    APPROVED: "",
    REVISE: "",
    REJECTED: "",
  };

  await prisma.$executeRaw`
    UPDATE dbo.jr_appr_token
    SET jr_tok_status = ${"REVOKED"}
    WHERE jr_tok_appr_id = ${input.jrApprId}
      AND jr_tok_status = ${"ACTIVE"}
      AND jr_tok_used_dt IS NULL
  `;

  for (const action of APPROVAL_ACTIONS) {
    const token = randomBytes(32).toString("base64url");
    const hash = hashToken(token);
    const expiresAt = getTokenExpirationDate();

    await prisma.$executeRaw`
      INSERT INTO dbo.jr_appr_token (
        jr_tok_req_id,
        jr_tok_appr_id,
        jr_tok_emp_no,
        jr_tok_action,
        jr_tok_hash,
        jr_tok_exp_dt,
        jr_tok_status,
        jr_tok_cr_by,
        jr_tok_cr_dt
      )
      VALUES (
        ${input.jrReqId},
        ${input.jrApprId},
        ${input.empNo},
        ${action},
        ${hash},
        ${expiresAt},
        ${"ACTIVE"},
        ${input.createdBy},
        SYSDATETIME()
      )
    `;

    result[action] = token;
  }

  return result;
}

export async function getApprovalToken(token: string) {
  await ensureApprovalTokenTable();

  const rows = await prisma.$queryRaw<TokenRow[]>`
    SELECT TOP (1)
      CONVERT(varchar(30), t.jr_tok_id) AS jr_tok_id,
      CONVERT(varchar(30), t.jr_tok_req_id) AS jr_tok_req_id,
      CONVERT(varchar(30), t.jr_tok_appr_id) AS jr_tok_appr_id,
      t.jr_tok_emp_no,
      t.jr_tok_action,
      t.jr_tok_exp_dt,
      r.jr_req_no,
      r.jr_req_status,
      ap.jr_appr_status,
      ap.jr_appr_seq,
      ap.jr_appr_emp_no,
      ap.jr_appr_name
    FROM dbo.jr_appr_token t
    JOIN dbo.jr_req r
      ON r.jr_req_id = t.jr_tok_req_id
    JOIN dbo.jr_appr ap
      ON ap.jr_appr_id = t.jr_tok_appr_id
    WHERE t.jr_tok_hash = ${hashToken(token)}
      AND t.jr_tok_status = ${"ACTIVE"}
      AND t.jr_tok_used_dt IS NULL
      AND (t.jr_tok_exp_dt IS NULL OR t.jr_tok_exp_dt > SYSDATETIME())
  `;
  const tokenRow = rows[0] ?? null;

  if (!tokenRow) return null;
  if (tokenRow.jr_req_status !== "WAIT_APPROVE") return null;
  if (tokenRow.jr_appr_status !== "WAIT") return null;
  if (tokenRow.jr_tok_emp_no !== tokenRow.jr_appr_emp_no) return null;

  const isCurrent = await isCurrentApprover(tokenRow.jr_tok_req_id, tokenRow.jr_tok_appr_id);

  if (!isCurrent) return null;

  return tokenRow;
}

export async function markApprovalTokenUsed(token: string, usedBy: string) {
  await ensureApprovalTokenTable();

  await prisma.$executeRaw`
    UPDATE dbo.jr_appr_token
    SET jr_tok_status = ${"USED"},
        jr_tok_used_dt = SYSDATETIME(),
        jr_tok_used_by = ${usedBy}
    WHERE jr_tok_hash = ${hashToken(token)}
      AND jr_tok_status = ${"ACTIVE"}
      AND jr_tok_used_dt IS NULL
  `;
}

export async function revokeApprovalTokensForRequest(jrReqId: string, revokedBy: string) {
  await ensureApprovalTokenTable();

  await prisma.$executeRaw`
    UPDATE dbo.jr_appr_token
    SET jr_tok_status = ${"REVOKED"},
        jr_tok_used_dt = SYSDATETIME(),
        jr_tok_used_by = ${revokedBy}
    WHERE jr_tok_req_id = ${jrReqId}
      AND jr_tok_status = ${"ACTIVE"}
      AND jr_tok_used_dt IS NULL
  `;
}

async function ensureApprovalTokenTable() {
  await prisma.$executeRaw`
    IF OBJECT_ID('dbo.jr_appr_token', 'U') IS NULL
    BEGIN
      CREATE TABLE dbo.jr_appr_token (
        jr_tok_id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        jr_tok_req_id BIGINT NOT NULL,
        jr_tok_appr_id BIGINT NOT NULL,
        jr_tok_emp_no NVARCHAR(50) NOT NULL,
        jr_tok_action NVARCHAR(20) NOT NULL,
        jr_tok_hash NVARCHAR(128) NOT NULL,
        jr_tok_exp_dt DATETIME2 NULL,
        jr_tok_used_dt DATETIME2 NULL,
        jr_tok_used_by NVARCHAR(50) NULL,
        jr_tok_status NVARCHAR(20) NOT NULL,
        jr_tok_cr_by NVARCHAR(50) NOT NULL,
        jr_tok_cr_dt DATETIME2 NOT NULL,
        CONSTRAINT uq_jr_appr_token_hash UNIQUE (jr_tok_hash)
      )
    END
  `;
}

async function isCurrentApprover(jrReqId: string, jrApprId: string) {
  const rows = await prisma.$queryRaw<Array<{ jr_appr_id: string }>>`
    SELECT TOP (1)
      CONVERT(varchar(30), ap.jr_appr_id) AS jr_appr_id
    FROM dbo.jr_appr ap
    JOIN dbo.jr_req r
      ON r.jr_req_id = ap.jr_appr_req_id
    WHERE ap.jr_appr_req_id = ${jrReqId}
      AND ap.jr_appr_status = ${"WAIT"}
      AND r.jr_req_status = ${"WAIT_APPROVE"}
    ORDER BY ap.jr_appr_seq ASC
  `;

  return rows[0]?.jr_appr_id === jrApprId;
}

function getTokenExpirationDate() {
  const days = Number(process.env.EMAIL_APPROVAL_TOKEN_DAYS || "");

  if (!Number.isFinite(days) || days <= 0) {
    return null;
  }

  const date = new Date();
  date.setDate(date.getDate() + days);

  return date;
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

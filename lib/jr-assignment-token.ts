import { createHash, randomBytes } from "crypto";
import { prisma } from "@/lib/db";

export type AssignmentTokenAction = "ACCEPT" | "REJECT";

type AssignmentTokenRow = {
  jr_atok_id: string;
  jr_atok_asg_id: string;
  jr_atok_req_id: string;
  jr_atok_req_no: string | null;
  jr_atok_emp_no: string;
  jr_atok_action: AssignmentTokenAction;
  jr_atok_exp_dt: Date | null;
  jr_asg_status: string | null;
  jr_asg_unit: string | null;
  jr_asg_emp_no: string | null;
  jr_asg_emp_name: string | null;
  jr_asg_email: string | null;
  jr_asg_emp_user_id: string | null;
  jr_req_status: string | null;
};

export async function createAssignmentToken(input: {
  assignmentId: string;
  jrReqId: string;
  jrReqNo: string;
  empNo: string;
  createdBy: string;
}) {
  await ensureAssignmentTokenTable();

  const token = randomBytes(32).toString("base64url");
  const hash = hashToken(token);
  const expiresAt = getTokenExpirationDate();

  await prisma.$executeRaw`
    ;WITH duplicate_tokens AS (
      SELECT
        jr_atok_id,
        jr_atok_status,
        jr_atok_used_dt,
        jr_atok_used_by,
        ROW_NUMBER() OVER (ORDER BY jr_atok_id DESC) AS rn
      FROM dbo.jr_assign_token
      WHERE jr_atok_asg_id = ${input.assignmentId}
        AND jr_atok_status = ${"ACTIVE"}
        AND jr_atok_used_dt IS NULL
    )
    UPDATE duplicate_tokens
    SET jr_atok_status = ${"REVOKED"},
        jr_atok_used_dt = SYSDATETIME(),
        jr_atok_used_by = ${input.createdBy}
    WHERE rn > 1;

    ;WITH token_to_update AS (
      SELECT TOP (1) *
      FROM dbo.jr_assign_token
      WHERE jr_atok_asg_id = ${input.assignmentId}
        AND jr_atok_status = ${"ACTIVE"}
        AND jr_atok_used_dt IS NULL
      ORDER BY jr_atok_id DESC
    )
    UPDATE token_to_update
    SET jr_atok_req_id = ${input.jrReqId},
        jr_atok_req_no = ${input.jrReqNo},
        jr_atok_emp_no = ${input.empNo},
        jr_atok_action = ${"ACCEPT"},
        jr_atok_hash = ${hash},
        jr_atok_exp_dt = ${expiresAt},
        jr_atok_status = ${"ACTIVE"},
        jr_atok_used_dt = NULL,
        jr_atok_used_by = NULL,
        jr_atok_cr_by = ${input.createdBy},
        jr_atok_cr_dt = SYSDATETIME();

    IF @@ROWCOUNT = 0
    BEGIN
      INSERT INTO dbo.jr_assign_token (
        jr_atok_asg_id,
        jr_atok_req_id,
        jr_atok_req_no,
        jr_atok_emp_no,
        jr_atok_action,
        jr_atok_hash,
        jr_atok_exp_dt,
        jr_atok_status,
        jr_atok_cr_by,
        jr_atok_cr_dt
      )
      VALUES (
        ${input.assignmentId},
        ${input.jrReqId},
        ${input.jrReqNo},
        ${input.empNo},
        ${"ACCEPT"},
        ${hash},
        ${expiresAt},
        ${"ACTIVE"},
        ${input.createdBy},
        SYSDATETIME()
      )
    END
  `;

  return token;
}

export async function getAssignmentToken(token: string) {
  await ensureAssignmentTokenTable();

  const rows = await prisma.$queryRaw<AssignmentTokenRow[]>`
    SELECT TOP (1)
      CONVERT(varchar(30), t.jr_atok_id) AS jr_atok_id,
      CONVERT(varchar(30), t.jr_atok_asg_id) AS jr_atok_asg_id,
      CONVERT(varchar(30), t.jr_atok_req_id) AS jr_atok_req_id,
      t.jr_atok_req_no,
      t.jr_atok_emp_no,
      t.jr_atok_action,
      t.jr_atok_exp_dt,
      a.jr_asg_status,
      a.jr_asg_unit,
      a.jr_asg_emp_no,
      a.jr_asg_emp_name,
      a.jr_asg_email,
      technician.emp_user_id AS jr_asg_emp_user_id,
      r.jr_req_status
    FROM dbo.jr_assign_token t
    JOIN dbo.jr_assign a
      ON a.jr_asg_id = t.jr_atok_asg_id
    JOIN dbo.jr_req r
      ON r.jr_req_id = t.jr_atok_req_id
    OUTER APPLY (
      SELECT TOP (1) emp_user_id
      FROM dbo.emp_mstr emp
      WHERE emp.emp_person_num = a.jr_asg_emp_no
         OR emp.emp_scg_emp_id = a.jr_asg_emp_no
         OR emp.emp_user_id = a.jr_asg_emp_no
      ORDER BY
        CASE
          WHEN emp.emp_user_id = a.jr_asg_emp_no THEN 0
          WHEN emp.emp_scg_emp_id = a.jr_asg_emp_no THEN 1
          ELSE 2
        END ASC
    ) technician
    WHERE t.jr_atok_hash = ${hashToken(token)}
      AND t.jr_atok_status = ${"ACTIVE"}
      AND t.jr_atok_used_dt IS NULL
      AND (t.jr_atok_exp_dt IS NULL OR t.jr_atok_exp_dt > SYSDATETIME())
      AND ISNULL(r.jr_req_is_active, 1) = 1
  `;
  const tokenRow = rows[0] ?? null;

  if (!tokenRow) return null;
  if (tokenRow.jr_asg_status !== "ASSIGNED") return null;
  if (tokenRow.jr_req_status !== "WAIT_ACCEPT") return null;
  if (tokenRow.jr_atok_emp_no !== tokenRow.jr_asg_emp_no) return null;

  return tokenRow;
}

export async function markAssignmentTokenUsed(token: string, usedBy: string) {
  await ensureAssignmentTokenTable();

  await prisma.$executeRaw`
    UPDATE dbo.jr_assign_token
    SET jr_atok_status = ${"USED"},
        jr_atok_used_dt = SYSDATETIME(),
        jr_atok_used_by = ${usedBy}
    WHERE jr_atok_hash = ${hashToken(token)}
      AND jr_atok_status = ${"ACTIVE"}
      AND jr_atok_used_dt IS NULL
  `;
}

async function ensureAssignmentTokenTable() {
  await prisma.$executeRaw`
    IF OBJECT_ID('dbo.jr_assign_token', 'U') IS NULL
    BEGIN
      CREATE TABLE dbo.jr_assign_token (
        jr_atok_id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        jr_atok_asg_id BIGINT NOT NULL,
        jr_atok_req_id BIGINT NOT NULL,
        jr_atok_req_no NVARCHAR(50) NULL,
        jr_atok_emp_no NVARCHAR(50) NOT NULL,
        jr_atok_action NVARCHAR(20) NOT NULL,
        jr_atok_hash NVARCHAR(128) NOT NULL,
        jr_atok_exp_dt DATETIME2 NULL,
        jr_atok_used_dt DATETIME2 NULL,
        jr_atok_used_by NVARCHAR(50) NULL,
        jr_atok_status NVARCHAR(20) NOT NULL,
        jr_atok_cr_by NVARCHAR(50) NOT NULL,
        jr_atok_cr_dt DATETIME2 NOT NULL,
        CONSTRAINT uq_jr_assign_token_hash UNIQUE (jr_atok_hash)
      )
    END
  `;
}

function getTokenExpirationDate() {
  const days = Number(process.env.EMAIL_ASSIGNMENT_TOKEN_DAYS || process.env.EMAIL_APPROVAL_TOKEN_DAYS || "");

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

import { prisma } from "@/lib/db";
import { getAuditUserId } from "@/lib/audit-user";
import { isAdminUser } from "@/lib/roles";
import type { SessionUser } from "@/lib/session";

export type AdminJrVisibilityRow = {
  id: string;
  jrNo: string;
  requesterName: string | null;
  workDetail: string | null;
  status: string | null;
  updatedAt: string | null;
  isActive: boolean;
};

export async function ensureJrVisibilityColumn() {
  await prisma.$executeRaw`
    IF COL_LENGTH('dbo.jr_req', 'jr_req_is_active') IS NULL
    BEGIN
      ALTER TABLE dbo.jr_req
      ADD jr_req_is_active bit NOT NULL
        CONSTRAINT DF_jr_req_is_active DEFAULT (1);
    END
  `;
}

export async function getAdminJrVisibilityRows() {
  await ensureJrVisibilityColumn();

  return await prisma.$queryRaw<AdminJrVisibilityRow[]>`
    SELECT TOP (100)
      CONVERT(varchar(30), jr_req_id) AS id,
      COALESCE(jr_req_no, '-') AS jrNo,
      jr_req_emp_name AS requesterName,
      jr_req_detail AS workDetail,
      jr_req_status AS status,
      CONVERT(varchar(16), jr_req_upd_dt, 120) AS updatedAt,
      CAST(ISNULL(jr_req_is_active, 1) AS bit) AS isActive
    FROM dbo.jr_req
    ORDER BY jr_req_upd_dt DESC, jr_req_id DESC
  `;
}

export type JrVisibilityChange = {
  jrId: string;
  isActive: boolean;
};

export async function setJrVisibility(changes: readonly JrVisibilityChange[], user: SessionUser) {
  const isAdmin = await isAdminUser(user);
  if (!isAdmin) {
    throw new JrVisibilityError("FORBIDDEN");
  }

  await ensureJrVisibilityColumn();
  if (changes.length === 0 || changes.length > 100) {
    throw new JrVisibilityError("NOT_FOUND");
  }

  const auditUserId = await getAuditUserId(user);
  await prisma.$transaction(async (tx) => {
    for (const change of changes) {
      const result = await tx.$executeRaw`
        UPDATE dbo.jr_req
        SET jr_req_is_active = ${change.isActive ? 1 : 0},
            jr_req_upd_by = ${auditUserId},
            jr_req_upd_dt = SYSDATETIME()
        WHERE CONVERT(varchar(30), jr_req_id) = ${change.jrId}
      `;

      if (result !== 1) {
        throw new JrVisibilityError("NOT_FOUND");
      }
    }
  });
}

export class JrVisibilityError extends Error {
  constructor(public readonly code: "FORBIDDEN" | "NOT_FOUND") {
    super(code === "FORBIDDEN" ? "ไม่มีสิทธิ์จัดการเอกสาร JR" : "ไม่พบเอกสาร JR");
  }
}

import { prisma } from "@/lib/db";
import { getCenterPlantCodeFromRoles, getCenterUnitCodeFromRoles, getUserRoleAccess } from "@/lib/roles";
import type { SessionUser } from "@/lib/session";

export type CenterTransferUnit = "UT" | "ENG";

export async function ensureJrCenterTransferTable() {
  await prisma.$executeRaw`
    IF OBJECT_ID(N'dbo.jr_center_transfer', N'U') IS NULL
    BEGIN
      CREATE TABLE dbo.jr_center_transfer (
        jr_ctr_id bigint IDENTITY(1,1) NOT NULL PRIMARY KEY,
        jr_ctr_req_id bigint NOT NULL,
        jr_ctr_req_no nvarchar(50) NOT NULL,
        jr_ctr_to_unit nvarchar(10) NOT NULL,
        jr_ctr_team_code nvarchar(20) NOT NULL,
        jr_ctr_status nvarchar(20) NOT NULL,
        jr_ctr_remark nvarchar(1000) NULL,
        jr_ctr_cr_by nvarchar(50) NOT NULL,
        jr_ctr_cr_dt datetime2 NOT NULL,
        jr_ctr_upd_by nvarchar(50) NOT NULL,
        jr_ctr_upd_dt datetime2 NOT NULL
      );
      CREATE INDEX IX_jr_center_transfer_queue
        ON dbo.jr_center_transfer (jr_ctr_team_code, jr_ctr_to_unit, jr_ctr_status, jr_ctr_cr_dt DESC);
    END
  `;
}

export async function transferJrToCenter(input: {
  jrId: string;
  toUnit: CenterTransferUnit;
  remark: string;
  user: SessionUser;
}) {
  const { isAdmin, roleCodes } = await getUserRoleAccess(input.user);
  const plantCode = getCenterPlantCodeFromRoles(roleCodes, input.user.plantCode);
  const unit = getCenterUnitCodeFromRoles(roleCodes);

  if (!isAdmin && (!plantCode || unit !== "M")) {
    throw new Error("เฉพาะ Center Maintenance ของ Plant นี้เท่านั้นที่ส่งต่องานได้");
  }

  await ensureJrCenterTransferTable();
  const prefix = plantCode ? `${plantCode}-%` : "__NO_CENTER_QUEUE__";
  await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<Array<{ jr_req_no: string }>>`
      SELECT TOP (1) jr_req_no
      FROM dbo.jr_req WITH (UPDLOCK, HOLDLOCK)
      WHERE jr_req_id = ${input.jrId}
        AND jr_req_status IN (${"WAIT_ASSIGN"}, ${"APPROVED"}, ${"TEC_REJECT"})
        AND (${isAdmin ? 1 : 0} = 1 OR jr_req_no LIKE ${prefix})
    `;
    const jr = rows[0];
    if (!jr) throw new Error("ไม่พบ JR ที่สามารถส่งต่อได้ หรือ Plant ไม่ตรงกัน");

    await tx.$executeRaw`
      UPDATE dbo.jr_center_transfer
      SET jr_ctr_status = ${"CANCELLED"}, jr_ctr_upd_by = ${input.user.id}, jr_ctr_upd_dt = SYSDATETIME()
      WHERE jr_ctr_req_id = ${input.jrId} AND jr_ctr_status = ${"PENDING"}
    `;
    await tx.$executeRaw`
      INSERT INTO dbo.jr_center_transfer (
        jr_ctr_req_id, jr_ctr_req_no, jr_ctr_to_unit, jr_ctr_team_code, jr_ctr_status,
        jr_ctr_remark, jr_ctr_cr_by, jr_ctr_cr_dt, jr_ctr_upd_by, jr_ctr_upd_dt
      ) VALUES (
        ${input.jrId}, ${jr.jr_req_no}, ${input.toUnit}, ${plantCode || jr.jr_req_no.split("-")[0]}, ${"PENDING"},
        ${input.remark || null}, ${input.user.id}, SYSDATETIME(), ${input.user.id}, SYSDATETIME()
      )
    `;
  });
}

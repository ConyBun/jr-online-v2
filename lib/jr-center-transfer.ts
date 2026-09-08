import { prisma } from "@/lib/db";
import { getCenterPlantCodeFromRoles, getCenterUnitCodeFromRoles, getUserRoleAccess } from "@/lib/roles";
import { mapPlantCodeToConfiguredTeamCode, normalizePlantCode } from "@/lib/plant-codes";
import type { SessionUser } from "@/lib/session";

export type CenterTransferUnit = "M" | "UT" | "ENG";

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
  toPlantCode: string;
  remark: string;
  user: SessionUser;
}) {
  const { isAdmin, roleCodes } = await getUserRoleAccess(input.user);
  const plantCode = getCenterPlantCodeFromRoles(roleCodes, input.user.plantCode);
  const unit = getCenterUnitCodeFromRoles(roleCodes);
  const targetPlantCode = normalizePlantCode(input.toPlantCode);

  if (!isAdmin && (!plantCode || !unit)) {
    throw new Error("คุณไม่มีสิทธิ์ส่งต่องานของ Center นี้");
  }
  if (!isAdmin && unit === input.toUnit) {
    throw new Error("กรุณาเลือกทีมปลายทางอื่น");
  }
  if (!targetPlantCode) throw new Error("กรุณาเลือก Plant ปลายทาง");

  await ensureJrCenterTransferTable();
  const prefix = plantCode ? `${plantCode}-%` : "__NO_CENTER_QUEUE__";
  await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<Array<{ jr_req_no: string }>>`
      SELECT TOP (1) jr_req_no
      FROM dbo.jr_req WITH (UPDLOCK, HOLDLOCK)
      WHERE jr_req_id = ${input.jrId}
        AND jr_req_status IN (${"WAIT_ASSIGN"}, ${"APPROVED"}, ${"TEC_REJECT"})
        AND (
          ${isAdmin ? 1 : 0} = 1
          OR (
            jr_req_no LIKE ${prefix}
            AND (
              COALESCE(NULLIF(jr_req_target_unit, ''), CASE WHEN ISNULL(jr_req_work_type, '') IN (${"UT"}, ${"ENG"}) THEN jr_req_work_type ELSE ${"M"} END) = ${unit || ""}
              OR EXISTS (
                SELECT 1
                FROM dbo.jr_center_transfer pending_transfer
                WHERE pending_transfer.jr_ctr_req_id = jr_req_id
                  AND pending_transfer.jr_ctr_status = ${"PENDING"}
                  AND pending_transfer.jr_ctr_to_unit = ${unit || ""}
                  AND pending_transfer.jr_ctr_team_code = ${plantCode || ""}
              )
            )
          )
        )
    `;
    const jr = rows[0];
    if (!jr) throw new Error("ไม่พบ JR ที่สามารถส่งต่อได้ หรือ Plant ไม่ตรงกัน");

    await tx.$executeRaw`
      UPDATE dbo.jr_center_transfer
      SET jr_ctr_status = ${"CANCELLED"}, jr_ctr_upd_by = ${input.user.id}, jr_ctr_upd_dt = SYSDATETIME()
      WHERE jr_ctr_req_id = ${input.jrId} AND jr_ctr_status = ${"PENDING"}
    `;
    await tx.$executeRaw`
      UPDATE dbo.jr_req
      SET jr_req_target_unit = ${input.toUnit},
          jr_req_upd_by = ${input.user.id},
          jr_req_upd_dt = SYSDATETIME()
      WHERE jr_req_id = ${input.jrId}
    `;
    await tx.$executeRaw`
      INSERT INTO dbo.jr_center_transfer (
        jr_ctr_req_id, jr_ctr_req_no, jr_ctr_to_unit, jr_ctr_team_code, jr_ctr_status,
        jr_ctr_remark, jr_ctr_cr_by, jr_ctr_cr_dt, jr_ctr_upd_by, jr_ctr_upd_dt
      ) VALUES (
        ${input.jrId}, ${jr.jr_req_no}, ${input.toUnit}, ${mapPlantCodeToConfiguredTeamCode(targetPlantCode)}, ${"PENDING"},
        ${input.remark || null}, ${input.user.id}, SYSDATETIME(), ${input.user.id}, SYSDATETIME()
      )
    `;
  });
}

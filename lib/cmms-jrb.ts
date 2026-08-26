import { prisma } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { mapPlantCodeToCmmsPlantCode } from "@/lib/plant-codes";
import type { SessionUser } from "@/lib/session";
import {
  ensureJrRoutingColumns,
  shouldRouteJrToBreakdown,
} from "@/lib/jr-routing";

type CmmsJrbSourceRow = {
  jr_req_id: string;
  jr_req_no: string | null;
  jr_req_rank: string | null;
  jr_req_emp_no: string | null;
  jr_req_cmms_user_id: string | null;
  jr_req_need_date: string | null;
  jr_req_date: string | null;
  jr_req_time: string | null;
  jr_req_mc_code: string | null;
  jr_req_com_code: string | null;
  jr_req_work_type: string | null;
  jr_req_target_unit: string | null;
  jr_req_target_plant: string | null;
  jr_req_pbm_code: string | null;
  jr_req_detail: string | null;
  jr_req_op_status: string | null;
  jr_asg_emp_no: string | null;
  jr_asg_cmms_user_id: string | null;
};

type CmmsJrbMemberRow = {
  emp_no: string | null;
  cmms_user_id: string | null;
};

type NextIdRow = {
  nbr: number | null;
};

const DEFAULT_CMMS_DATABASE_NAME = "Dev_CMMS2025";
type CmmsTableName =
  "jrb_hist" |
  "jrp_hist" |
  "jrb_eng_det" |
  "jrp_eng_det";

const CMMS_BD_COLUMN_CANDIDATES: Record<CmmsTableName, readonly string[]> = {
  jrb_hist: ["jrb_bd", "jrb_business_division", "jrb_bu"],
  jrp_hist: ["jrp_bd", "jrp_business_division", "jrp_bu"],
  jrb_eng_det: ["jrb_eng_bd", "jrb_eng_business_division", "jrb_eng_bu"],
  jrp_eng_det: ["jrp_eng_bd", "jrp_eng_business_division", "jrp_eng_bu"],
};

export async function syncAcceptedJrToCmmsHist({
  assignmentId,
  user,
}: {
  assignmentId: string;
  user: SessionUser;
}) {
  await ensureJrRoutingColumns();

  const sourceRows = await prisma.$queryRaw<CmmsJrbSourceRow[]>`
    SELECT TOP (1)
      CONVERT(varchar(30), r.jr_req_id) AS jr_req_id,
      r.jr_req_no,
      r.jr_req_rank,
      r.jr_req_emp_no,
      requester.emp_user_id AS jr_req_cmms_user_id,
      CONVERT(varchar(8), r.jr_req_need_dt, 112) AS jr_req_need_date,
      CONVERT(varchar(8), r.jr_req_cr_dt, 112) AS jr_req_date,
      REPLACE(CONVERT(varchar(5), r.jr_req_cr_dt, 108), ':', '.') AS jr_req_time,
      r.jr_req_mc_code,
      r.jr_req_com_code,
      r.jr_req_work_type,
      r.jr_req_target_unit,
      r.jr_req_target_plant,
      r.jr_req_pbm_code,
      r.jr_req_detail,
      r.jr_req_op_status,
      a.jr_asg_emp_no,
      technician.emp_user_id AS jr_asg_cmms_user_id
    FROM dbo.jr_assign a
    JOIN dbo.jr_req r
      ON r.jr_req_id = a.jr_asg_req_id
    OUTER APPLY (
      SELECT TOP (1) emp_user_id
      FROM dbo.emp_mstr emp
      WHERE emp.emp_person_num = r.jr_req_emp_no
         OR emp.emp_scg_emp_id = r.jr_req_emp_no
         OR emp.emp_user_id = r.jr_req_emp_no
      ORDER BY
        CASE
          WHEN emp.emp_user_id = r.jr_req_emp_no THEN 0
          WHEN emp.emp_scg_emp_id = r.jr_req_emp_no THEN 1
          ELSE 2
        END ASC
    ) requester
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
    WHERE a.jr_asg_id = ${assignmentId}
  `;

  const source = sourceRows[0];

  if (!source?.jr_req_no) {
    return {
      status: "skipped" as const,
      reason: "JR request was not found",
    };
  }

  const rawPlant =
    source.jr_req_target_plant ||
    getPlantFromJrNo(source.jr_req_no) ||
    source.jr_req_com_code ||
    user.plantCode ||
    "DEF";

  const plant = mapCmmsPlantCode(rawPlant);
  const breakdownPlant = getCmmsBreakdownPlantCode(plant);

  console.log("[cmms] sync target", {
    jrNo: source.jr_req_no,
    database: getCmmsDatabaseName(),
    rawPlant,
    plant,
    breakdownPlant,
    workType: source.jr_req_work_type,
    targetUnit: source.jr_req_target_unit,
    targetPlant: source.jr_req_target_plant,
    cmmsRoute: shouldRouteJrToBreakdown({
      targetUnit: source.jr_req_target_unit,
      ranking: source.jr_req_rank,
      workType: source.jr_req_work_type,
    })
      ? "jrb_hist"
      : "jrp_hist",
  });

  const memberRows = await prisma.$queryRaw<CmmsJrbMemberRow[]>`
    SELECT
      a.jr_asg_emp_no AS emp_no,
      technician.emp_user_id AS cmms_user_id
    FROM dbo.jr_assign a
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
    WHERE a.jr_asg_req_id = ${source.jr_req_id}
      AND a.jr_asg_status = ${"ACCEPTED"}

    UNION

    SELECT
      t.jr_team_emp_no AS emp_no,
      team_member.emp_user_id AS cmms_user_id
    FROM dbo.jr_assign_team t
    OUTER APPLY (
      SELECT TOP (1) emp_user_id
      FROM dbo.emp_mstr emp
      WHERE emp.emp_person_num = t.jr_team_emp_no
         OR emp.emp_scg_emp_id = t.jr_team_emp_no
         OR emp.emp_user_id = t.jr_team_emp_no
      ORDER BY
        CASE
          WHEN emp.emp_user_id = t.jr_team_emp_no THEN 0
          WHEN emp.emp_scg_emp_id = t.jr_team_emp_no THEN 1
          ELSE 2
        END ASC
    ) team_member
    WHERE t.jr_team_req_id = ${source.jr_req_id}
      AND t.jr_team_status = ${"ACTIVE"}
  `;

  const memberCodes = uniqueValues(memberRows.map((row) => row.emp_no || row.cmms_user_id))
    .map((value) => value.toUpperCase())
    .slice(0, 20);

  const memberText = memberCodes.join(",");

  const detail = source.jr_req_detail || "";

  const problemCode = source.jr_req_pbm_code || getProblemCodeFromDetail(detail);

  const requesterInformBy = source.jr_req_emp_no || source.jr_req_cmms_user_id;
  const technicianResponseBy = source.jr_asg_emp_no || source.jr_asg_cmms_user_id;
  const actor = truncate((await resolveCmmsUserId(user.username || user.id))?.toUpperCase(), 30);

  if (!shouldRouteJrToBreakdown({
    targetUnit: source.jr_req_target_unit,
    ranking: source.jr_req_rank,
    workType: source.jr_req_work_type,
  })) {
    const jrpId = await getNextJrpId(plant);

    await prisma.$executeRaw`
      MERGE ${cmmsTable("jrp_hist")} AS target
      USING (
        SELECT
          ${jrpId} AS jrp_id,

          ${truncate(source.jr_req_no, 20)} AS jrp_no,

          ${truncate(mapProjectJobType(source.jr_req_work_type), 20)} AS jrp_jbt_code,

          ${truncate(source.jr_req_rank, 8)} AS jrp_rank_code,

          ${truncate(
            requesterInformBy?.toUpperCase(),
            30,
          )} AS jrp_inform_by,

          ${source.jr_req_date} AS jrp_rec_date,

          ${source.jr_req_need_date} AS jrp_owner_need_date,

          ${truncate(source.jr_req_mc_code, 15)} AS jrp_mc_code,

          ${truncate(plant, 8)} AS jrp_plant,

          ${detail || null} AS jrp_detail,

          ${truncate(problemCode, 8)} AS jrp_pbm_code,

          ${truncate(
            technicianResponseBy?.toUpperCase(),
            30,
          )} AS jrp_eng_response_by,

          ${truncate(memberText, 255)} AS jrp_eng_member,

          ${source.jr_req_need_date} AS jrp_est_solve_date1,

          ${source.jr_req_need_date} AS jrp_est_solve_date2,

          ${"S_NEW"} AS jrp_job_status,

          ${mapOperationStatus(source.jr_req_op_status)} AS jrp_oper_status,

          ${actor} AS jrp_update_by
      ) AS source
      ON target.jrp_no = source.jrp_no

      WHEN MATCHED THEN
        UPDATE SET
          jrp_jbt_code = source.jrp_jbt_code,
          jrp_rank_code = source.jrp_rank_code,
          jrp_inform_by = source.jrp_inform_by,
          jrp_rec_date = source.jrp_rec_date,
          jrp_owner_need_date = source.jrp_owner_need_date,
          jrp_mc_code = source.jrp_mc_code,
          jrp_plant = source.jrp_plant,
          jrp_detail = source.jrp_detail,
          jrp_pbm_code = source.jrp_pbm_code,
          jrp_eng_response_by = source.jrp_eng_response_by,
          jrp_eng_member = source.jrp_eng_member,
          jrp_est_solve_date1 = source.jrp_est_solve_date1,
          jrp_est_solve_date2 = source.jrp_est_solve_date2,
          jrp_job_status = source.jrp_job_status,
          jrp_oper_status = source.jrp_oper_status,
          jrp_update_by = source.jrp_update_by,
          jrp_update_date = SYSDATETIME()

      WHEN NOT MATCHED THEN
        INSERT (
          jrp_id,
          jrp_no,
          jrp_jbt_code,
          jrp_rank_code,
          jrp_inform_by,
          jrp_rec_date,
          jrp_owner_need_date,
          jrp_mc_code,
          jrp_plant,
          jrp_detail,
          jrp_pbm_code,
          jrp_eng_response_by,
          jrp_eng_member,
          jrp_est_solve_date1,
          jrp_est_solve_date2,
          jrp_job_status,
          jrp_oper_status,
          jrp_create_by,
          jrp_create_date,
          jrp_update_by,
          jrp_update_date
        )
        VALUES (
          source.jrp_id,
          source.jrp_no,
          source.jrp_jbt_code,
          source.jrp_rank_code,
          source.jrp_inform_by,
          source.jrp_rec_date,
          source.jrp_owner_need_date,
          source.jrp_mc_code,
          source.jrp_plant,
          source.jrp_detail,
          source.jrp_pbm_code,
          source.jrp_eng_response_by,
          source.jrp_eng_member,
          source.jrp_est_solve_date1,
          source.jrp_est_solve_date2,
          source.jrp_job_status,
          source.jrp_oper_status,
          source.jrp_update_by,
          SYSDATETIME(),
          source.jrp_update_by,
          SYSDATETIME()
        );
    `;

    await replaceJrpEngineeringDetails({
      jrpId,
      plant,
      memberCodes,
      actor,
    });

    return {
      status: "synced" as const,
      target: "jrp_hist" as const,
      database: getCmmsDatabaseName(),
      plant,
      jrpId,
    };
  }

  const jrbId = await getNextJrbId(breakdownPlant);

  await prisma.$executeRaw`
    MERGE ${cmmsTable("jrb_hist")} AS target
    USING (
      SELECT
        ${jrbId} AS jrb_id,

        ${truncate(source.jr_req_no, 20)} AS jrb_no,

        ${truncate(source.jr_req_rank, 8)} AS jrb_rank_code,

        ${truncate(
          requesterInformBy?.toUpperCase(),
          30,
        )} AS jrb_inform_by,

        ${source.jr_req_date} AS jrb_rec_date,

        ${source.jr_req_time} AS jrb_rec_time,

        ${source.jr_req_need_date} AS jrb_owner_need_date,

        ${source.jr_req_need_date} AS jrb_est_solve_date1,

        ${source.jr_req_need_date} AS jrb_est_solve_date2,

        ${truncate(source.jr_req_mc_code, 15)} AS jrb_mc_code,

        ${truncate(breakdownPlant, 8)} AS jrb_plant,

        ${detail || null} AS jrb_detail,

        ${truncate(problemCode, 8)} AS jrb_pbm_code,

        ${truncate(
          technicianResponseBy?.toUpperCase(),
          30,
        )} AS jrb_eng_response_by,

        ${truncate(memberText, 255)} AS jrb_eng_member,

        ${"S_NEW"} AS jrb_job_status,

        ${mapOperationStatus(source.jr_req_op_status)} AS jrb_oper_status,

        ${actor} AS jrb_update_by
    ) AS source
    ON target.jrb_no = source.jrb_no

    WHEN MATCHED THEN
      UPDATE SET
        jrb_rank_code = source.jrb_rank_code,
        jrb_inform_by = source.jrb_inform_by,
        jrb_rec_date = source.jrb_rec_date,
        jrb_rec_time = source.jrb_rec_time,

        jrb_owner_need_date = source.jrb_owner_need_date,
        jrb_est_solve_date1 = source.jrb_est_solve_date1,
        jrb_est_solve_date2 = source.jrb_est_solve_date2,

        jrb_mc_code = source.jrb_mc_code,
        jrb_plant = source.jrb_plant,
        jrb_detail = source.jrb_detail,
        jrb_pbm_code = source.jrb_pbm_code,

        jrb_eng_response_by = source.jrb_eng_response_by,
        jrb_eng_member = source.jrb_eng_member,

        jrb_job_status = source.jrb_job_status,
        jrb_oper_status = source.jrb_oper_status,

        jrb_update_by = source.jrb_update_by,
        jrb_update_date = SYSDATETIME()

    WHEN NOT MATCHED THEN
      INSERT (
        jrb_id,
        jrb_no,
        jrb_rank_code,
        jrb_inform_by,
        jrb_rec_date,
        jrb_rec_time,

        jrb_owner_need_date,
        jrb_est_solve_date1,
        jrb_est_solve_date2,

        jrb_mc_code,
        jrb_plant,
        jrb_detail,
        jrb_pbm_code,

        jrb_eng_response_by,
        jrb_eng_member,

        jrb_job_status,
        jrb_oper_status,

        jrb_create_by,
        jrb_create_date,

        jrb_update_by,
        jrb_update_date
      )
      VALUES (
        source.jrb_id,
        source.jrb_no,
        source.jrb_rank_code,
        source.jrb_inform_by,
        source.jrb_rec_date,
        source.jrb_rec_time,

        source.jrb_owner_need_date,
        source.jrb_est_solve_date1,
        source.jrb_est_solve_date2,

        source.jrb_mc_code,
        source.jrb_plant,
        source.jrb_detail,
        source.jrb_pbm_code,

        source.jrb_eng_response_by,
        source.jrb_eng_member,

        source.jrb_job_status,
        source.jrb_oper_status,

        source.jrb_update_by,
        SYSDATETIME(),

        source.jrb_update_by,
        SYSDATETIME()
      );
  `;

  await replaceJrbEngineeringDetails({
    jrbId,
    plant: breakdownPlant,
    memberCodes,
    actor,
  });
  await applyOptionalCmmsBdCode({
    tableName: "jrb_hist",
    idColumn: "jrb_id",
    id: jrbId,
  });
  await applyOptionalCmmsBdCode({
    tableName: "jrb_eng_det",
    idColumn: "jrb_eng_jrb_id",
    id: jrbId,
  });

  return {
    status: "synced" as const,
    target: "jrb_hist" as const,
    database: getCmmsDatabaseName(),
    plant: breakdownPlant,
    jrbId,
  };
}

export const syncAcceptedJrToCmmsJrb = syncAcceptedJrToCmmsHist;

async function getNextJrbId(plant: string) {
  const now = new Date();

  const year = String(now.getFullYear()).slice(-2);

  const month = String(now.getMonth() + 1).padStart(2, "0");

  const engym = `${year}${month}`;

  const prefix = `${plant}-JRB-${engym}`;
  const prefixLike = `${prefix}-%`;

  const rows = await prisma.$queryRaw<NextIdRow[]>`
    SELECT MAX(TRY_CAST(SUBSTRING(jrb_id, LEN(${prefix}) + 2, 5) AS INT)) AS nbr
    FROM ${cmmsTable("jrb_hist")}
    WHERE jrb_id LIKE ${prefixLike}
      AND jrb_plant = ${plant}
  `;

  const nextNumber = (rows[0]?.nbr || 0) + 1;

  return `${prefix}-${String(nextNumber).padStart(5, "0")}`;
}

async function getNextJrpId(plant: string) {
  const now = new Date();

  const year = String(now.getFullYear()).slice(-2);

  const month = String(now.getMonth() + 1).padStart(2, "0");

  const engym = `${year}${month}`;

  const prefix = `${plant}-JRP-${engym}`;
  const prefixLike = `${prefix}-%`;

  const rows = await prisma.$queryRaw<NextIdRow[]>`
    SELECT MAX(TRY_CAST(SUBSTRING(jrp_id, LEN(${prefix}) + 2, 5) AS INT)) AS nbr
    FROM ${cmmsTable("jrp_hist")}
    WHERE jrp_id LIKE ${prefixLike}
      AND jrp_plant = ${plant}
  `;

  const nextNumber = (rows[0]?.nbr || 0) + 1;

  return `${prefix}-${String(nextNumber).padStart(5, "0")}`;
}

async function replaceJrbEngineeringDetails({
  jrbId,
  plant,
  memberCodes,
  actor,
}: {
  jrbId: string;
  plant: string;
  memberCodes: string[];
  actor: string | null;
}) {
  await prisma.$executeRaw`
    DELETE FROM ${cmmsTable("jrb_eng_det")}
    WHERE jrb_eng_jrb_id = ${jrbId}
  `;

  for (const [index, memberCode] of memberCodes.entries()) {
    await prisma.$executeRaw`
      INSERT INTO ${cmmsTable("jrb_eng_det")} (
        jrb_eng_id,
        jrb_eng_jrb_id,
        jrb_eng_plant,
        jrb_eng_emp_code,
        jrb_eng_create_by,
        jrb_eng_create_date,
        jrb_eng_update_by,
        jrb_eng_update_date
      )
      VALUES (
        ${truncate(`${jrbId}-${String(index + 1).padStart(4, "0")}`, 30)},
        ${truncate(jrbId, 20)},
        ${truncate(plant, 8)},
        ${truncate(memberCode, 30)},
        ${actor},
        SYSDATETIME(),
        ${actor},
        SYSDATETIME()
      )
    `;
  }
}

async function replaceJrpEngineeringDetails({
  jrpId,
  plant,
  memberCodes,
  actor,
}: {
  jrpId: string;
  plant: string;
  memberCodes: string[];
  actor: string | null;
}) {
  await prisma.$executeRaw`
    DELETE FROM ${cmmsTable("jrp_eng_det")}
    WHERE jrp_eng_jrp_id = ${jrpId}
  `;

  for (const [index, memberCode] of memberCodes.entries()) {
    await prisma.$executeRaw`
      INSERT INTO ${cmmsTable("jrp_eng_det")} (
        jrp_eng_id,
        jrp_eng_jrp_id,
        jrp_eng_plant,
        jrp_eng_emp_code,
        jrp_eng_create_by,
        jrp_eng_create_date,
        jrp_eng_update_by,
        jrp_eng_update_date
      )
      VALUES (
        ${truncate(`${jrpId}-${String(index + 1).padStart(4, "0")}`, 30)},
        ${truncate(jrpId, 20)},
        ${truncate(plant, 8)},
        ${truncate(memberCode, 30)},
        ${actor},
        SYSDATETIME(),
        ${actor},
        SYSDATETIME()
      )
    `;
  }
}

function uniqueValues(values: Array<string | null>) {
  return Array.from(
    new Set(
      values
        .map((value) => value?.trim())
        .filter((value): value is string => Boolean(value)),
    ),
  );
}

async function resolveCmmsUserId(value: string | null | undefined) {
  const trimmedValue = value?.trim();

  if (!trimmedValue) {
    return null;
  }

  const rows = await prisma.$queryRaw<Array<{ emp_user_id: string | null }>>`
    SELECT TOP (1) emp_user_id
    FROM dbo.emp_mstr
    WHERE emp_person_num = ${trimmedValue}
       OR emp_scg_emp_id = ${trimmedValue}
       OR emp_user_id = ${trimmedValue}
       OR emp_email_bus = ${trimmedValue}
    ORDER BY
      CASE
        WHEN emp_user_id = ${trimmedValue} THEN 0
        WHEN emp_scg_emp_id = ${trimmedValue} THEN 1
        ELSE 2
      END ASC
  `;

  return rows[0]?.emp_user_id?.trim() || trimmedValue;
}

function getPlantFromJrNo(jrNo: string) {
  const [firstPart] = jrNo.split("-");

  return /^\d{4}$/.test(firstPart) ? "" : firstPart;
}

function getProblemCodeFromDetail(detail: string) {
  const match = detail.match(
    /(?:ปัญหา|Problem)\s*:\s*([A-Za-z0-9_-]{1,8})/i,
  );

  return match?.[1] || "";
}

function mapProjectJobType(value: string | null) {
  const workType = value?.trim();

  if (!workType) {
    return "OTHER";
  }

  const upperWorkType = workType.toUpperCase();

  if (upperWorkType === "CAPEX" || workType.includes("งานงบประมาณ")) {
    return "CAPEX";
  }

  if (upperWorkType === "REP" || workType.includes("งานแจ้งซ่อม")) {
    return "REP";
  }

  if (upperWorkType === "REPEM" || workType.includes("งานเร่งด่วน")) {
    return "REPEM";
  }

  if (upperWorkType === "SAFETY" || workType.includes("งานความปลอดภัย")) {
    return "SAFETY";
  }

  if (workType.includes("งานอื่น") || workType.includes("อื่น")) {
    return "OTHER";
  }

  return "OTHER";
}

function mapOperationStatus(value: string | null) {
  return value?.toLowerCase().includes("downtime") &&
    !value.toLowerCase().includes("no-")
    ? "DT"
    : "NM";
}

function truncate(value: string | null | undefined, maxLength: number) {
  const text = value?.trim();

  return text ? text.slice(0, maxLength) : null;
}

function mapCmmsPlantCode(value: string | null | undefined) {
  const plant = value?.trim().toUpperCase() || "";

  return mapPlantCodeToCmmsPlantCode(plant) || plant || "DEF";
}

function getCmmsBreakdownPlantCode(fallbackPlant: string) {
  return fallbackPlant;
}

function cmmsTable(tableName: CmmsTableName) {
  return Prisma.raw(`[${getCmmsDatabaseName()}].[dbo].[${tableName}]`);
}

function cmmsColumn(columnName: string) {
  return Prisma.raw(`[${normalizeCmmsIdentifier(columnName)}]`);
}

function cmmsQualifiedTableName(tableName: CmmsTableName) {
  return `${getCmmsDatabaseName()}.dbo.${tableName}`;
}

function getCmmsDatabaseName() {
  return normalizeCmmsIdentifier(process.env.CMMS_DB_NAME) || DEFAULT_CMMS_DATABASE_NAME;
}

function getCmmsBdCode() {
  return normalizeCmmsIdentifier(process.env.CMMS_BD_CODE);
}

async function applyOptionalCmmsBdCode({
  tableName,
  idColumn,
  id,
}: {
  tableName: CmmsTableName;
  idColumn: string;
  id: string;
}) {
  const bdCode = getCmmsBdCode();

  if (!bdCode) {
    return;
  }

  for (const columnName of CMMS_BD_COLUMN_CANDIDATES[tableName]) {
    await prisma.$executeRaw`
      IF COL_LENGTH(${cmmsQualifiedTableName(tableName)}, ${columnName}) IS NOT NULL
      BEGIN
        UPDATE ${cmmsTable(tableName)}
        SET ${cmmsColumn(columnName)} = ${truncate(bdCode, 8)}
        WHERE ${cmmsColumn(idColumn)} = ${id}
      END
    `;
  }
}

function normalizeCmmsIdentifier(value: string | null | undefined) {
  const normalized = value?.trim();

  if (!normalized) {
    return "";
  }

  if (!/^[A-Za-z0-9_]+$/.test(normalized)) {
    throw new Error(`Invalid CMMS identifier: ${normalized}`);
  }

  return normalized;
}

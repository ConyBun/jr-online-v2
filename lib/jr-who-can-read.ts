import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";

type DbClient = Prisma.TransactionClient | typeof prisma;

type WhoCanReadRow = {
  jr_req_whoCanRead: string | null;
};

type EmployeeUserRow = {
  emp_user_id: string | null;
};

type RelatedUserCandidateRow = {
  candidate: string | null;
};

export async function ensureJrWhoCanReadColumn() {
  await prisma.$executeRaw`
    IF COL_LENGTH('dbo.jr_req', 'jr_req_whoCanRead') IS NULL
    BEGIN
      ALTER TABLE dbo.jr_req
      ADD jr_req_whoCanRead nvarchar(max) NULL;
    END
  `;

  await prisma.$executeRaw`
    IF COL_LENGTH('dbo.jr_req', 'jr_req_who_can_view') IS NOT NULL
      AND COL_LENGTH('dbo.jr_req', 'jr_req_whoCanRead') IS NOT NULL
    BEGIN
      EXEC(N'
        UPDATE dbo.jr_req
        SET jr_req_whoCanRead = jr_req_who_can_view
        WHERE jr_req_whoCanRead IS NULL
          AND jr_req_who_can_view IS NOT NULL;
      ');
    END
  `;
}

export async function addJrWhoCanReadUsers(
  tx: DbClient,
  jrReqId: string | bigint,
  candidates: Array<string | null | undefined>,
) {
  const resolvedUserIds = await resolveEmpUserIds(tx, candidates);

  if (resolvedUserIds.length === 0) return;

  const rows = await tx.$queryRaw<WhoCanReadRow[]>`
    SELECT TOP (1) jr_req_whoCanRead
    FROM dbo.jr_req WITH (UPDLOCK, HOLDLOCK)
    WHERE jr_req_id = ${jrReqId}
  `;
  const currentUserIds = parseWhoCanRead(rows[0]?.jr_req_whoCanRead);
  const nextUserIds = Array.from(new Set([...currentUserIds, ...resolvedUserIds]));

  await tx.$executeRaw`
    UPDATE dbo.jr_req
    SET jr_req_whoCanRead = ${nextUserIds.join(",")}
    WHERE jr_req_id = ${jrReqId}
  `;
}

export async function syncJrWhoCanReadUsers(
  tx: DbClient,
  jrReqId: string | bigint,
  extraCandidates: Array<string | null | undefined> = [],
) {
  const rows = await tx.$queryRaw<RelatedUserCandidateRow[]>`
    SELECT candidate
    FROM (
      SELECT CAST(jr_req_emp_no AS nvarchar(255)) AS candidate
      FROM dbo.jr_req
      WHERE jr_req_id = ${jrReqId}

      UNION ALL
      SELECT CAST(jr_req_emp_name AS nvarchar(255)) AS candidate
      FROM dbo.jr_req
      WHERE jr_req_id = ${jrReqId}

      UNION ALL
      SELECT CAST(jr_req_cr_by AS nvarchar(255)) AS candidate
      FROM dbo.jr_req
      WHERE jr_req_id = ${jrReqId}

      UNION ALL
      SELECT CAST(jr_asg_emp_no AS nvarchar(255)) AS candidate
      FROM dbo.jr_assign
      WHERE jr_asg_req_id = ${jrReqId}
        AND jr_asg_status IN (${ "ASSIGNED" }, ${ "ACCEPTED" })

      UNION ALL
      SELECT CAST(jr_asg_emp_name AS nvarchar(255)) AS candidate
      FROM dbo.jr_assign
      WHERE jr_asg_req_id = ${jrReqId}
        AND jr_asg_status IN (${ "ASSIGNED" }, ${ "ACCEPTED" })

      UNION ALL
      SELECT CAST(jr_asg_email AS nvarchar(255)) AS candidate
      FROM dbo.jr_assign
      WHERE jr_asg_req_id = ${jrReqId}
        AND jr_asg_status IN (${ "ASSIGNED" }, ${ "ACCEPTED" })

      UNION ALL
      SELECT CAST(jr_asg_cr_by AS nvarchar(255)) AS candidate
      FROM dbo.jr_assign
      WHERE jr_asg_req_id = ${jrReqId}
        AND jr_asg_status IN (${ "ASSIGNED" }, ${ "ACCEPTED" })

      UNION ALL
      SELECT CAST(jr_asg_upd_by AS nvarchar(255)) AS candidate
      FROM dbo.jr_assign
      WHERE jr_asg_req_id = ${jrReqId}
        AND jr_asg_status IN (${ "ASSIGNED" }, ${ "ACCEPTED" })

      UNION ALL
      SELECT CAST(jr_team_emp_no AS nvarchar(255)) AS candidate
      FROM dbo.jr_assign_team
      WHERE jr_team_req_id = ${jrReqId}
        AND jr_team_status = ${ "ACTIVE" }

      UNION ALL
      SELECT CAST(jr_team_emp_name AS nvarchar(255)) AS candidate
      FROM dbo.jr_assign_team
      WHERE jr_team_req_id = ${jrReqId}
        AND jr_team_status = ${ "ACTIVE" }

      UNION ALL
      SELECT CAST(jr_team_email AS nvarchar(255)) AS candidate
      FROM dbo.jr_assign_team
      WHERE jr_team_req_id = ${jrReqId}
        AND jr_team_status = ${ "ACTIVE" }

      UNION ALL
      SELECT CAST(jr_team_cr_by AS nvarchar(255)) AS candidate
      FROM dbo.jr_assign_team
      WHERE jr_team_req_id = ${jrReqId}
        AND jr_team_status = ${ "ACTIVE" }

      UNION ALL
      SELECT CAST(jr_team_upd_by AS nvarchar(255)) AS candidate
      FROM dbo.jr_assign_team
      WHERE jr_team_req_id = ${jrReqId}
        AND jr_team_status = ${ "ACTIVE" }
    ) candidates
    WHERE candidate IS NOT NULL
      AND LTRIM(RTRIM(candidate)) <> ''
  `;

  await replaceJrWhoCanReadUsers(tx, jrReqId, [
    ...rows.map((row) => row.candidate),
    ...extraCandidates,
  ]);
}

export async function syncJrWhoCanReadForAssignmentId(
  assignmentId: string,
  extraCandidates: Array<string | null | undefined> = [],
) {
  await ensureJrWhoCanReadColumn();

  await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<Array<{ jr_asg_req_id: string }>>`
      SELECT TOP (1)
        CONVERT(varchar(30), jr_asg_req_id) AS jr_asg_req_id
      FROM dbo.jr_assign
      WHERE jr_asg_id = ${assignmentId}
    `;
    const jrReqId = rows[0]?.jr_asg_req_id;

    if (!jrReqId) return;

    await syncJrWhoCanReadUsers(tx, jrReqId, extraCandidates);
  });
}

async function resolveEmpUserIds(
  tx: DbClient,
  candidates: Array<string | null | undefined>,
) {
  const rawValues = Array.from(
    new Set(
      candidates
        .flatMap((value) => splitCandidateValue(value))
        .map((value) => normalizeCandidate(value))
        .filter((value): value is string => Boolean(value)),
    ),
  );
  const normalizedValues = Array.from(
    new Set(rawValues.map((value) => normalizeEmployeeKey(value)).filter(Boolean)),
  );
  const emailUserIds = Array.from(
    new Set(rawValues.map((value) => getEmailUserId(value)).filter(Boolean)),
  );
  const values = Array.from(new Set([...rawValues, ...normalizedValues, ...emailUserIds]));

  if (values.length === 0) return [];

  const rows = await tx.$queryRaw<EmployeeUserRow[]>`
    SELECT DISTINCT emp_user_id
    FROM dbo.emp_mstr
    WHERE emp_user_id IN (${Prisma.join(values)})
      OR emp_person_num IN (${Prisma.join(values)})
      OR emp_scg_emp_id IN (${Prisma.join(values)})
      OR emp_email_bus IN (${Prisma.join(values)})
      OR REPLACE(emp_person_num, '-', '') IN (${Prisma.join(values)})
      OR REPLACE(emp_scg_emp_id, '-', '') IN (${Prisma.join(values)})
      OR LTRIM(RTRIM(CONCAT(emp_th_firstname, N' ', emp_th_lastname))) IN (${Prisma.join(values)})
      OR LTRIM(RTRIM(CONCAT(emp_en_firstname, N' ', emp_en_lastname))) IN (${Prisma.join(values)})
  `;
  const mappedUserIds = rows
    .map((row) => row.emp_user_id?.trim().toUpperCase())
    .filter((value): value is string => Boolean(value));
  const directUserIds = values
    .filter((value) => /^[a-z][a-z0-9._-]*$/i.test(value))
    .map((value) => value.toUpperCase());

  return Array.from(new Set([...mappedUserIds, ...directUserIds]));
}

async function replaceJrWhoCanReadUsers(
  tx: DbClient,
  jrReqId: string | bigint,
  candidates: Array<string | null | undefined>,
) {
  const resolvedUserIds = await resolveEmpUserIds(tx, candidates);
  const nextUserIds = Array.from(new Set(resolvedUserIds));

  await tx.$executeRaw`
    UPDATE dbo.jr_req
    SET jr_req_whoCanRead = ${nextUserIds.join(",")}
    WHERE jr_req_id = ${jrReqId}
  `;
}

function parseWhoCanRead(value: string | null | undefined) {
  if (!value) return [];

  try {
    const parsed = JSON.parse(value) as unknown;

    if (Array.isArray(parsed)) {
      return parsed
        .map((item) => (typeof item === "string" ? item.trim().toUpperCase() : ""))
        .filter(Boolean);
    }
  } catch {
    return value
      .split(",")
      .map((item) => item.trim().toUpperCase())
      .filter(Boolean);
  }

  return [];
}

function splitCandidateValue(value: string | null | undefined) {
  if (!value) return [];
  const trimmed = value.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed)) {
        return parsed.filter((item): item is string => typeof item === "string");
      }
    } catch {
      // Fall through to comma parsing.
    }
  }

  return trimmed.split(",").map((item) => item.trim());
}

function normalizeCandidate(value: string) {
  return value
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeEmployeeKey(value: string) {
  return value.replace(/-/g, "").trim();
}

function getEmailUserId(value: string) {
  const [userId, domain] = value.split("@");

  if (!userId || !domain) return "";

  return userId.trim();
}

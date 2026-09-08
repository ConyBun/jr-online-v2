import { readFile, stat } from "fs/promises";
import { cookies } from "next/headers";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import {
  getCenterPlantCodeFromRoles,
  getCenterUnitCodeFromRoles,
  getUserRoleAccess,
  hasGlobalCenterUnitRole,
} from "@/lib/roles";
import { verifySessionToken, type SessionUser } from "@/lib/session";
import { resolveUploadPath } from "@/lib/upload-paths";
import { ensureJrCenterTransferTable } from "@/lib/jr-center-transfer";

export const runtime = "nodejs";

type AttachmentRow = {
  jr_attach_id: bigint;
  jr_req_id: string;
  jr_attach_org_name: string;
  jr_attach_path: string;
  jr_attach_type: string | null;
  jr_req_no: string | null;
  jr_req_emp_no: string | null;
  jr_req_cr_by: string | null;
  jr_appr_emp_no: string | null;
};

type AccessFlagRow = {
  has_access: number;
};

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) {
    return new Response("Unauthorized", { status: 401 });
  }

  const user = await verifySessionToken(token);
  const roleAccess = await getUserRoleAccess(user);
  await ensureJrCenterTransferTable();
  const { id } = await params;
  const attachmentId = Number(id);

  if (!Number.isInteger(attachmentId) || attachmentId <= 0) {
    return new Response("Invalid attachment id", { status: 400 });
  }

  const rows = await prisma.$queryRaw<AttachmentRow[]>`
    SELECT TOP (1)
      a.jr_attach_id,
      CONVERT(varchar(30), r.jr_req_id) AS jr_req_id,
      a.jr_attach_org_name,
      a.jr_attach_path,
      a.jr_attach_type,
      r.jr_req_no,
      r.jr_req_emp_no,
      r.jr_req_cr_by,
      ap.jr_appr_emp_no
    FROM dbo.jr_attach a
    JOIN dbo.jr_req r ON r.jr_req_id = a.jr_attach_req_id
    LEFT JOIN dbo.jr_appr ap
      ON ap.jr_appr_req_id = r.jr_req_id
      AND (
        ap.jr_appr_emp_no = ${user.id}
        OR UPPER(ap.jr_appr_emp_no) = ${user.username.toUpperCase()}
      )
    WHERE a.jr_attach_id = ${attachmentId}
      AND ISNULL(r.jr_req_is_active, 1) = 1
  `;
  const attachment = rows[0];

  if (!attachment) {
    return new Response("Attachment not found", { status: 404 });
  }

  const canAccess =
    canAccessAttachment(user, attachment, roleAccess.isAdmin) ||
    (await canAccessCenterAttachment(user, roleAccess.roleCodes, attachment)) ||
    (await canAccessAssignedAttachment(user, attachment.jr_req_id));

  if (!canAccess) {
    return new Response("Forbidden", { status: 403 });
  }

  let filePath: string;

  try {
    filePath = resolveUploadPath(attachment.jr_attach_path);
  } catch {
    return new Response("Invalid attachment path", { status: 403 });
  }

  const fileStat = await stat(filePath).catch(() => null);

  if (!fileStat?.isFile()) {
    return new Response("File not found", { status: 404 });
  }

  const file = await readFile(filePath);
  const { searchParams } = new URL(request.url);
  const dispositionType = searchParams.get("download") === "1" ? "attachment" : "inline";
  const safeName = encodeURIComponent(attachment.jr_attach_org_name);

  return new Response(file, {
    headers: {
      "Content-Type": attachment.jr_attach_type || "application/octet-stream",
      "Content-Length": String(fileStat.size),
      "Content-Disposition": `${dispositionType}; filename*=UTF-8''${safeName}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}

function canAccessAttachment(
  user: { id: string; username: string },
  attachment: AttachmentRow,
  isAdmin: boolean,
) {
  if (isAdmin) return true;
  if (
    attachment.jr_req_emp_no === user.id ||
    attachment.jr_req_emp_no?.toUpperCase() === user.username.toUpperCase()
  ) return true;
  if (
    attachment.jr_req_cr_by === user.id ||
    attachment.jr_req_cr_by?.toUpperCase() === user.username.toUpperCase()
  ) return true;
  if (
    attachment.jr_appr_emp_no === user.id ||
    attachment.jr_appr_emp_no?.toUpperCase() === user.username.toUpperCase()
  ) return true;

  return false;
}

async function canAccessAssignedAttachment(
  user: SessionUser,
  jrReqId: string,
) {
  const identityValues = getUserIdentityValues(user);
  const safeIdentityValues = identityValues.length > 0
    ? identityValues
    : ["__NO_MATCHING_USER_IDENTITY__"];

  const rows = await prisma.$queryRaw<AccessFlagRow[]>`
    SELECT TOP (1) 1 AS has_access
    WHERE EXISTS (
      SELECT 1
      FROM dbo.jr_assign
      WHERE jr_asg_req_id = ${jrReqId}
        AND (
          jr_asg_emp_no IN (${Prisma.join(safeIdentityValues)})
          OR REPLACE(jr_asg_emp_no, '-', '') IN (${Prisma.join(safeIdentityValues)})
          OR jr_asg_email IN (${Prisma.join(safeIdentityValues)})
          OR EXISTS (
            SELECT 1
            FROM dbo.emp_mstr emp
            WHERE (
              emp.emp_person_num = jr_asg_emp_no
              OR emp.emp_scg_emp_id = jr_asg_emp_no
              OR emp.emp_user_id = jr_asg_emp_no
              OR emp.emp_email_bus = jr_asg_email
            )
            AND (
              emp.emp_person_num IN (${Prisma.join(safeIdentityValues)})
              OR emp.emp_scg_emp_id IN (${Prisma.join(safeIdentityValues)})
              OR emp.emp_user_id IN (${Prisma.join(safeIdentityValues)})
              OR emp.emp_email_bus IN (${Prisma.join(safeIdentityValues)})
              OR REPLACE(emp.emp_person_num, '-', '') IN (${Prisma.join(safeIdentityValues)})
              OR REPLACE(emp.emp_scg_emp_id, '-', '') IN (${Prisma.join(safeIdentityValues)})
            )
          )
        )
    )
    OR EXISTS (
      SELECT 1
      FROM dbo.jr_assign_team team
      WHERE team.jr_team_req_id = ${jrReqId}
        AND team.jr_team_status = ${"ACTIVE"}
        AND (
          team.jr_team_emp_no IN (${Prisma.join(safeIdentityValues)})
          OR REPLACE(team.jr_team_emp_no, '-', '') IN (${Prisma.join(safeIdentityValues)})
          OR EXISTS (
            SELECT 1
            FROM dbo.emp_mstr emp
            WHERE (
              emp.emp_person_num = team.jr_team_emp_no
              OR emp.emp_scg_emp_id = team.jr_team_emp_no
              OR emp.emp_user_id = team.jr_team_emp_no
            )
            AND (
              emp.emp_person_num IN (${Prisma.join(safeIdentityValues)})
              OR emp.emp_scg_emp_id IN (${Prisma.join(safeIdentityValues)})
              OR emp.emp_user_id IN (${Prisma.join(safeIdentityValues)})
              OR emp.emp_email_bus IN (${Prisma.join(safeIdentityValues)})
              OR REPLACE(emp.emp_person_num, '-', '') IN (${Prisma.join(safeIdentityValues)})
              OR REPLACE(emp.emp_scg_emp_id, '-', '') IN (${Prisma.join(safeIdentityValues)})
            )
          )
        )
    )
  `;

  return rows.length > 0;
}

async function canAccessCenterAttachment(
  user: SessionUser,
  roleCodes: readonly string[],
  attachment: AttachmentRow,
) {
  const centerPlantCode = getCenterPlantCodeFromRoles(roleCodes, user.plantCode);
  const centerUnitCode = getCenterUnitCodeFromRoles(roleCodes);
  const jrPlantCode = attachment.jr_req_no?.split("-", 1)[0] ?? "";
  const hasGlobalCenterUnit = centerUnitCode
    ? hasGlobalCenterUnitRole(roleCodes, centerUnitCode)
    : false;

  if (!centerUnitCode || (!hasGlobalCenterUnit && (!centerPlantCode || centerPlantCode !== jrPlantCode))) {
    return false;
  }

  if (centerUnitCode === "M") {
    return true;
  }

  const rows = await prisma.$queryRaw<AccessFlagRow[]>`
    SELECT TOP (1) 1 AS has_access
    FROM dbo.jr_center_transfer
    WHERE jr_ctr_req_id = ${attachment.jr_req_id}
      AND jr_ctr_status = ${"PENDING"}
      AND (${hasGlobalCenterUnit ? 1 : 0} = 1 OR jr_ctr_team_code = ${centerPlantCode || "__NO_CENTER_QUEUE__"})
      AND jr_ctr_to_unit = ${centerUnitCode}
  `;

  return rows.length > 0;
}

function getUserIdentityValues(user: SessionUser) {
  return Array.from(
    new Set(
      [user.id, user.username, user.email]
        .flatMap((value) => {
          const normalized = value?.trim();
          return normalized ? [normalized, normalized.replace(/-/g, "")] : [];
        }),
    ),
  );
}

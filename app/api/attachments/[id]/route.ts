import { readFile, stat } from "fs/promises";
import path from "path";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { isAdminUser } from "@/lib/roles";
import { verifySessionToken } from "@/lib/session";

export const runtime = "nodejs";

type AttachmentRow = {
  jr_attach_id: bigint;
  jr_req_id: string;
  jr_attach_org_name: string;
  jr_attach_path: string;
  jr_attach_type: string | null;
  jr_req_emp_no: string | null;
  jr_req_cr_by: string | null;
  jr_appr_emp_no: string | null;
};

type AssignmentTableRow = {
  assign_table_id: number | null;
  team_table_id: number | null;
};

type AccessFlagRow = {
  has_access: number;
};

const UPLOAD_ROOT = path.resolve(process.cwd(), "uploads");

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
  const isAdmin = await isAdminUser(user);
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
  `;
  const attachment = rows[0];

  if (!attachment) {
    return new Response("Attachment not found", { status: 404 });
  }

  const canAccess =
    canAccessAttachment(user, attachment, isAdmin) ||
    (await canAccessAssignedAttachment(user.id, user.username, attachment.jr_req_id));

  if (!canAccess) {
    return new Response("Forbidden", { status: 403 });
  }

  const filePath = path.resolve(attachment.jr_attach_path);

  if (!isInsideUploadRoot(filePath)) {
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
  userId: string,
  username: string,
  jrReqId: string,
) {
  const tableRows = await prisma.$queryRaw<AssignmentTableRow[]>`
    SELECT
      OBJECT_ID(N'dbo.jr_assign', N'U') AS assign_table_id,
      OBJECT_ID(N'dbo.jr_assign_team', N'U') AS team_table_id
  `;
  const tables = tableRows[0];

  if (!tables?.assign_table_id) {
    return false;
  }

  if (tables.team_table_id) {
    const rows = await prisma.$queryRaw<AccessFlagRow[]>`
      SELECT TOP (1) 1 AS has_access
      WHERE EXISTS (
        SELECT 1
        FROM dbo.jr_assign
        WHERE jr_asg_req_id = ${jrReqId}
          AND (
            jr_asg_emp_no = ${userId}
            OR UPPER(jr_asg_emp_no) = ${username.toUpperCase()}
          )
      )
      OR EXISTS (
        SELECT 1
        FROM dbo.jr_assign_team
        WHERE jr_team_req_id = ${jrReqId}
          AND (
            jr_team_emp_no = ${userId}
            OR UPPER(jr_team_emp_no) = ${username.toUpperCase()}
          )
          AND jr_team_status = ${"ACTIVE"}
      )
    `;

    return rows.length > 0;
  }

  const rows = await prisma.$queryRaw<AccessFlagRow[]>`
    SELECT TOP (1) 1 AS has_access
    WHERE EXISTS (
      SELECT 1
      FROM dbo.jr_assign
      WHERE jr_asg_req_id = ${jrReqId}
        AND (
          jr_asg_emp_no = ${userId}
          OR UPPER(jr_asg_emp_no) = ${username.toUpperCase()}
        )
    )
  `;

  return rows.length > 0;
}

function isInsideUploadRoot(filePath: string) {
  const relative = path.relative(UPLOAD_ROOT, filePath);
  return relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative);
}

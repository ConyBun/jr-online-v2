import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import type { SessionUser } from "@/lib/session";

const SERVICE_USER_IDS = new Set(["ADMIN_VA", "T2129"]);

type AuditIdentityRow = {
  emp_user_id: string | null;
  emp_email_bus: string | null;
};

export async function getAuditUserId(user: Pick<SessionUser, "id" | "username" | "email">) {
  const candidates = [user.username, user.id, user.email]
    .map((value) => value?.trim())
    .filter((value): value is string => Boolean(value));

  const fallback = getFallbackAuditUserId(candidates);

  if (candidates.length === 0) {
    return fallback;
  }

  const rows = await prisma.$queryRaw<AuditIdentityRow[]>`
    SELECT TOP (1)
      emp_user_id,
      emp_email_bus
    FROM dbo.emp_mstr
    WHERE emp_user_id IN (${Prisma.join(candidates)})
       OR emp_person_num IN (${Prisma.join(candidates)})
       OR emp_scg_emp_id IN (${Prisma.join(candidates)})
       OR emp_email_bus IN (${Prisma.join(candidates)})
    ORDER BY
      CASE
        WHEN emp_user_id IN (${Prisma.join(candidates)}) THEN 0
        WHEN emp_scg_emp_id IN (${Prisma.join(candidates)}) THEN 1
        WHEN emp_person_num IN (${Prisma.join(candidates)}) THEN 2
        ELSE 3
      END ASC
  `;
  const row = rows[0];
  const resolvedUserId = normalizeAuditId(row?.emp_user_id);

  if (resolvedUserId && !isServiceUserId(resolvedUserId)) {
    return resolvedUserId;
  }

  const emailUserId = normalizeAuditId(getEmailUserId(row?.emp_email_bus));

  if (emailUserId && !isServiceUserId(emailUserId)) {
    return emailUserId;
  }

  return fallback;
}

export function isServiceUserId(value: string | null | undefined) {
  const normalized = normalizeAuditId(value);

  return Boolean(normalized && SERVICE_USER_IDS.has(normalized));
}

function getFallbackAuditUserId(candidates: readonly string[]) {
  const nonServiceCandidate = candidates
    .map((value) => normalizeAuditId(value))
    .find((value) => value && !isServiceUserId(value));

  return nonServiceCandidate || "SYSTEM";
}

function normalizeAuditId(value: string | null | undefined) {
  return value?.trim().toUpperCase() || "";
}

function getEmailUserId(value: string | null | undefined) {
  const [userId, domain] = value?.split("@") ?? [];

  if (!userId || !domain) return "";

  return userId;
}

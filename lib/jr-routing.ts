import type { SessionUser } from "@/lib/session";
import { prisma } from "@/lib/db";

export type JrTargetUnit = "M" | "UT" | "ENG";

export const JR_TARGET_UNITS: readonly JrTargetUnit[] = ["M", "UT", "ENG"] as const;

export function normalizeJrTargetUnit(
  value?: string | null,
  legacyWorkType?: string | null,
): JrTargetUnit {
  const normalized = normalizeCode(value);

  if (isJrTargetUnit(normalized)) {
    return normalized;
  }

  const legacyUnit = normalizeCode(legacyWorkType);

  return isJrTargetUnit(legacyUnit) ? legacyUnit : "M";
}

export function normalizeJrTargetPlant(value?: string | null) {
  return normalizeCode(value);
}

export function getJrNumberPlantCode(input: {
  targetUnit?: string | null;
  targetPlant?: string | null;
  workType?: string | null;
}, user: SessionUser) {
  const targetUnit = normalizeJrTargetUnit(input.targetUnit, input.workType);
  const targetPlant = normalizeJrTargetPlant(input.targetPlant);

  return targetUnit === "M" ? user.plantCode : targetPlant || user.plantCode;
}

export function shouldRouteJrToBreakdown(input: {
  targetUnit?: string | null;
  ranking?: string | null;
  workType?: string | null;
}) {
  const targetUnit = normalizeJrTargetUnit(input.targetUnit, input.workType);
  const workType = input.workType?.toLowerCase() ?? "";
  return workType.includes("breakdown") ||
    workType.includes("(jrb)") ||
    ((targetUnit === "UT" || targetUnit === "ENG") && workType === "งานเร่งด่วน");
}

export async function ensureJrRoutingColumns() {
  await prisma.$executeRaw`
    IF COL_LENGTH('dbo.jr_req', 'jr_req_target_unit') IS NULL
    BEGIN
      ALTER TABLE dbo.jr_req
      ADD jr_req_target_unit nvarchar(20) NULL;
    END

    IF COL_LENGTH('dbo.jr_req', 'jr_req_target_plant') IS NULL
    BEGIN
      ALTER TABLE dbo.jr_req
      ADD jr_req_target_plant nvarchar(20) NULL;
    END
  `;
}

function isJrTargetUnit(value: string): value is JrTargetUnit {
  return (JR_TARGET_UNITS as readonly string[]).includes(value);
}

function normalizeCode(value?: string | null) {
  return value?.trim().toUpperCase() || "";
}

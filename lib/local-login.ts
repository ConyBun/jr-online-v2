import { pbkdf2 as pbkdf2Callback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { prisma } from "@/lib/db";
import type { SessionUser } from "@/lib/session";

const pbkdf2 = promisify(pbkdf2Callback);
const LOCAL_LOGIN_ENABLED = process.env.LOCAL_LOGIN_ENABLED === "true";

type LocalLoginRow = {
  username: string;
  password_hash: string;
  mapped_emp_no: string;
  mapped_username: string;
  display_name: string | null;
  email: string | null;
  department: string | null;
  cost_center: string | null;
  company_code: string | null;
};

export async function authenticateLocalLogin(input: {
  username: string;
  password: string;
  plantCode: string;
  fallbackCompanyCode: string | null;
}): Promise<SessionUser | null> {
  if (!LOCAL_LOGIN_ENABLED) return null;

  const username = input.username.trim();
  if (!username || !input.password) return null;

  const rows = await prisma.$queryRaw<LocalLoginRow[]>`
    SELECT TOP (1)
      username,
      password_hash,
      mapped_emp_no,
      mapped_username,
      display_name,
      email,
      department,
      cost_center,
      company_code
    FROM dbo.jr_local_user
    WHERE UPPER(LTRIM(RTRIM(username))) = ${username.toUpperCase()}
      AND status = ${"ACTIVE"}
      AND (expires_at IS NULL OR expires_at > SYSDATETIME())
  `;
  const localUser = rows[0];

  if (!localUser) return null;

  const isValidPassword = await verifyPasswordHash(input.password, localUser.password_hash);
  if (!isValidPassword) return null;

  const mappedUsername = localUser.mapped_username.trim();
  const mappedEmpNo = localUser.mapped_emp_no.trim();

  return {
    id: mappedEmpNo,
    username: mappedUsername,
    name: localUser.display_name?.trim() || mappedUsername || mappedEmpNo,
    email: localUser.email,
    department: localUser.department,
    costCenter: localUser.cost_center,
    companyCode: localUser.company_code || input.fallbackCompanyCode,
    plantCode: input.plantCode,
  };
}

async function verifyPasswordHash(password: string, storedHash: string) {
  const parts = storedHash.split("$");

  if (parts.length !== 5 || parts[0] !== "pbkdf2_sha256") {
    return false;
  }

  const iterations = Number(parts[1]);
  const salt = parts[2];
  const keyLength = Number(parts[3]);
  const expected = Buffer.from(parts[4], "base64");

  if (
    !Number.isInteger(iterations) ||
    iterations < 210_000 ||
    !Number.isInteger(keyLength) ||
    keyLength < 32 ||
    !salt ||
    expected.length !== keyLength
  ) {
    return false;
  }

  const actual = await pbkdf2(password, salt, iterations, keyLength, "sha256");

  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

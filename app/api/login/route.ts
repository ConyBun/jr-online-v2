import { Client } from "ldapts";
import { cookies } from "next/headers";
import { createSessionToken } from "@/lib/session";
import { cacheUserPhoto, fetchLdapUserPhoto } from "@/lib/ldap-photo";
import { prisma } from "@/lib/db";
import {
  getCenterTeamCodeFromRoles,
  mapPlantCodeToCompanyCode,
  mapPlantCodeToTeamCode,
} from "@/lib/roles";

export const runtime = "nodejs";

const LDAP_CONNECT_TIMEOUT_MS = getNumberEnv("LDAP_CONNECT_TIMEOUT_MS", 10_000);
const LDAP_OPERATION_TIMEOUT_MS = getNumberEnv("LDAP_OPERATION_TIMEOUT_MS", 10_000);
const LDAP_FETCH_PHOTO_ON_LOGIN = process.env.LDAP_FETCH_PHOTO_ON_LOGIN !== "false";
const TEST_ROLE_USERS = new Set([
  "TEST_C_ADMIN",
  "TEST_C_NE1",
  "TEST_C_HK1",
  "TEST_C_NK1",
  "TEST_C_NK2",
  "TEST_MTN_NE1",
  "TEST_MTN_HK1",
  "TEST_MTN_NK1",
  "TEST_MTN_NK2",
  "TEST_UT_NE1",
  "TEST_UT_HK1",
  "TEST_UT_NK1",
  "TEST_UT_NK2",
  "TEST_ENG_NE1",
  "TEST_ENG_HK1",
  "TEST_ENG_NK1",
  "TEST_ENG_NK2",
]);

export async function POST(req: Request) {
  const startedAt = Date.now();
  let body: Record<string, unknown>;

  try {
    const parsedBody: unknown = await req.json();

    if (!parsedBody || typeof parsedBody !== "object" || Array.isArray(parsedBody)) {
      throw new Error("Invalid request body");
    }

    body = parsedBody as Record<string, unknown>;
  } catch {
    return Response.json(
      { success: false, error: "ข้อมูลเข้าสู่ระบบไม่ถูกต้อง" },
      { status: 400 },
    );
  }

  const { username, password, plantCode } = body;
  const rawUsername = typeof username === "string" ? username.trim() : "";
  const rawPassword = typeof password === "string" ? password : "";
  const selectedPlantCode = normalizePlantCode(plantCode);
  const loginName = normalizeLoginName(rawUsername);

  if (!loginName || !rawPassword) {
    return Response.json(
      { success: false, error: "กรุณาระบุชื่อผู้ใช้และรหัสผ่าน" },
      { status: 400 }
    );
  }

  if (!selectedPlantCode) {
    return Response.json(
      { success: false, error: "กรุณาเลือกโรงงานที่ถูกต้อง" },
      { status: 400 },
    );
  }

  const testRoleResult = await tryTestRoleLogin(loginName, rawPassword, selectedPlantCode);

  if (testRoleResult) {
    console.log(`[login] test role completed in ${Date.now() - startedAt}ms`);
    return testRoleResult;
  }

  const localAdminResult = await tryLocalAdminLogin(loginName, rawPassword, selectedPlantCode);

  if (localAdminResult) {
    console.log(`[login] local admin completed in ${Date.now() - startedAt}ms`);
    return localAdminResult;
  }

  const ldapUrl = process.env.LDAP_URL?.trim();
  const ldapDomain = process.env.LDAP_DOMAIN?.trim();

  if (!ldapUrl || !ldapDomain) {
    console.log("[login] LDAP config missing", {
      hasLdapUrl: Boolean(ldapUrl),
      hasLdapDomain: Boolean(ldapDomain),
    });

    return Response.json(
      { success: false, message: "ตั้งค่า LDAP ยังไม่ครบ กรุณาตรวจสอบ LDAP_URL และ LDAP_DOMAIN" },
      { status: 500 }
    );
  }

  const user = await prisma.emp_mstr.findFirst({
    where: {
      OR: [
        { emp_user_id: loginName },
        { emp_email_bus: rawUsername },
        { emp_person_num: rawUsername },
      ],
    },
    select: {
      emp_person_num: true,
      emp_th_firstname: true,
      emp_th_lastname: true,
      emp_en_firstname: true,
      emp_en_lastname: true,
      emp_email_bus: true,
      emp_th_dept: true,
      emp_en_dept: true,
      emp_th_div: true,
      emp_en_div: true,
      emp_th_sec: true,
      emp_en_sec: true,
      emp_cc_code: true,
      emp_com_code: true,
      emp_user_id: true,
      emp_user_password_ldap: true,
    },
  });

  console.log(`[login] DB lookup completed in ${Date.now() - startedAt}ms`);

  if (!user) {
    console.log("[login] user not found in emp_mstr", {
      loginName,
      usedEmailLookup: rawUsername.includes("@"),
    });

    return Response.json(
      { success: false, message: "ไม่พบ User ในระบบ" },
      { status: 401 }
    );
  }

  if (!user.emp_user_id) {
    console.log("[login] user has no emp_user_id", { personNumber: user.emp_person_num });

    return Response.json(
      { success: false, message: "User นี้ยังไม่มี Username สำหรับ LDAP ในระบบ" },
      { status: 401 }
    );
  }

  const ldap = new Client({
    url: ldapUrl,
    connectTimeout: LDAP_CONNECT_TIMEOUT_MS,
    timeout: LDAP_OPERATION_TIMEOUT_MS,
  });

  try {
    const ldapStartedAt = Date.now();
    const bindUsername = user.emp_user_id.trim();
    const adUser = `${ldapDomain}\\${bindUsername}`;

    console.log("[login] LDAP bind starting", {
      bindUsername,
      ldapEnabled: user.emp_user_password_ldap,
    });

    await ldap.bind(adUser, rawPassword);
    console.log(`[login] LDAP bind completed in ${Date.now() - ldapStartedAt}ms`);

    if (LDAP_FETCH_PHOTO_ON_LOGIN) {
      const photoStartedAt = Date.now();
      const photo = await fetchLdapUserPhoto(ldap, bindUsername).catch((error) => {
        console.log("LDAP PHOTO ERROR:", getErrorDetail(error));
        return null;
      });

      if (photo) {
        cacheUserPhoto(bindUsername, photo);
        console.log(`[login] LDAP photo cached in ${Date.now() - photoStartedAt}ms`);
      } else {
        console.log(`[login] LDAP photo not found in ${Date.now() - photoStartedAt}ms`);
      }
    }

    const thaiName = `${user.emp_th_firstname ?? ""} ${user.emp_th_lastname ?? ""}`.trim();
    const englishName = `${user.emp_en_firstname ?? ""} ${user.emp_en_lastname ?? ""}`.trim();

    const sessionUser = {
      id: user.emp_person_num,
      username: bindUsername,
      name: thaiName || englishName || bindUsername,
      email: user.emp_email_bus,
      department: getEmployeeDepartment(user),
      costCenter: user.emp_cc_code,
      companyCode: user.emp_com_code || mapPlantCodeToCompanyCode(selectedPlantCode),
      plantCode: selectedPlantCode,
    };

    const token = await createSessionToken(sessionUser);
    const cookieStore = await cookies();

    cookieStore.set("session", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 8,
    });

    return Response.json({
      success: true,
      user: sessionUser,
    });
  } catch (error) {
    console.log("LDAP ERROR:", getErrorDetail(error));

    return Response.json(
      {
        success: false,
        message: getLdapLoginMessage(error),
      },
      { status: 401 }
    );
  } finally {
    await ldap.unbind().catch(() => {});
    console.log(`[login] total completed in ${Date.now() - startedAt}ms`);
  }
}

function normalizeLoginName(username: string) {
  const [nameOnly] = username.split("@");
  return nameOnly.trim();
}

function getEmployeeDepartment(user: {
  emp_en_div?: string | null;
  emp_th_div?: string | null;
  emp_en_dept?: string | null;
  emp_th_dept?: string | null;
  emp_en_sec?: string | null;
  emp_th_sec?: string | null;
}) {
  return (
    user.emp_en_div ||
    user.emp_th_div ||
    user.emp_en_dept ||
    user.emp_th_dept ||
    user.emp_en_sec ||
    user.emp_th_sec ||
    null
  );
}

function getNumberEnv(name: string, fallback: number) {
  const rawValue = process.env[name];
  const value = rawValue ? Number(rawValue) : NaN;

  return Number.isFinite(value) && value > 0 ? value : fallback;
}

async function tryLocalAdminLogin(username: string, password: string, plantCode: string) {
  const enabled = process.env.LOCAL_ADMIN_ENABLED === "true";
  const adminUsername = process.env.LOCAL_ADMIN_USERNAME?.trim();
  const adminPassword = process.env.LOCAL_ADMIN_PASSWORD ?? "";

  if (!enabled || !adminUsername || !adminPassword) return null;
  if (username.toLowerCase() !== adminUsername.toLowerCase()) return null;

  if (password !== adminPassword) {
    return Response.json(
      { success: false, message: "Admin Login ไม่สำเร็จ Username หรือ Password ไม่ถูกต้อง" },
      { status: 401 }
    );
  }

  const sessionUser = {
    id: "LOCAL-ADMIN",
    username: adminUsername,
    name: "JR Online Admin",
    email: null,
    department: "System Admin",
    costCenter: null,
    companyCode: mapPlantCodeToCompanyCode(plantCode),
    plantCode,
  };

  const token = await createSessionToken(sessionUser);
  const cookieStore = await cookies();

  cookieStore.set("session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 8,
  });

  return Response.json({
    success: true,
    user: sessionUser,
  });
}

async function tryTestRoleLogin(username: string, password: string, plantCode: string) {
  const normalizedUsername = username.trim().toUpperCase();
  const enabled =
    process.env.TEST_ROLE_LOGIN_ENABLED === "true" ||
    (process.env.TEST_ROLE_LOGIN_ENABLED !== "false" && process.env.NODE_ENV !== "production");
  const testPassword = process.env.TEST_ROLE_PASSWORD ?? "test";

  if (!enabled || !TEST_ROLE_USERS.has(normalizedUsername)) return null;

  if (password !== testPassword) {
    return Response.json(
      { success: false, message: "Test Role Login ไม่สำเร็จ Password ไม่ถูกต้อง" },
      { status: 401 },
    );
  }

  const rows = await prisma.$queryRaw<Array<{
    jr_role_emp_no: string;
    jr_role_username: string | null;
    jr_role_name: string | null;
    jr_role_email: string | null;
    jr_role_role: string;
  }>>`
    SELECT TOP (1)
      jr_role_emp_no,
      jr_role_username,
      jr_role_name,
      jr_role_email,
      jr_role_role
    FROM dbo.jr_role_user
    WHERE jr_role_status = ${"ACTIVE"}
      AND (
        jr_role_emp_no = ${normalizedUsername}
        OR jr_role_username = ${normalizedUsername}
      )
    ORDER BY jr_role_role ASC
  `;
  const roleUser = rows[0];

  if (!roleUser) {
    return Response.json(
      { success: false, message: "ไม่พบ Test Role User ที่ ACTIVE ใน jr_role_user" },
      { status: 401 },
    );
  }

  const selectedTeamCode = mapPlantCodeToTeamCode(plantCode);
  const allowedTeamCode = getCenterTeamCodeFromRoles([roleUser.jr_role_role], plantCode);

  if (selectedTeamCode && !allowedTeamCode) {
    return Response.json(
      {
        success: false,
        message: `Test Role นี้ไม่มีสิทธิ์ Plant ${plantCode}`,
      },
      { status: 403 },
    );
  }

  const sessionUser = {
    id: roleUser.jr_role_emp_no,
    username: roleUser.jr_role_username || roleUser.jr_role_emp_no,
    name: roleUser.jr_role_name || roleUser.jr_role_emp_no,
    email: roleUser.jr_role_email,
    department: roleUser.jr_role_role,
    costCenter: null,
    companyCode: mapPlantCodeToCompanyCode(plantCode),
    plantCode,
  };

  const token = await createSessionToken(sessionUser);
  const cookieStore = await cookies();

  cookieStore.set("session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 8,
  });

  return Response.json({
    success: true,
    user: sessionUser,
  });
}

function normalizePlantCode(value: unknown) {
  const allowedPlantCodes = new Set(["NKIE", "HK", "NK1", "NK2"]);
  const plantCode = typeof value === "string" ? value.trim().toUpperCase() : "";

  return allowedPlantCodes.has(plantCode) ? plantCode : null;
}

function getErrorDetail(error: unknown) {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message,
      code: "code" in error ? error.code : undefined,
    };
  }

  return error;
}

function getLdapLoginMessage(error: unknown) {
  const message = error instanceof Error ? error.message.toLowerCase() : "";

  if (
    message.includes("timeout") ||
    message.includes("timed out") ||
    message.includes("econnrefused") ||
    message.includes("enotfound") ||
    message.includes("etimedout")
  ) {
    return "เชื่อมต่อ LDAP ไม่สำเร็จ กรุณาตรวจสอบ LDAP_URL หรือเครือข่าย";
  }

  return "LDAP Login ไม่สำเร็จ Username หรือ Password ไม่ถูกต้อง";
}

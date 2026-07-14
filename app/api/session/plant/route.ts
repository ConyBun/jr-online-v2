import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAppBasePath, withAppBasePath } from "@/lib/app-paths";
import { normalizePlantCode } from "@/lib/plant-codes";
import { mapPlantCodeToCompanyCode } from "@/lib/roles";
import { createSessionToken, verifySessionToken } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) {
    redirect(withAppBasePath("/login"));
  }

  const formData = await request.formData();
  const plantCode = normalizePlantCode(getString(formData, "plantCode"));
  const returnTo = normalizeReturnTo(getString(formData, "returnTo"));

  if (!plantCode) {
    redirect(withAppBasePath(returnTo));
  }

  const user = await verifySessionToken(token).catch(() => null);

  if (!user) {
    redirect(withAppBasePath("/login"));
  }

  const nextToken = await createSessionToken({
    ...user,
    companyCode: mapPlantCodeToCompanyCode(plantCode) ?? user.companyCode,
    plantCode,
  });

  cookieStore.set("session", nextToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 8,
  });

  redirect(withAppBasePath(returnTo));
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);

  return typeof value === "string" ? value.trim() : "";
}

function normalizeReturnTo(value: string) {
  if (!value || value.startsWith("//")) return "/main";

  const basePath = getAppBasePath();
  const withoutBase = value === basePath
    ? "/main"
    : basePath && value.startsWith(`${basePath}/`)
      ? value.slice(basePath.length)
      : value;

  return withoutBase.startsWith("/") ? withoutBase : "/main";
}

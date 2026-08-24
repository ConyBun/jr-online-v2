import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { transferJrToCenter, type CenterTransferUnit } from "@/lib/jr-center-transfer";
import { withRequestBasePath } from "@/lib/request-base-url";
import { verifySessionToken } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const token = (await cookies()).get("session")?.value;
  if (!token) redirect(withRequestBasePath(request, "/login"));
  const data = await request.formData();
  const jrId = stringValue(data, "jrId");
  const toUnit = stringValue(data, "toUnit");
  try {
    if (!jrId || (toUnit !== "UT" && toUnit !== "ENG")) throw new Error("ข้อมูลการส่งต่อไม่ถูกต้อง");
    await transferJrToCenter({ jrId, toUnit: toUnit as CenterTransferUnit, remark: stringValue(data, "remark"), user: await verifySessionToken(token) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "ส่งต่องานไม่สำเร็จ";
    redirect(withRequestBasePath(request, `/assigned-jr?jrId=${encodeURIComponent(jrId)}&error=${encodeURIComponent(message)}`));
  }
  redirect(withRequestBasePath(request, `/assigned-jr?jrId=${encodeURIComponent(jrId)}&transferred=1`));
}

function stringValue(data: FormData, name: string) {
  const value = data.get(name);
  return typeof value === "string" ? value.trim() : "";
}

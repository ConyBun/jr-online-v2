import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { deleteJrDraft } from "@/lib/jr-draft";
import { verifySessionToken } from "@/lib/session";
import { withAppBasePath } from "@/lib/app-paths";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) {
    redirect(withAppBasePath("/login"));
  }

  const user = await verifySessionToken(token);
  const formData = await request.formData();
  const draftId = getString(formData, "draftId");

  if (draftId) {
    await deleteJrDraft(draftId, user);
  }

  redirect(withAppBasePath("/my-jr?deleted=1"));
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

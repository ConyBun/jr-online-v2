import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { JrDraftValidationError, saveJrDraft } from "@/lib/jr-draft";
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
  let draftId = "";

  try {
    const result = await saveJrDraft(formData, user);
    draftId = result.draftId;
  } catch (error) {
    if (error instanceof JrDraftValidationError) {
      redirect(withAppBasePath("/create-jr?error=invalid_draft"));
    }

    console.error("[jr-drafts] failed", error);
    redirect(withAppBasePath("/create-jr?error=save_failed"));
  }

  redirect(withAppBasePath(`/my-jr?saved=1&draftId=${encodeURIComponent(draftId)}`));
}

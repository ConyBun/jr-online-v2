import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { JrDraftValidationError, saveJrDraft } from "@/lib/jr-draft";
import { verifySessionToken } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) {
    redirect("/login");
  }

  const user = await verifySessionToken(token);
  const formData = await request.formData();
  const currentDraftId = getString(formData, "draftId");
  let savedDraftId = currentDraftId;

  try {
    const { draftId } = await saveJrDraft(formData, user);
    savedDraftId = draftId;
  } catch (error) {
    if (error instanceof JrDraftValidationError) {
      redirect(
        `/create-jr${currentDraftId ? `?draftId=${encodeURIComponent(currentDraftId)}&` : "?"}error=invalid_draft`,
      );
    }

    console.error("[jr-drafts/save-edit] failed", error);
    redirect(
      `/create-jr${currentDraftId ? `?draftId=${encodeURIComponent(currentDraftId)}&` : "?"}error=save_failed`,
    );
  }

  redirect(`/create-jr?draftId=${encodeURIComponent(savedDraftId)}&saved=1`);
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

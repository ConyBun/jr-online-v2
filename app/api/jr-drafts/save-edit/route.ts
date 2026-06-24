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
  const currentDraftId = getString(formData, "draftId");
  let savedDraftId = currentDraftId;

  try {
    const { draftId } = await saveJrDraft(formData, user);
    savedDraftId = draftId;
  } catch (error) {
    if (error instanceof JrDraftValidationError) {
      redirect(
        withAppBasePath(
          `/create-jr${currentDraftId ? `?draftId=${encodeURIComponent(currentDraftId)}&` : "?"}error=invalid_draft`,
        ),
      );
    }

    console.error("[jr-drafts/save-edit] failed", error);
    redirect(
      withAppBasePath(
        `/create-jr${currentDraftId ? `?draftId=${encodeURIComponent(currentDraftId)}&` : "?"}error=save_failed`,
      ),
    );
  }

  redirect(withAppBasePath(`/my-jr?saved=1&draftId=${encodeURIComponent(savedDraftId)}`));
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

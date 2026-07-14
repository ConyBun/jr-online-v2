import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getJrDraft, markJrDraftConverted } from "@/lib/jr-draft";
import { sendJrSubmittedEmail } from "@/lib/jr-email";
import {
  createJrRequest,
  getJrRequestInput,
  JrRequestValidationError,
  resubmitRevisedJrRequest,
  submitDraftJrRequest,
} from "@/lib/jr-request";
import { verifySessionToken } from "@/lib/session";
import { withAppBasePath } from "@/lib/app-paths";
import { getRequestBaseUrl } from "@/lib/request-base-url";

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
  const jrId = getString(formData, "jrId");
  const input =
    draftId && !hasFormPayload(formData)
      ? (await getJrDraft(draftId, user))?.data ?? getJrRequestInput(formData)
      : getJrRequestInput(formData);
  let result: Awaited<ReturnType<typeof createJrRequest>>;

  try {
    result = jrId
      ? await resubmitRevisedJrRequest(jrId, input, user)
      : draftId
      ? await submitDraftJrRequest(draftId, input, user)
      : await createJrRequest(input, user);
  } catch (error) {
    if (error instanceof JrRequestValidationError) {
      return new Response(
        `กรอกข้อมูลไม่ครบ: ${error.missingFields.join(", ")}`,
        { status: 400 }
      );
    }

    throw error;
  }

  if (draftId) {
    await markJrDraftConverted(draftId, user);
  }

  await sendJrSubmittedEmail({
    jrReqId: result.id,
    jrNo: result.jrNo,
    requestInput: input,
    requester: user,
    requestOrigin: getRequestBaseUrl(request),
  }).catch((error) => {
    console.error("[mail] submit notification failed", error);
  });

  redirect(withAppBasePath(`/my-jr?submittedJrNo=${encodeURIComponent(result.jrNo)}`));
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function hasFormPayload(formData: FormData) {
  return Boolean(getString(formData, "requesterId"));
}

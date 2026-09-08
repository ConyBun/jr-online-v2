import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getJrDraft, markJrDraftConverted } from "@/lib/jr-draft";
import { sendJrReadyForAssignmentEmailFromRequest, sendJrSubmittedEmail } from "@/lib/jr-email";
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
  const submittedInput =
    draftId && !hasFormPayload(formData)
      ? (await getJrDraft(draftId, user))?.data ?? getJrRequestInput(formData)
      : getJrRequestInput(formData);
  const input = {
    ...submittedInput,
    machineCode: submittedInput.machineCode || "DUMMY",
    machineName: submittedInput.machineCode ? submittedInput.machineName : "DUMMY",
  };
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

  const requestOrigin = getRequestBaseUrl(request);
  if (result.submittedDirectly) {
    await sendJrReadyForAssignmentEmailFromRequest({
      jrReqId: result.id,
      requestOrigin,
    }).catch((error) => {
      console.error("[mail] direct Center notification failed", error);
    });
  } else {
    await sendJrSubmittedEmail({
      jrReqId: result.id,
      jrNo: result.jrNo,
      requestInput: input,
      requester: user,
      requestOrigin,
    }).catch((error) => {
      console.error("[mail] submit notification failed", error);
    });
  }

  redirect(withAppBasePath(`/my-jr?submittedJrNo=${encodeURIComponent(result.jrNo)}`));
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function hasFormPayload(formData: FormData) {
  return Boolean(getString(formData, "requesterId"));
}

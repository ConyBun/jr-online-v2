import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  getJrRequestInput,
  JrRequestValidationError,
  saveRevisedJrRequest,
} from "@/lib/jr-request";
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
  const jrId = getString(formData, "jrId");

  if (!jrId) {
    redirect(withAppBasePath("/my-jr"));
  }

  try {
    await saveRevisedJrRequest(jrId, getJrRequestInput(formData), user);
  } catch (error) {
    if (error instanceof JrRequestValidationError) {
      return new Response(error.missingFields.join(", "), { status: 400 });
    }

    throw error;
  }

  redirect(withAppBasePath(`/my-jr?saved=1&jrId=${encodeURIComponent(jrId)}`));
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

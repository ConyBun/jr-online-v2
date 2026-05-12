import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  getJrRequestInput,
  JrRequestValidationError,
  saveRevisedJrRequest,
} from "@/lib/jr-request";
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
  const jrId = getString(formData, "jrId");

  if (!jrId) {
    redirect("/my-jr");
  }

  try {
    await saveRevisedJrRequest(jrId, getJrRequestInput(formData), user);
  } catch (error) {
    if (error instanceof JrRequestValidationError) {
      return new Response(error.missingFields.join(", "), { status: 400 });
    }

    throw error;
  }

  redirect(`/create-jr?jrId=${encodeURIComponent(jrId)}&saved=1`);
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

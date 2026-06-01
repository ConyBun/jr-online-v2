import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { JrRecallError, recallJrForRevision } from "@/lib/jr-recall";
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
    await recallJrForRevision({
      jrId,
      user,
      requestOrigin: new URL(request.url).origin,
    });
  } catch (error) {
    if (error instanceof JrRecallError) {
      return new Response(error.message, {
        status: error.code === "FORBIDDEN" ? 403 : 400,
      });
    }

    throw error;
  }

  redirect(`/create-jr?jrId=${encodeURIComponent(jrId)}&recalled=1`);
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

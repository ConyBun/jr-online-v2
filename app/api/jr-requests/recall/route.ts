import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { JrRecallError, recallJrForRevision } from "@/lib/jr-recall";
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
  const jrId = getString(formData, "jrId");

  if (!jrId) {
    redirect(withAppBasePath("/my-jr"));
  }

  try {
    await recallJrForRevision({
      jrId,
      user,
      requestOrigin: getRequestBaseUrl(request),
    });
  } catch (error) {
    if (error instanceof JrRecallError) {
      return new Response(error.message, {
        status: error.code === "FORBIDDEN" ? 403 : 400,
      });
    }

    throw error;
  }

  redirect(withAppBasePath(`/create-jr?jrId=${encodeURIComponent(jrId)}&recalled=1`));
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

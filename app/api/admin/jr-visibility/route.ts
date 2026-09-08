import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { withAppBasePath } from "@/lib/app-paths";
import { JrVisibilityError, setJrVisibility, type JrVisibilityChange } from "@/lib/jr-visibility";
import { verifySessionToken } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const expectsJson =
    request.headers.get("x-jr-client-request") === "1" ||
    (request.headers.get("accept")?.includes("application/json") ?? false);
  const token = (await cookies()).get("session")?.value;
  if (!token) {
    if (expectsJson) {
      return Response.json({ success: false, error: "UNAUTHORIZED" }, { status: 401 });
    }
    redirect(withAppBasePath("/login"));
  }

  const formData = await request.formData();
  const changes = parseChanges(getString(formData, "changes"));

  if (!changes) {
    if (expectsJson) {
      return Response.json({ success: false, error: "INVALID_CHANGES" }, { status: 400 });
    }
    redirect(withAppBasePath("/admin/users?jrVisibilityError=invalid"));
  }

  try {
    await setJrVisibility(changes, await verifySessionToken(token));
  } catch (error) {
    const reason = error instanceof JrVisibilityError ? error.code.toLowerCase() : "failed";
    if (expectsJson) {
      return Response.json({ success: false, error: reason }, { status: 400 });
    }
    redirect(withAppBasePath(`/admin/users?jrVisibilityError=${reason}`));
  }

  if (expectsJson) {
    return Response.json({ success: true });
  }

  redirect(withAppBasePath("/admin/users?jrVisibility=saved"));
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function parseChanges(value: string): JrVisibilityChange[] | null {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed) || parsed.length === 0 || parsed.length > 100) return null;

    const changes = parsed.filter(
      (item): item is JrVisibilityChange =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as { jrId?: unknown }).jrId === "string" &&
        Boolean((item as { jrId: string }).jrId.trim()) &&
        typeof (item as { isActive?: unknown }).isActive === "boolean",
    );

    return changes.length === parsed.length ? changes : null;
  } catch {
    return null;
  }
}
